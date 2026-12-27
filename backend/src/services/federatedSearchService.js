import { listConnectors, searchConnectors } from './sourceConnectorService.js';

const SEARCH_HEADERS = {
  Accept: 'application/json, application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
  'User-Agent': 'DoerOSFederatedSearch/1.0',
};
const REQUEST_TIMEOUT_MS = 4500;
const RESULT_CACHE_TTL_MS = 90 * 1000;
const resultCache = new Map();
const X_API_BEARER_TOKEN = process.env.X_API_BEARER_TOKEN?.trim() ?? '';
const X_SEARCH_API_URL = 'https://api.x.com/2/tweets/search/recent';
const SEARCH_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'for',
  'from',
  'how',
  'in',
  'into',
  'of',
  'on',
  'or',
  'the',
  'to',
  'what',
  'when',
  'where',
  'with',
]);
const WEATHER_QUERY_KEYWORDS = new Set([
  'climate',
  'forecast',
  'humidity',
  'rain',
  'rainfall',
  'snow',
  'storm',
  'temperature',
  'weather',
  'wind',
]);
const WEATHER_LOCATION_STOP_WORDS = new Set([
  ...WEATHER_QUERY_KEYWORDS,
  'current',
  'day',
  'days',
  'now',
  'this',
  'today',
  'tomorrow',
  'week',
  'weekly',
]);
const TRUST_PROFILES = {
  'google-news': {
    baseScore: 0.74,
    label: 'Cross-checked news',
    reason: 'Matched through a broad live news index.',
  },
  'live-source': {
    baseScore: 0.66,
    label: 'Connected source',
    reason: 'Pulled from one of your attached live sources.',
  },
  reddit: {
    baseScore: 0.28,
    label: 'Community signal',
    reason: 'Useful for eyewitness context, but not a trusted authority by itself.',
  },
  x: {
    baseScore: 0.34,
    label: 'Social signal',
    reason: 'Fast public-post context can help with breaking topics, but it is not authoritative by itself.',
  },
  weather: {
    baseScore: 0.93,
    label: 'Trusted model',
    reason: 'Structured forecast data from a dedicated weather model API.',
  },
  wikipedia: {
    baseScore: 0.58,
    label: 'Reference source',
    reason: 'Useful background context, but not the strongest real-time authority.',
  },
};
const TRUSTED_PUBLISHER_SCORES = new Map([
  ['Associated Press', 0.96],
  ['AP News', 0.96],
  ['BBC News', 0.91],
  ['Bloomberg', 0.9],
  ['CDC', 0.97],
  ['Financial Times', 0.89],
  ['ISRO', 0.95],
  ['NASA', 0.94],
  ['National Weather Service', 0.98],
  ['NDTV', 0.72],
  ['NOAA', 0.97],
  ['NPR', 0.9],
  ['Open-Meteo', 0.93],
  ['Reuters', 0.97],
  ['The New York Times', 0.88],
  ['The Wall Street Journal', 0.9],
  ['WHO', 0.97],
]);
const TRUSTED_DOMAIN_HINTS = new Map([
  ['apnews.com', 0.96],
  ['bbc.com', 0.91],
  ['bloomberg.com', 0.9],
  ['cdc.gov', 0.97],
  ['ecmwf.int', 0.94],
  ['ft.com', 0.89],
  ['isro.gov.in', 0.95],
  ['nasa.gov', 0.94],
  ['noaa.gov', 0.97],
  ['nws.noaa.gov', 0.98],
  ['open-meteo.com', 0.93],
  ['reuters.com', 0.97],
  ['who.int', 0.97],
]);
const WEATHER_CODE_LABELS = new Map([
  [0, 'Clear sky'],
  [1, 'Mostly clear'],
  [2, 'Partly cloudy'],
  [3, 'Overcast'],
  [45, 'Fog'],
  [48, 'Depositing rime fog'],
  [51, 'Light drizzle'],
  [53, 'Moderate drizzle'],
  [55, 'Dense drizzle'],
  [61, 'Light rain'],
  [63, 'Moderate rain'],
  [65, 'Heavy rain'],
  [71, 'Light snow'],
  [73, 'Moderate snow'],
  [75, 'Heavy snow'],
  [80, 'Light rain showers'],
  [81, 'Moderate rain showers'],
  [82, 'Violent rain showers'],
  [95, 'Thunderstorm'],
]);
const SEARCH_PROVIDERS = [
  {
    category: 'Custom',
    id: 'live-source',
    name: 'Connected sources',
    note: 'Your attached feeds, APIs, and public pages are searched first.',
  },
  {
    category: 'News',
    id: 'google-news',
    name: 'Google News',
    note: 'Broad live news coverage for breaking reports and publisher overlap.',
  },
  {
    category: 'Community',
    id: 'reddit',
    name: 'Reddit',
    note: 'Community context and eyewitness discussion for fast-moving topics.',
  },
  {
    category: 'Reference',
    id: 'wikipedia',
    name: 'Wikipedia',
    note: 'Reference grounding for background, entities, and topic context.',
  },
  {
    category: 'Weather',
    id: 'weather',
    name: 'Open-Meteo',
    note: 'Structured forecast data for weather and climate requests.',
  },
  {
    category: 'Social',
    id: 'x',
    name: 'X / Twitter',
    note: X_API_BEARER_TOKEN
      ? 'Recent public posts are enabled through the official X API.'
      : 'Add X_API_BEARER_TOKEN on the backend to enable recent public-post search.',
  },
];

