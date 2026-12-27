import { env } from '../config/env.js';

const YOUTUBE_SEARCH_API_URL = 'https://www.googleapis.com/youtube/v3/search';
const YOUTUBE_WEB_SEARCH_URL = 'https://www.youtube.com/results';
const MUSIC_CATEGORY_ID = '10';
const DEFAULT_REGION = 'IN';
const DEFAULT_LANGUAGE = 'en';
const WEB_SEARCH_HEADERS = {
  'Accept-Language': 'en-US,en;q=0.9',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Safari/537.36',
};

function normalizeMode(value) {
  return value === 'video' ? 'video' : 'music';
}

function normalizeQuery(value) {
  return `${value ?? ''}`.trim().replace(/\s+/g, ' ');
}

function buildFallbackUrl(query, mode = 'music') {
  const normalizedQuery = normalizeQuery(query);

  if (!normalizedQuery) {
    return mode === 'music' ? 'https://music.youtube.com' : 'https://www.youtube.com';
  }

  if (mode === 'music') {
    return `https://music.youtube.com/search?q=${encodeURIComponent(normalizedQuery)}`;
  }

  return `https://www.youtube.com/results?search_query=${encodeURIComponent(normalizedQuery)}`;
}

function buildYouTubeQuery(query, mode = 'music') {
  if (mode === 'music') {
    return /\b(song|music|audio|lyrics|official)\b/i.test(query)
      ? query
      : `${query} song`;
  }

  return query;
}

function toSearchResult(item, mode = 'music') {
  const videoId = item?.id?.videoId;

  if (!videoId) {
    return null;
  }

  const snippet = item.snippet ?? {};
  const thumbnails = snippet.thumbnails ?? {};
  const thumbnail =
    thumbnails.high?.url ??
    thumbnails.medium?.url ??
    thumbnails.default?.url ??
    '';

  return {
    channelTitle: snippet.channelTitle ?? 'YouTube',
    description: snippet.description ?? '',
    embedUrl: `https://www.youtube.com/embed/${videoId}`,
    id: videoId,
    mode,
    publishedAt: snippet.publishedAt ?? '',
    thumbnail,
    title: snippet.title ?? 'Untitled track',
    watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

function extractRunsText(value) {
  if (!value) {
    return '';
  }

  if (typeof value.simpleText === 'string') {
    return value.simpleText;
  }

  if (Array.isArray(value.runs)) {
    return value.runs
      .map((entry) => entry?.text ?? '')
      .join('')
      .trim();
  }

  return '';
}

function findVideoRenderers(node, collection = []) {
  if (!node) {
    return collection;
  }

  if (Array.isArray(node)) {
    node.forEach((entry) => findVideoRenderers(entry, collection));
    return collection;
  }

  if (typeof node !== 'object') {
    return collection;
  }

  if (node.videoRenderer) {
    collection.push(node.videoRenderer);
  }

  Object.values(node).forEach((value) => {
    if (value && typeof value === 'object') {
      findVideoRenderers(value, collection);
    }
  });

  return collection;
}

function parseInitialDataFromHtml(html) {
  const patterns = [
    /var ytInitialData = (.*?);<\/script>/s,
    /window\["ytInitialData"\] = (.*?);<\/script>/s,
    /ytInitialData = (.*?);<\/script>/s,
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);

    if (!match?.[1]) {
      continue;
    }

    try {
      return JSON.parse(match[1]);
    } catch (error) {
      continue;
    }
  }

  return null;
}

async function scrapeYouTubeSearch(query, mode = 'music') {
  const params = new URLSearchParams({
    hl: 'en',
    gl: DEFAULT_REGION,
    search_query: buildYouTubeQuery(query, mode),
  });

  const response = await fetch(`${YOUTUBE_WEB_SEARCH_URL}?${params}`, {
    headers: WEB_SEARCH_HEADERS,
  });
  const html = await response.text();

  if (!response.ok) {
    throw new Error(`YouTube web search failed with ${response.status}`);
  }

  const payload = parseInitialDataFromHtml(html);

  if (!payload) {
    return [];
  }

  return findVideoRenderers(payload)
    .map((renderer) => {
      const videoId = renderer?.videoId;

      if (!videoId) {
        return null;
      }

      const thumbnails = renderer.thumbnail?.thumbnails ?? [];
      const thumbnail = thumbnails[thumbnails.length - 1]?.url ?? '';

      return {
        channelTitle: extractRunsText(renderer.ownerText) || 'YouTube',
        description: extractRunsText(renderer.detailedMetadataSnippets?.[0]?.snippetText),
        embedUrl: `https://www.youtube.com/embed/${videoId}`,
        id: videoId,
        mode,
        publishedAt: '',
        thumbnail,
        title: extractRunsText(renderer.title) || 'Untitled track',
        watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    })
    .filter(Boolean)
    .slice(0, 6);
}

async function requestYouTubeSearch(query, mode = 'music') {
  const params = new URLSearchParams({
    key: env.youtubeApiKey,
    maxResults: '6',
    part: 'snippet',
    q: buildYouTubeQuery(query, mode),
    regionCode: DEFAULT_REGION,
    relevanceLanguage: DEFAULT_LANGUAGE,
    safeSearch: 'moderate',
    type: 'video',
    videoEmbeddable: 'true',
  });

  if (mode === 'music') {
    params.set('videoCategoryId', MUSIC_CATEGORY_ID);
  }

  const response = await fetch(`${YOUTUBE_SEARCH_API_URL}?${params}`);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      payload?.error?.message ??
      `YouTube search failed with ${response.status}`;
    throw new Error(message);
  }

  return payload;
}

async function requestInvidiousSearch(query, mode = 'music') {
  const instances = [
    'https://invidious.projectsegfau.lt',
    'https://invidious.privacydev.net',
    'https://invidious.nerdvpn.de',
    'https://yewtu.be',
    'https://invidious.flokinet.to',
    'https://invidious.lunar.icu'
  ];

  for (const instance of instances) {
    try {
      const url = `${instance}/api/v1/search?q=${encodeURIComponent(query)}&type=video`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) continue;

      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data.slice(0, 6).map(item => ({
          channelTitle: item.author || 'YouTube',
          description: item.description || '',
          embedUrl: `https://www.youtube.com/embed/${item.videoId}`,
          id: item.videoId,
          mode,
          publishedAt: item.publishedText || '',
          thumbnail: item.videoThumbnails?.[0]?.url ?? `https://img.youtube.com/vi/${item.videoId}/mqdefault.jpg`,
          title: item.title || 'Untitled track',
          watchUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
        }));
      }
    } catch (err) {
      console.warn(`[Invidious Fallback] Failed on ${instance}:`, err.message);
    }
  }
  return [];
}

