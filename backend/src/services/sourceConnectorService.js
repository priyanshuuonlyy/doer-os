const DEFAULT_CONNECTORS = [
  {
    id: 'nasa-breaking-news',
    name: 'NASA Breaking News',
    url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss',
  },
  {
    id: 'bbc-world',
    name: 'BBC World',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
  },
  {
    id: 'hacker-news-front-page',
    name: 'Hacker News',
    url: 'https://hn.algolia.com/api/v1/search?tags=front_page',
  },
];

const connectorsStore = new Map();
let autoSyncStarted = false;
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

function assertPublicHttpUrl(value) {
  const parsed = new URL(value);
  const hostname = parsed.hostname.toLowerCase();

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only public http/https URLs are supported.');
  }

  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname.startsWith('10.') ||
    hostname.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
  ) {
    throw new Error('Use a public server URL, not a local/private address.');
  }

  return parsed.toString();
}

function stripMarkup(value) {
  return `${value}`
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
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

function tokenizeSearchQuery(value) {
  return stripMarkup(value)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !SEARCH_STOP_WORDS.has(token));
}

function countWholeWordMatches(text, tokens) {
  const normalizedText = stripMarkup(text).toLowerCase();

  return tokens.reduce((count, token) => {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(token)}(?=$|[^a-z0-9])`, 'i');
    return count + (pattern.test(normalizedText) ? 1 : 0);
  }, 0);
}

function scoreConnectorItem(query, connectorName, item) {
  const tokens = tokenizeSearchQuery(query);

  if (!tokens.length) {
    return 0;
  }

  const title = stripMarkup(item.title ?? '');
  const snippet = stripMarkup(item.snippet ?? '');
  const sourceName = stripMarkup(connectorName ?? '');
  const combinedText = `${title} ${snippet}`;
  const queryPhrase = tokens.join(' ');
  const titleMatches = countWholeWordMatches(title, tokens);
  const snippetMatches = countWholeWordMatches(snippet, tokens);
  const sourceMatches = countWholeWordMatches(sourceName, tokens);
  const combinedMatches = countWholeWordMatches(combinedText, tokens);
  const coverage = combinedMatches / tokens.length;

  if (!combinedMatches && !sourceMatches) {
    return 0;
  }

  let score =
    titleMatches * 1.8 +
    snippetMatches * 0.8 +
    sourceMatches * 0.2 +
    (title.toLowerCase().includes(queryPhrase) ? 2.4 : 0) +
    (combinedText.toLowerCase().includes(queryPhrase) ? 1.2 : 0);

  if (coverage === 1) {
    score += 1.2;
  } else if (coverage >= 0.6) {
    score += 0.4;
  } else if (tokens.length > 1) {
    score -= 0.6;
  }

  return score;
}

function summarizeText(value) {
  const cleaned = stripMarkup(value);
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 24);

  if (!sentences.length) {
    return cleaned.slice(0, 260);
  }

  return sentences.slice(0, 2).join(' ').slice(0, 320);
}

function entryToText(entry) {
  return (
    entry.story_text ??
    entry.text ??
    entry.summary ??
    entry.description ??
    entry.excerpt ??
    entry.content ??
    entry.body ??
    [entry.title, entry.story_title, entry.author && `by ${entry.author}`]
      .filter(Boolean)
      .join('. ')
  );
}

function buildKeywords(value) {
  const stopWords = new Set([
    'about',
    'after',
    'again',
    'being',
    'from',
    'have',
    'into',
    'that',
    'their',
    'there',
    'these',
    'this',
    'with',
    'your',
  ]);

  const counts = new Map();
  const tokens = stripMarkup(value)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 3 && !stopWords.has(token));

  for (const token of tokens) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 5)
    .map(([keyword]) => keyword);
}

function normalizeJsonPayload(payload, fallbackUrl) {
  const records = Array.isArray(payload)
    ? payload
    : payload.hits ??
      payload.results ??
      payload.articles ??
      payload.items ??
      payload.posts ??
      [payload];

  return records.slice(0, 6).map((entry, index) => ({
    id: entry.id ?? `json-${index}`,
    title:
      entry.title ??
      entry.story_title ??
      entry.name ??
      entry.headline ??
      `Result ${index + 1}`,
    snippet: summarizeText(entryToText(entry)),
    url:
      entry.url ??
      entry.story_url ??
      entry.link ??
      entry.html_url ??
      fallbackUrl,
    updatedAt:
      entry.publishedAt ??
      entry.updated_at ??
      entry.updatedAt ??
      nowIso(),
  }));
}

function normalizeRssPayload(xml, fallbackUrl) {
  const entryRegex = /<(item|entry)[\s\S]*?<\/\1>/gi;
  const entries = [...xml.matchAll(entryRegex)].slice(0, 6);

  return entries.map((match, index) => {
    const block = match[0];
    const title =
      block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ??
      `Feed item ${index + 1}`;
    const link =
      block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ??
      block.match(/<link[^>]*href="([^"]+)"/i)?.[1] ??
      fallbackUrl;
    const description =
      block.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ??
      block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1] ??
      block;

    return {
      id: `rss-${index}`,
      title: stripMarkup(title),
      snippet: summarizeText(description),
      url: stripMarkup(link),
      updatedAt: nowIso(),
    };
  });
}

function normalizeHtmlPayload(html, fallbackUrl) {
  const headings = [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
    .map((match) => stripMarkup(match[1]))
    .filter(Boolean)
    .slice(0, 6);

  const pageTitle =
    stripMarkup(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '') ||
    new URL(fallbackUrl).hostname;
  const summary = summarizeText(html);
  const items = headings.length ? headings : [pageTitle];

  return items.map((title, index) => ({
    id: `html-${index}`,
    title,
    snippet: summary,
    url: fallbackUrl,
    updatedAt: nowIso(),
  }));
}

async function fetchConnectorPayload(connector) {
  const response = await fetch(connector.url, {
    signal: AbortSignal.timeout(12000),
    headers: {
      Accept:
        'application/json, application/rss+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.8',
      'User-Agent': 'DoerOSConnector/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`Source returned ${response.status}`);
  }

  const contentType = response.headers.get('content-type') ?? '';

  if (contentType.includes('application/json')) {
    const json = await response.json();
    const items = normalizeJsonPayload(json, connector.url);
    const digest = summarizeText(
      items
        .slice(0, 3)
        .map((item) => `${item.title}. ${item.snippet}`)
        .join(' '),
    );

    return {
      digest,
      items,
      keywords: buildKeywords(digest),
    };
  }

  const text = await response.text();

  if (
    contentType.includes('xml') ||
    contentType.includes('rss') ||
    text.includes('<rss') ||
    text.includes('<feed')
  ) {
    const items = normalizeRssPayload(text, connector.url);
    const digest = summarizeText(text);

    return {
      digest,
      items,
      keywords: buildKeywords(digest),
    };
  }

  const items = normalizeHtmlPayload(text, connector.url);
  const digest = summarizeText(text);

  return {
    digest,
    items,
    keywords: buildKeywords(digest),
  };
}

function serializeConnector(connector) {
  return {
    id: connector.id,
    name: connector.name,
    url: connector.url,
    status: connector.status,
    autoPaste: true,
    aiDigest: connector.aiDigest,
    keywords: connector.keywords,
    lastSyncAt: connector.lastSyncAt,
    error: connector.error,
    items: connector.items,
  };
}

function getConnectorOrThrow(connectorId) {
  const connector = connectorsStore.get(connectorId);

  if (!connector) {
    throw new Error('Connector not found.');
  }

  return connector;
}

export async function syncConnector(connectorId) {
  const connector = getConnectorOrThrow(connectorId);

  connector.status = 'syncing';
  connector.error = null;

  try {
    const payload = await fetchConnectorPayload(connector);

    connector.status = 'ready';
    connector.lastSyncAt = nowIso();
    connector.aiDigest = payload.digest;
    connector.keywords = payload.keywords;
    connector.items = payload.items;
  } catch (error) {
    connector.status = 'error';
    connector.error = error.message;
  }

  return serializeConnector(connector);
}

export async function syncAllConnectors() {
  const connectorIds = [...connectorsStore.keys()];

  for (const connectorId of connectorIds) {
    await syncConnector(connectorId);
  }

  return listConnectors();
}

export function listConnectors() {
  return [...connectorsStore.values()].map(serializeConnector);
}

export async function addConnector({ name, url }) {
  const normalizedUrl = assertPublicHttpUrl(url);
  const normalizedName =
    name?.trim() || new URL(normalizedUrl).hostname.replace(/^www\./, '');
  const id = `${slugify(normalizedName)}-${Date.now().toString(36)}`;

  connectorsStore.set(id, {
    id,
    name: normalizedName,
    url: normalizedUrl,
    status: 'idle',
    aiDigest: '',
    keywords: [],
    lastSyncAt: null,
    error: null,
    items: [],
  });

  return syncConnector(id);
}

export function searchConnectors(query) {
  const normalizedQuery = query.trim();
  const queryTokens = tokenizeSearchQuery(normalizedQuery);
  const minimumScore = queryTokens.length > 1 ? 1.8 : 1.05;

  const results = listConnectors()
    .flatMap((connector) =>
      connector.items.map((item) => {
        const score = scoreConnectorItem(normalizedQuery, connector.name, item);

        return {
          connectorId: connector.id,
          sourceName: connector.name,
          title: item.title,
          snippet: item.snippet,
          url: item.url,
          updatedAt: item.updatedAt,
          score,
        };
      }),
    )
    .filter((item) => item.score >= minimumScore)
    .sort(
      (left, right) =>
        right.score - left.score ||
        new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
    )
    .slice(0, 12);

  return {
    query,
    results,
  };
}

export function startConnectorAutoSync(intervalMs = 120000) {
  if (autoSyncStarted) {
    return;
  }

  autoSyncStarted = true;

  for (const connector of DEFAULT_CONNECTORS) {
    if (!connectorsStore.has(connector.id)) {
      connectorsStore.set(connector.id, {
        ...connector,
        status: 'idle',
        aiDigest: '',
        keywords: [],
        lastSyncAt: null,
        error: null,
        items: [],
      });
    }
  }

  syncAllConnectors().catch(() => {});

  const timer = setInterval(() => {
    syncAllConnectors().catch(() => {});
  }, intervalMs);

  timer.unref?.();
}