function nowIso() {
  return new Date().toISOString();
}

function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function stripMarkup(value = '') {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenizeQuery(query) {
  return stripMarkup(query)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !SEARCH_STOP_WORDS.has(token));
}

function extractDomain(url = '') {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch (error) {
    return '';
  }
}

function extractPublisherFromTitle(title = '') {
  const cleanTitle = stripMarkup(title);
  const titleParts = cleanTitle.split(' - ').map((part) => part.trim()).filter(Boolean);

  return titleParts.length > 1 ? titleParts[titleParts.length - 1] : '';
}

function inferPublisher(sourceType, sourceName, title, url) {
  if (sourceType === 'google-news') {
    return extractPublisherFromTitle(title) || sourceName;
  }

  if (sourceType === 'reddit') {
    const snippet = stripMarkup(title);
    return snippet || 'Reddit';
  }

  if (sourceType === 'weather') {
    return 'Open-Meteo';
  }

  if (sourceType === 'wikipedia') {
    return 'Wikipedia';
  }

  if (sourceType === 'x') {
    return sourceName || 'X';
  }

  return sourceName || extractDomain(url) || 'Web source';
}

function countWholeWordMatches(text, tokens) {
  const normalizedText = stripMarkup(text).toLowerCase();

  return tokens.reduce((count, token) => {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(token)}(?=$|[^a-z0-9])`, 'i');
    return count + (pattern.test(normalizedText) ? 1 : 0);
  }, 0);
}

function scoreQueryMatch(query, title, snippet = '', sourceName = '') {
  const tokens = tokenizeQuery(query);

  if (!tokens.length) {
    return 0;
  }

  const cleanTitle = stripMarkup(title);
  const cleanSnippet = stripMarkup(snippet);
  const cleanSourceName = stripMarkup(sourceName);
  const combinedText = `${cleanTitle} ${cleanSnippet}`;
  const queryPhrase = tokens.join(' ');
  const titleMatches = countWholeWordMatches(cleanTitle, tokens);
  const snippetMatches = countWholeWordMatches(cleanSnippet, tokens);
  const sourceMatches = countWholeWordMatches(cleanSourceName, tokens);
  const combinedMatches = countWholeWordMatches(combinedText, tokens);
  const coverage = combinedMatches / tokens.length;

  if (!combinedMatches && !sourceMatches) {
    return 0;
  }

  let score =
    titleMatches * 0.95 +
    snippetMatches * 0.4 +
    sourceMatches * 0.12 +
    (cleanTitle.toLowerCase().includes(queryPhrase) ? 1.7 : 0) +
    (combinedText.toLowerCase().includes(queryPhrase) ? 0.75 : 0);

  if (coverage === 1) {
    score += 0.9;
  } else if (coverage >= 0.6) {
    score += 0.3;
  } else if (tokens.length > 1) {
    score -= 0.35;
  }

  return score;
}

function summarizeText(value = '') {
  const cleaned = stripMarkup(value);
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 24);

  if (!sentences.length) {
    return cleaned.slice(0, 260);
  }

  return sentences.slice(0, 2).join(' ').slice(0, 280);
}

function createResult(
  sourceType,
  sourceName,
  title,
  snippet,
  url,
  updatedAt,
  score = 1,
  options = {},
) {
  const cleanTitle = stripMarkup(title) || `${sourceName} result`;
  const publisher =
    options.publisher ?? inferPublisher(sourceType, sourceName, cleanTitle, url);

  return {
    id: `${sourceType}-${slugify(cleanTitle || sourceName) || 'result'}`,
    domain: extractDomain(url),
    publisher,
    score,
    sourceName,
    sourceType,
    snippet: summarizeText(snippet),
    title: cleanTitle,
    updatedAt: updatedAt ?? nowIso(),
    url,
  };
}

function parseRssResults(xml, sourceType, sourceName) {
  const entries = [...xml.matchAll(/<(item|entry)[\s\S]*?<\/\1>/gi)].slice(0, 4);

  return entries.map((match, index) => {
    const block = match[0];
    const title =
      block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ??
      `${sourceName} result ${index + 1}`;
    const link =
      block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ??
      block.match(/<link[^>]*href="([^"]+)"/i)?.[1] ??
      '';
    const description =
      block.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ??
      block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1] ??
      '';
    const publishedAt =
      block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ??
      block.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ??
      nowIso();

    return createResult(
      sourceType,
      sourceName,
      title,
      description,
      stripMarkup(link),
      publishedAt,
      2,
    );
  });
}

async function fetchGoogleNewsResults(query) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
  const response = await fetch(url, {
    headers: SEARCH_HEADERS,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Google News returned ${response.status}`);
  }

  const xml = await response.text();

  return parseRssResults(xml, 'google-news', 'Google News').map((result) => ({
    ...result,
    score: result.score + scoreQueryMatch(query, result.title, result.snippet, result.sourceName),
  }));
}