export async function getRelatedTracks(videoId, genre = 'Study', seedTitle = '') {
  const normalizedGenre = `${genre || 'Study'}`.trim();
  const cleanSeed = `${seedTitle || ''}`
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);

  const mapSearchItemToTrack = (item, reason = 'YouTube API Related') => ({
    id: item.id,
    title: item.title,
    channelTitle: item.channelTitle || 'YouTube Media',
    artist: item.channelTitle || 'YouTube Media',
    coverUrl: item.thumbnail || `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg`,
    thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg`,
    embedUrl: item.embedUrl || `https://www.youtube.com/embed/${item.id}`,
    watchUrl: item.watchUrl || `https://www.youtube.com/watch?v=${item.id}`,
    source: 'youtube',
    genre: normalizedGenre,
    album: 'Recommended',
    reason,
  });

  // 1. Prefer YouTube Data API v3 when configured
  if (env.youtubeApiKey) {
    try {
      const apiQuery = cleanSeed
        ? `${cleanSeed} ${normalizedGenre} mix`
        : `${normalizedGenre} focus music mix`;
      const payload = await requestYouTubeSearch(apiQuery, 'music');
      const apiTracks = (payload.items ?? [])
        .map((item) => toSearchResult(item, 'music'))
        .filter((item) => item && item.id !== videoId)
        .map((item) => mapSearchItemToTrack(item, 'YouTube API Related'));
      if (apiTracks.length > 0) {
        return apiTracks;
      }
    } catch (err) {
      console.warn('[YouTube API Related] Falling back:', err.message);
    }
  }

  // 2. Fallback to YouTube HTML scraper
  try {
    const scrapeQuery = cleanSeed
      ? `${cleanSeed} ${normalizedGenre} mix`
      : `${normalizedGenre} lofi focus music`;
    const scraped = await scrapeYouTubeSearch(scrapeQuery, 'music');
    const scrapedTracks = (scraped || [])
      .filter((item) => item && item.id !== videoId)
      .map((item) => mapSearchItemToTrack(item, 'YouTube Search Related'));
    if (scrapedTracks.length > 0) {
      return scrapedTracks;
    }
  } catch (err) {
    console.warn('[YouTube Scrape Related] Falling back to Invidious:', err.message);
  }

  // 3. Final fallback: Invidious recommendedVideos
  const instances = [
    'https://invidious.projectsegfau.lt',
    'https://invidious.privacydev.net',
    'https://invidious.nerdvpn.de',
    'https://yewtu.be',
    'https://invidious.flokinet.to',
    'https://invidious.lunar.icu'
  ];

  if (!videoId) return [];

  for (const instance of instances) {
    try {
      const url = `${instance}/api/v1/videos/${videoId}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) continue;

      const data = await res.json();
      if (data && Array.isArray(data.recommendedVideos) && data.recommendedVideos.length > 0) {
        return data.recommendedVideos.slice(0, 10).map(item => ({
          id: item.videoId,
          title: item.title,
          channelTitle: item.author || 'YouTube Media',
          artist: item.author || 'YouTube Media',
          coverUrl: `https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`,
          source: 'youtube',
          genre: normalizedGenre,
          album: 'Recommended',
          reason: 'Related Stream',
        }));
      }
    } catch (err) {
      console.warn(`[Invidious Related] Failed on ${instance}:`, err.message);
    }
  }

  return [];
}

const MOOD_QUERY_MAP = {
  'deep-research': 'deep focus ambient instrumental study',
  'flow-coding': 'synthwave lofi coding beats',
  'cosmic-chill': 'space ambient chillout relaxing',
  'high-energy': 'electronic upbeat focus synthwave',
  focus: 'deep focus lofi ambient',
};

function sanitizePlaylistSignal(value = '') {
  return `${value ?? ''}`
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 36);
}

export async function buildSmartPlaylist({
  researchTopics = [],
  preferredGenres = [],
  likedTitles = [],
  recentArtists = [],
  mood = 'focus',
} = {}) {
  const normalizedMood = `${mood || 'focus'}`.trim().toLowerCase();
  const moodBase = MOOD_QUERY_MAP[normalizedMood] ?? MOOD_QUERY_MAP.focus;

  const topGenre = sanitizePlaylistSignal(preferredGenres[0]);
  const topArtist = sanitizePlaylistSignal(recentArtists[0]);
  const topTopic = sanitizePlaylistSignal(researchTopics[0]);
  const topLiked = sanitizePlaylistSignal(likedTitles[0]);

  const queryParts = [];
  if (topTopic) {
    queryParts.push(topTopic);
  }
  if (topGenre && !moodBase.toLowerCase().includes(topGenre.toLowerCase())) {
    queryParts.push(topGenre);
  }
  queryParts.push(moodBase);
  const primaryQuery = queryParts.join(' ').trim();

  let secondaryQuery = '';
  if (topArtist && !primaryQuery.toLowerCase().includes(topArtist.toLowerCase())) {
    secondaryQuery = `${topArtist} ${topGenre || 'focus'} music`.trim();
  } else if (topLiked && !primaryQuery.toLowerCase().includes(topLiked.toLowerCase())) {
    secondaryQuery = `${topLiked} similar mix`.trim();
  }

  const primaryRes = await searchMediaTracks(primaryQuery, 'music');
  const secondaryRes = secondaryQuery
    ? await searchMediaTracks(secondaryQuery, 'music').catch(() => ({ results: [] }))
    : { results: [] };

  const reasonParts = [];
  if (topTopic) reasonParts.push(`Research: ${topTopic}`);
  if (topGenre) reasonParts.push(`Learned genre: ${topGenre}`);
  if (topArtist) reasonParts.push(`Artist affinity: ${topArtist}`);
  const reason = reasonParts.length
    ? `Curated from ${reasonParts.join(' · ')}`
    : `Curated for ${normalizedMood.replace('-', ' ')} mode`;

  const seen = new Set();
  const combined = [];
  const mergedRaw = [...(primaryRes?.results ?? []), ...(secondaryRes?.results ?? [])];

  for (const item of mergedRaw) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    const thumb = item.thumbnail || `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg`;
    combined.push({
      id: item.id,
      title: item.title || 'Untitled track',
      channelTitle: item.channelTitle || 'YouTube',
      artist: item.channelTitle || 'YouTube',
      coverUrl: thumb,
      thumbnail: thumb,
      embedUrl: item.embedUrl || `https://www.youtube.com/embed/${item.id}`,
      watchUrl: item.watchUrl || `https://www.youtube.com/watch?v=${item.id}`,
      source: 'youtube',
      genre: topGenre || (normalizedMood === 'high-energy' ? 'Energy' : normalizedMood === 'cosmic-chill' ? 'Chill' : 'Focus'),
      album: 'Smart Cosmic Mix',
      reason,
    });
    if (combined.length >= 12) break;
  }

  const usedApi = Boolean(env.youtubeApiKey && primaryRes?.enabled);

  return {
    tracks: combined,
    query: primaryQuery,
    source: usedApi ? 'youtube-api' : 'youtube-fallback',
    mood: normalizedMood,
    reason,
    generatedAt: Date.now(),
  };
}