async function fetchRedditResults(query) {
  const url = `https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&limit=4&sort=relevance&t=week`;
  const response = await fetch(url, {
    headers: SEARCH_HEADERS,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Reddit returned ${response.status}`);
  }

  const payload = await response.json();

  return (payload.data?.children ?? []).slice(0, 4).map(({ data }, index) => {
    const result = createResult(
      'reddit',
      'Reddit',
      data.title ?? `Reddit result ${index + 1}`,
      data.selftext || data.subreddit_name_prefixed || data.url_overridden_by_dest,
      data.permalink
        ? `https://www.reddit.com${data.permalink}`
        : data.url_overridden_by_dest ?? 'https://www.reddit.com',
      data.created_utc ? new Date(data.created_utc * 1000).toISOString() : nowIso(),
      0.95,
    );

    return {
      ...result,
      score: result.score + scoreQueryMatch(query, result.title, result.snippet, result.sourceName),
    };
  });
}

async function fetchWikipediaResults(query) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&utf8=1&format=json&srlimit=4`;
  const response = await fetch(url, {
    headers: SEARCH_HEADERS,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Wikipedia returned ${response.status}`);
  }

  const payload = await response.json();

  return (payload.query?.search ?? []).slice(0, 4).map((entry, index) => {
    const result = createResult(
      'wikipedia',
      'Wikipedia',
      entry.title ?? `Wikipedia result ${index + 1}`,
      entry.snippet ?? '',
      entry.title
        ? `https://en.wikipedia.org/wiki/${encodeURIComponent(entry.title.replace(/\s+/g, '_'))}`
        : 'https://en.wikipedia.org',
      nowIso(),
      0.8,
    );

    return {
      ...result,
      score: result.score + scoreQueryMatch(query, result.title, result.snippet, result.sourceName),
    };
  });
}

function parseWeatherIntent(query) {
  const tokens = tokenizeQuery(query);

  if (!tokens.some((token) => WEATHER_QUERY_KEYWORDS.has(token))) {
    return null;
  }

  const locationTokens = stripMarkup(query)
    .split(/[^a-z0-9]+/i)
    .filter(Boolean)
    .filter((token) => !WEATHER_LOCATION_STOP_WORDS.has(token.toLowerCase()));

  return {
    locationName: locationTokens.join(' ').trim(),
  };
}

function describeWeatherCode(code) {
  return WEATHER_CODE_LABELS.get(Number(code)) ?? 'Forecast available';
}

async function fetchWeatherResults(query) {
  const intent = parseWeatherIntent(query);

  if (!intent?.locationName) {
    return [];
  }

  const geocodeUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(intent.locationName)}&count=1&language=en&format=json`;
  const geocodeResponse = await fetch(geocodeUrl, {
    headers: SEARCH_HEADERS,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!geocodeResponse.ok) {
    throw new Error(`Weather geocoding returned ${geocodeResponse.status}`);
  }

  const geocodePayload = await geocodeResponse.json();
  const location = geocodePayload.results?.[0];

  if (!location) {
    return [];
  }

  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}` +
    '&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m' +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
    '&forecast_days=3&timezone=auto';
  const forecastResponse = await fetch(forecastUrl, {
    headers: SEARCH_HEADERS,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!forecastResponse.ok) {
    throw new Error(`Weather forecast returned ${forecastResponse.status}`);
  }

  const forecastPayload = await forecastResponse.json();
  const current = forecastPayload.current ?? {};
  const daily = forecastPayload.daily ?? {};
  const placeLabel = [location.name, location.admin1, location.country]
    .filter(Boolean)
    .join(', ');
  const weatherSummary = describeWeatherCode(current.weather_code);
  const currentSnippet = [
    `${weatherSummary} in ${placeLabel}.`,
    typeof current.temperature_2m === 'number'
      ? `Current temperature ${current.temperature_2m}°C.`
      : null,
    typeof current.apparent_temperature === 'number'
      ? `Feels like ${current.apparent_temperature}°C.`
      : null,
    typeof current.wind_speed_10m === 'number'
      ? `Wind ${current.wind_speed_10m} km/h.`
      : null,
    typeof current.precipitation === 'number'
      ? `Precipitation ${current.precipitation} mm.`
      : null,
  ]
    .filter(Boolean)
    .join(' ');
  const forecastSnippet = [
    `Next 3 days for ${placeLabel}.`,
    Array.isArray(daily.temperature_2m_max) && Array.isArray(daily.temperature_2m_min)
      ? `Highs ${daily.temperature_2m_max.slice(0, 3).join(' / ')}°C, lows ${daily.temperature_2m_min.slice(0, 3).join(' / ')}°C.`
      : null,
    Array.isArray(daily.precipitation_probability_max)
      ? `Rain chance ${daily.precipitation_probability_max.slice(0, 3).join('% / ')}%.`
      : null,
  ]
    .filter(Boolean)
    .join(' ');

  return [
    createResult(
      'weather',
      'Open-Meteo',
      `Current weather in ${location.name}`,
      currentSnippet,
      forecastUrl,
      nowIso(),
      3.2,
      { publisher: 'Open-Meteo' },
    ),
    createResult(
      'weather',
      'Open-Meteo',
      `3-day forecast for ${location.name}`,
      forecastSnippet,
      forecastUrl,
      nowIso(),
      2.8,
      { publisher: 'Open-Meteo' },
    ),
  ].map((result) => ({
    ...result,
    score: result.score + scoreQueryMatch(query, result.title, result.snippet, result.sourceName),
  }));
}

function buildXSearchQuery(query) {
  const cleaned = stripMarkup(query).trim();

  if (!cleaned) {
    return '';
  }

  return `${cleaned} -is:retweet`;
}