export async function searchMediaTracks(query, mode = 'music') {
  const normalizedMode = normalizeMode(mode);
  const normalizedQuery = normalizeQuery(query);
  const fallbackUrl = buildFallbackUrl(normalizedQuery, normalizedMode);
  
  const loadFallbackResults = async () => {
    try {
      const scrapeResults = await scrapeYouTubeSearch(normalizedQuery, normalizedMode);
      if (scrapeResults && scrapeResults.length > 0) {
        return scrapeResults;
      }
    } catch (err) {
      console.warn('YouTube scraper failed, trying Invidious fallback:', err.message);
    }
    return requestInvidiousSearch(normalizedQuery, normalizedMode);
  };

  if (!normalizedQuery) {
    return {
      enabled: Boolean(env.youtubeApiKey),
      fallbackUrl,
      message: 'Enter a song, artist, or lyric to search.',
      mode: normalizedMode,
      query: normalizedQuery,
      results: [],
    };
  }

  if (!env.youtubeApiKey) {
    const fallbackResults = await loadFallbackResults();

    return {
      enabled: Boolean(fallbackResults.length),
      fallbackUrl,
      message: fallbackResults.length
        ? `Found ${fallbackResults.length} fallback matches from public YouTube search.`
        : 'Add YOUTUBE_API_KEY on the backend to unlock stronger in-dashboard YouTube search results.',
      mode: normalizedMode,
      query: normalizedQuery,
      results: fallbackResults,
    };
  }

  try {
    const primaryPayload = await requestYouTubeSearch(normalizedQuery, normalizedMode);
    let results = (primaryPayload.items ?? [])
      .map((item) => toSearchResult(item, normalizedMode))
      .filter(Boolean);

    if (!results.length && normalizedMode === 'music') {
      const fallbackPayload = await requestYouTubeSearch(normalizedQuery, 'video');
      results = (fallbackPayload.items ?? [])
        .map((item) => toSearchResult(item, normalizedMode))
        .filter(Boolean);
    }

    if (!results.length) {
      results = await loadFallbackResults();
    }

    return {
      enabled: true,
      fallbackUrl,
      message: results.length
        ? `Found ${results.length} ${normalizedMode === 'music' ? 'music' : 'video'} matches.`
        : 'No embeddable YouTube matches were returned for that search yet.',
      mode: normalizedMode,
      query: normalizedQuery,
      results,
    };
  } catch (error) {
    const fallbackResults = await loadFallbackResults();

    return {
      enabled: Boolean(fallbackResults.length),
      fallbackUrl,
      message: fallbackResults.length
        ? 'The configured YouTube API is unavailable right now, so Doer switched to public search fallback results.'
        : error.message ?? 'Media search failed.',
      mode: normalizedMode,
      query: normalizedQuery,
      results: fallbackResults,
    };
  }
}