async function fetchXResults(query) {
  if (!X_API_BEARER_TOKEN) {
    return [];
  }

  const params = new URLSearchParams({
    expansions: 'author_id',
    max_results: '10',
    query: buildXSearchQuery(query),
    'tweet.fields': 'created_at,lang,public_metrics',
    'user.fields': 'name,username,verified',
  });
  const response = await fetch(`${X_SEARCH_API_URL}?${params}`, {
    headers: {
      ...SEARCH_HEADERS,
      Authorization: `Bearer ${X_API_BEARER_TOKEN}`,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`X returned ${response.status}`);
  }

  const payload = await response.json();
  const users = new Map(
    (payload.includes?.users ?? []).map((user) => [user.id, user]),
  );

  return (payload.data ?? []).slice(0, 4).map((entry, index) => {
    const author = users.get(entry.author_id);
    const publisher = author?.username
      ? `${author.name ?? author.username} (@${author.username})`
      : 'X';
    const url = author?.username
      ? `https://x.com/${author.username}/status/${entry.id}`
      : `https://x.com/i/web/status/${entry.id}`;
    const result = createResult(
      'x',
      'X / Twitter',
      author?.username
        ? `${author.name ?? author.username} on X`
        : `X post ${index + 1}`,
      entry.text ?? '',
      url,
      entry.created_at ?? nowIso(),
      1,
      {
        publisher,
      },
    );

    return {
      ...result,
      score:
        result.score +
        scoreQueryMatch(query, result.title, result.snippet, publisher),
    };
  });
}

function buildConnectorResults(query) {
  return searchConnectors(query).results.slice(0, 4).map((result) => ({
    id: `connector-${result.connectorId}-${slugify(result.title)}`,
    domain: extractDomain(result.url),
    publisher: result.sourceName,
    score: result.score + 2,
    sourceName: result.sourceName,
    sourceType: 'live-source',
    snippet: result.snippet,
    title: result.title,
    updatedAt: result.updatedAt,
    url: result.url,
  }));
}

function buildProviderRegistry(results) {
  const resultCounts = results.reduce((registry, result) => {
    registry.set(result.sourceType, (registry.get(result.sourceType) ?? 0) + 1);
    return registry;
  }, new Map());
  const connectorCount = listConnectors().length;

  return SEARCH_PROVIDERS.map((provider) => {
    if (provider.id === 'live-source') {
      return {
        ...provider,
        resultCount: resultCounts.get(provider.id) ?? 0,
        status: connectorCount ? 'connected' : 'ready',
        statusLabel: connectorCount
          ? `${connectorCount} attached`
          : 'Attach sources',
      };
    }

    if (provider.id === 'x' && !X_API_BEARER_TOKEN) {
      return {
        ...provider,
        resultCount: 0,
        status: 'credential-required',
        statusLabel: 'Needs token',
      };
    }

    return {
      ...provider,
      resultCount: resultCounts.get(provider.id) ?? 0,
      status: 'live',
      statusLabel:
        resultCounts.get(provider.id) > 0 ? 'Matched query' : 'Stand by',
    };
  });
}

function getTrustProfile(result) {
  const baseProfile = TRUST_PROFILES[result.sourceType] ?? {
    baseScore: 0.55,
    label: 'General web source',
    reason: 'No source-specific trust profile is available yet.',
  };
  const publisherScore = TRUSTED_PUBLISHER_SCORES.get(result.publisher ?? '');
  const domainScore = TRUSTED_DOMAIN_HINTS.get(result.domain ?? '');
  let trustScore = publisherScore ?? domainScore ?? baseProfile.baseScore;

  if (!publisherScore && !domainScore) {
    if (/\.(gov|edu|mil)$/i.test(result.domain)) {
      trustScore = Math.max(trustScore, 0.92);
    }

    if (/wikipedia\.org$/i.test(result.domain)) {
      trustScore = Math.max(trustScore, 0.58);
    }
  }

  return {
    ...baseProfile,
    trustScore: clamp(trustScore, 0.2, 0.99),
  };
}

function buildGlobalCorroborationSummary(query, results) {
  const strongMatches = results.filter(
    (result) => scoreQueryMatch(query, result.title, result.snippet, result.sourceName) >= 1.6,
  );
  const uniqueSources = new Set(
    strongMatches.map((result) => `${result.sourceType}:${result.publisher ?? result.sourceName}`),
  );

  return {
    corroboratedSources: uniqueSources.size,
    strongMatches: strongMatches.length,
  };
}

function annotateValidation(query, results) {
  const summary = buildGlobalCorroborationSummary(query, results);

  return results.map((result) => {
    const profile = getTrustProfile(result);
    const corroborationCount = summary.corroboratedSources;
    let validationLabel = 'Related';
    let validationReason = 'This result matches the query, but strong corroboration is limited.';

    if (profile.trustScore >= 0.84 && corroborationCount >= 2) {
      validationLabel = 'Validated';
      validationReason = 'Trusted source with corroboration from other relevant sources.';
    } else if (result.sourceType === 'reddit') {
      validationLabel = 'Community';
      validationReason =
        corroborationCount >= 2
          ? 'Community discussion that overlaps with broader coverage, but is not authoritative by itself.'
          : 'Community discussion only; treat as supporting context.';
    } else if (result.sourceType === 'wikipedia') {
      validationLabel = 'Reference';
      validationReason =
        corroborationCount >= 2
          ? 'Useful background reference that aligns with other sources.'
          : 'Useful background context, but not a primary real-time source.';
    } else if (profile.trustScore >= 0.84) {
      validationLabel = 'Trusted';
      validationReason = 'High-trust publisher or official-style source.';
    } else if (corroborationCount >= 2) {
      validationLabel = 'Cross-checked';
      validationReason = 'Multiple source families surfaced the same topic.';
    }

    return {
      ...result,
      corroborationCount,
      trustLabel: profile.label,
      trustReason: profile.reason,
      trustScore: profile.trustScore,
      validationLabel,
      validationReason,
    };
  });
}

function rankResults(query, results) {
  const tokens = tokenizeQuery(query);
  const strongScoreFloor = tokens.length > 1 ? 2.1 : 1.15;
  const sortedResults = [...results]
    .sort(
      (left, right) =>
        right.score - left.score ||
        new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
    )
    .slice(0, 16);
  const strongResults = sortedResults.filter((result) => result.score >= strongScoreFloor);

  return (strongResults.length >= 4 ? strongResults : sortedResults).slice(0, 12);
}

function buildSourceBreakdown(results) {
  const registry = new Map();

  for (const result of results) {
    const current = registry.get(result.sourceName) ?? {
      count: 0,
      sourceName: result.sourceName,
      sourceType: result.sourceType,
    };

    current.count += 1;
    registry.set(result.sourceName, current);
  }

  return [...registry.values()].sort((left, right) => right.count - left.count);
}

function buildAiResponse(query, results) {
  if (!results.length) {
    return `Doer could not confirm "${query}" across the connected feeds yet. Try a broader phrase or sync more public sources.`;
  }

  const lead = results[0];
  const breakdown = buildSourceBreakdown(results);
  const sourceNames = breakdown.map((item) => item.sourceName).join(', ');
  const corroboratedSources = breakdown.length;
  const trustedCount = results.filter((result) =>
    ['Trusted', 'Validated'].includes(result.validationLabel),
  ).length;

  return `Doer cross-checked "${query}" across ${corroboratedSources} source surface${corroboratedSources === 1 ? '' : 's'}: ${sourceNames}. ${trustedCount ? `${trustedCount} trusted lead${trustedCount === 1 ? '' : 's'} surfaced.` : ''} Best ${lead.validationLabel.toLowerCase()} lead: "${lead.title}" from ${lead.publisher ?? lead.sourceName}.`.trim();
}

function readCachedResult(query) {
  const cached = resultCache.get(query);

  if (!cached) {
    return null;
  }

  if (Date.now() - cached.cachedAt > RESULT_CACHE_TTL_MS) {
    resultCache.delete(query);
    return null;
  }

  return cached.payload;
}

function writeCachedResult(query, payload) {
  resultCache.set(query, {
    cachedAt: Date.now(),
    payload,
  });
}

export async function searchFederatedResults(query) {
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    return {
      aiResponse:
        'Ask Doer for a topic and it will cross-check connected feeds, Google News, Reddit, Wikipedia, weather data, and optional X signals when credentials are configured.',
      query: '',
      results: [],
      sourceRegistry: buildProviderRegistry([]),
      sourceBreakdown: [],
    };
  }

  const cachedPayload = readCachedResult(normalizedQuery);

  if (cachedPayload) {
    return cachedPayload;
  }

  const connectorResults = buildConnectorResults(normalizedQuery);
  const externalResults = await Promise.allSettled([
    fetchGoogleNewsResults(normalizedQuery),
    fetchRedditResults(normalizedQuery),
    fetchWeatherResults(normalizedQuery),
    fetchWikipediaResults(normalizedQuery),
    fetchXResults(normalizedQuery),
  ]);

  const settledResults = externalResults.flatMap((entry) =>
    entry.status === 'fulfilled' ? entry.value : [],
  );
  const combinedResults = annotateValidation(
    normalizedQuery,
    rankResults(normalizedQuery, [...connectorResults, ...settledResults]),
  );

  const payload = {
    aiResponse: buildAiResponse(normalizedQuery, combinedResults),
    query: normalizedQuery,
    results: combinedResults,
    sourceRegistry: buildProviderRegistry(combinedResults),
    sourceBreakdown: buildSourceBreakdown(combinedResults),
  };

  writeCachedResult(normalizedQuery, payload);

  return payload;
}
