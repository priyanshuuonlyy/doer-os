/**
 * Doer OS - Embeddable YouTube Search & URL Parsing Utility
 * Node-safe (no firebase.js imports, safe when window/navigator are unavailable).
 * Enforces type=video and videoEmbeddable=true on direct YouTube Data API v3 queries.
 */

import { searchMediaTracks } from './dashboardApi.js';
import { hasBackendApi } from './apiAvailability.js';

const YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const YT_LIST_REGEX = /^[a-zA-Z0-9_-]{10,}$/;
const YOUTUBE_SEARCH_API_URL = 'https://www.googleapis.com/youtube/v3/search';

export const CURATED_EMBEDDABLE_TRACKS = [
  {
    id: 'rFZHOHl-L8A',
    title: 'Lofi Hip Hop Radio — Beats to Relax/Study to',
    artist: 'Lofi Girl',
    channelTitle: 'Lofi Girl',
    genre: 'Study',
    bpm: 82,
    frequencyLabel: '432 Hz Warm',
  },
  {
    id: 'lTRiuFIWV54',
    title: '1 A.M Study Session — Lofi Hip Hop',
    artist: 'Lofi Girl',
    channelTitle: 'Lofi Girl',
    genre: 'Study',
    bpm: 78,
    frequencyLabel: '432 Hz Study',
  },
  {
    id: 'wuthjwzUFqg',
    title: 'Chillhop Essentials · Summer Instrumental Beats',
    artist: 'Chillhop Music',
    channelTitle: 'Chillhop Music',
    genre: 'Chill',
    bpm: 88,
    frequencyLabel: 'Lo-Fi Tape',
  },
  {
    id: 'WPni755-Krg',
    title: 'Study Music — Alpha Waves Focus Flow',
    artist: 'Yellow Brick Cinema',
    channelTitle: 'Yellow Brick Cinema',
    genre: 'Focus',
    bpm: 72,
    frequencyLabel: '10 Hz Alpha',
  },
  {
    id: 'lkkGlVWvkLk',
    title: 'Intense Study — 40Hz Gamma Binaural Beats',
    artist: 'Study Sonic Focus',
    channelTitle: 'Study Sonic Focus',
    genre: 'Focus',
    bpm: 76,
    frequencyLabel: '40 Hz Gamma',
  },
  {
    id: 'am1VJP0RnmQ',
    title: 'Flow State — Chillstep & Synthwave Coding',
    artist: 'Cosmic Hippo',
    channelTitle: 'Cosmic Hippo',
    genre: 'Energy',
    bpm: 114,
    frequencyLabel: 'Analog Synth',
  },
  {
    id: 'cu_vihKMWeA',
    title: 'Synthwave Coding Mix — Terminal 1987',
    artist: 'Devs FM',
    channelTitle: 'Devs FM',
    genre: 'Energy',
    bpm: 118,
    frequencyLabel: 'Warm Synth',
  },
  {
    id: 'lve6KTZTKDw',
    title: 'Chillhop Essentials · Spring Instrumental',
    artist: 'Chillhop Music',
    channelTitle: 'Chillhop Music',
    genre: 'Chill',
    bpm: 86,
    frequencyLabel: 'Warm Vinyl',
  },
  {
    id: 'NJuSStkIZBg',
    title: 'Rainy Jazz Café — Coffee Shop Ambience',
    artist: 'Coffee Shop Vibes',
    channelTitle: 'Coffee Shop Vibes',
    genre: 'Ambient',
    bpm: 68,
    frequencyLabel: '528 Hz Calm',
  },
  {
    id: 'p23xYtRcKPs',
    title: 'My School Days — Anime Lofi Mix',
    artist: 'The Jazz Hop Café',
    channelTitle: 'The Jazz Hop Café',
    genre: 'Jazz',
    bpm: 92,
    frequencyLabel: 'Acoustic Brass',
  },
  {
    id: 'BTMGRcej55o',
    title: 'Evening Walks — Midnight Lofi Mix',
    artist: 'The Jazz Hop Café',
    channelTitle: 'The Jazz Hop Café',
    genre: 'Jazz',
    bpm: 84,
    frequencyLabel: 'Warm Room',
  },
  {
    id: 'CFGLoQIhmow',
    title: 'Lofi Hip Hop Mix — Beats to Relax/Study to',
    artist: 'Lofi Girl',
    channelTitle: 'Lofi Girl',
    genre: 'Chill',
    bpm: 80,
    frequencyLabel: '432 Hz Study',
  },
].map((track) => normalizeTrack(track, { mode: 'music' }));

function getEnv(key, fallback = '') {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key] !== undefined) {
      return `${import.meta.env[key]}`;
    }
  } catch {
    // Ignore outside Vite bundler
  }
  try {
    if (typeof process !== 'undefined' && process.env && process.env[key] !== undefined) {
      return `${process.env[key]}`;
    }
  } catch {
    // Ignore in restricted runtimes
  }
  return fallback;
}

function isProductionBuild() {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.PROD === 'boolean') {
      return import.meta.env.PROD;
    }
  } catch {
    // Ignore
  }
  try {
    return typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
  } catch {
    return false;
  }
}

function isLocalhostHostname(hostname = '') {
  const host = `${hostname}`.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.localhost');
}

function isLocalhostUrl(value = '') {
  if (!/^https?:\/\//i.test(`${value}`.trim())) return false;
  try {
    return isLocalhostHostname(new URL(value).hostname);
  } catch {
    return false;
  }
}

function resolveApiBaseUrl() {
  const raw = getEnv('VITE_API_BASE_URL', '').trim();
  if (!raw) return '';
  if (isProductionBuild() && isLocalhostUrl(raw)) return '';
  return raw.replace(/\/+$/, '');
}

function decodeHtmlEntities(input = '') {
  return `${input}`
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : _;
    });
}

function inferGenre(title = '', mode = 'music') {
  const text = `${title}`.toLowerCase();
  if (/synthwave|retrowave|cyberpunk|vaporwave|edm|phonk/.test(text)) return 'Energy';
  if (/jazz|sax|bossa|cafe|café/.test(text)) return 'Jazz';
  if (/alpha|binaural|theta|432|528|ambient|rain|space|cosmos|meditation|sleep/.test(text)) return 'Ambient';
  if (/study|pomodoro|coding|deep work|focus|concentration/.test(text)) return 'Focus';
  if (/indie|acoustic|folk/.test(text)) return 'Indie';
  if (/lofi|lo-fi|chillhop|chill/.test(text)) return 'Chill';
  return mode === 'video' ? 'Video' : 'Focus';
}

function inferBpm(genre = '', title = '') {
  const explicitMatch = `${title}`.match(/\b(\d{2,3})\s*bpm\b/i);
  if (explicitMatch) {
    const parsed = Number(explicitMatch[1]);
    if (parsed >= 40 && parsed <= 220) return parsed;
  }
  const map = {
    Ambient: 60,
    Focus: 74,
    Study: 78,
    Chill: 84,
    Jazz: 88,
    Indie: 98,
    Energy: 116,
    Video: 90,
  };
  return map[genre] || 82;
}

function inferFrequencyLabel(genre = '', title = '') {
  const text = `${title}`.toLowerCase();
  if (/\b432\s*hz\b/.test(text)) return '432 Hz Warm';
  if (/\b528\s*hz\b/.test(text)) return '528 Hz Calm';
  if (/\balpha\b/.test(text)) return '10 Hz Alpha';
  if (/\btheta\b/.test(text)) return '6 Hz Theta';
  if (/\bbeta\b/.test(text)) return '14 Hz Beta';
  if (/\bdelta\b/.test(text)) return '3 Hz Delta';
  if (/\bgamma\b/.test(text)) return '40 Hz Gamma';
  const defaults = {
    Ambient: 'Spatial Drift',
    Focus: 'Deep Focus',
    Study: 'Warm Lo-Fi',
    Chill: 'Lo-Fi Tape',
    Jazz: 'Acoustic Room',
    Indie: 'Stereo Wide',
    Energy: 'Analog Synth',
    Video: 'HD Stream',
  };
  return defaults[genre] || 'Stereo Audio';
}

function normalizeTrack(raw = {}, { mode = 'music' } = {}) {
  const rawId = `${raw.id ?? raw.videoId ?? ''}`.trim();
  if (!YT_ID_REGEX.test(rawId)) return null;

  const title = decodeHtmlEntities(raw.title || 'YouTube Track').trim() || 'YouTube Track';
  const channelTitle =
    decodeHtmlEntities(raw.channelTitle || raw.channel || raw.artist || 'YouTube').trim() || 'YouTube';
  const artist = decodeHtmlEntities(raw.artist || channelTitle).trim() || channelTitle;
  const thumbnail =
    raw.thumbnail ||
    raw.thumb ||
    raw.coverUrl ||
    `https://i.ytimg.com/vi/${rawId}/mqdefault.jpg`;
  const coverUrl = raw.coverUrl || thumbnail;
  const genre = `${raw.genre || inferGenre(title, mode)}`.trim() || 'Focus';
  const parsedBpm = Number(raw.bpm);
  const bpm = Number.isFinite(parsedBpm) && parsedBpm > 0 ? parsedBpm : inferBpm(genre, title);
  const frequencyLabel = `${raw.frequencyLabel || inferFrequencyLabel(genre, title)}`.trim();

  return {
    id: rawId,
    title,
    artist,
    channelTitle,
    coverUrl,
    thumbnail,
    source: 'youtube',
    genre,
    bpm,
    frequencyLabel,
    embedUrl: raw.embedUrl || `https://www.youtube.com/embed/${rawId}?enablejsapi=1`,
    watchUrl: raw.watchUrl || `https://www.youtube.com/watch?v=${rawId}`,
  };
}

function normalizeTrackList(rawItems = [], { mode = 'music', limit = 10 } = {}) {
  const seen = new Set();
  const normalized = [];
  for (const item of Array.isArray(rawItems) ? rawItems : []) {
    const track = normalizeTrack(item, { mode });
    if (!track || seen.has(track.id)) continue;
    seen.add(track.id);
    normalized.push(track);
    if (normalized.length >= limit) break;
  }
  return normalized;
}

/**
 * Parse a raw 11-char YouTube video ID or youtube.com / youtu.be URL.
 * Returns { id, listId, valid }.
 */
export function parseYouTubeUrl(input) {
  const value = `${input ?? ''}`.trim();
  if (!value) {
    return { id: '', listId: '', valid: false };
  }

  if (YT_ID_REGEX.test(value)) {
    return { id: value, listId: '', valid: true };
  }

  let candidate = value;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return { id: '', listId: '', valid: false };
    }
  }

  try {
    const url = new URL(candidate);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const isShortHost = host === 'youtu.be';
    const isYouTubeHost =
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube-nocookie.com');

    if (!isShortHost && !isYouTubeHost) {
      return { id: '', listId: '', valid: false };
    }

    const rawList = (url.searchParams.get('list') || '').trim();
    const listId = YT_LIST_REGEX.test(rawList) ? rawList : '';
    const segments = url.pathname.split('/').filter(Boolean);

    let rawId = '';
    if (isShortHost) {
      rawId = segments[0] || '';
    } else {
      const vParam = (url.searchParams.get('v') || '').trim();
      if (vParam) {
        rawId = vParam;
      } else if (
        segments.length >= 2 &&
        ['embed', 'shorts', 'live', 'v'].includes(segments[0].toLowerCase())
      ) {
        rawId = segments[1];
      }
    }

    const id = YT_ID_REGEX.test(rawId) ? rawId : '';
    if (id || listId) {
      return { id, listId, valid: true };
    }
  } catch {
    return { id: '', listId: '', valid: false };
  }

  return { id: '', listId: '', valid: false };
}

/**
 * Build a direct YouTube Data API v3 search URL that always enforces
 * type=video and videoEmbeddable=true.
 */
export function buildYouTubeSearchApiUrl(query, { apiKey = '', mode = 'music', limit = 10 } = {}) {
  const cleanQuery = `${query ?? ''}`.trim() || 'lofi focus beats';
  const normalizedMode = mode === 'video' ? 'video' : 'music';
  const maxResults = Math.min(50, Math.max(1, Number(limit) || 10));

  const url = new URL(YOUTUBE_SEARCH_API_URL);
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('videoEmbeddable', 'true');
  url.searchParams.set('safeSearch', 'moderate');
  url.searchParams.set('maxResults', String(maxResults));
  url.searchParams.set(
    'q',
    normalizedMode === 'music' && !/\b(song|music|audio|lofi|ambient|beats|radio|mix)\b/i.test(cleanQuery)
      ? `${cleanQuery} music`
      : cleanQuery,
  );
  if (normalizedMode === 'music') {
    url.searchParams.set('videoCategoryId', '10');
  }
  if (apiKey) {
    url.searchParams.set('key', apiKey);
  }
  return url.toString();
}

async function fetchJsonIfAvailable(url, timeoutMs = 6000) {
  if (typeof fetch !== 'function') return null;
  try {
    const options = {
      headers: { Accept: 'application/json' },
    };
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      options.signal = AbortSignal.timeout(timeoutMs);
    }
    const res = await fetch(url, options);
    const contentType = res.headers?.get?.('content-type') || '';
    if (!res.ok || !contentType.toLowerCase().includes('application/json')) {
      return null;
    }
    return await res.json();
  } catch {
    return null;
  }
}

function getCuratedFallback(query = '', { mode = 'music', limit = 10 } = {}) {
  const cleanQuery = `${query ?? ''}`.trim().toLowerCase();
  const tokens = cleanQuery.split(/\s+/).filter((t) => t.length >= 2);

  let matched = [];
  if (tokens.length > 0) {
    matched = CURATED_EMBEDDABLE_TRACKS.filter((track) => {
      const haystack = `${track.title} ${track.artist} ${track.channelTitle} ${track.genre} ${track.frequencyLabel}`.toLowerCase();
      return tokens.some((tok) => haystack.includes(tok));
    });
  }

  const pool = matched.length > 0 ? matched : CURATED_EMBEDDABLE_TRACKS;
  const items = normalizeTrackList(pool, { mode, limit });

  return {
    items,
    provider: 'curated-fallback',
    message:
      matched.length > 0
        ? `Loaded ${items.length} curated embeddable tracks matching "${query}".`
        : 'Live YouTube search unavailable — loaded curated embeddable focus tracks.',
  };
}

/**
 * Search embeddable YouTube tracks with graceful fallback chain:
 *   1. /api/connectors-v2/youtube-search
 *   2. /api/youtube/search
 *   3. searchMediaTracks() from ./dashboardApi.js
 *   4. Direct YouTube Data API v3 (only if VITE_YOUTUBE_API_KEY is configured; enforces videoEmbeddable=true & type=video)
 *   5. Curated embeddable fallback tracks filtered by query
 */
export async function searchEmbeddableTracks(query, { mode = 'music', limit = 10 } = {}) {
  const cleanQuery = `${query ?? ''}`.trim() || 'lofi focus beats';
  const normalizedMode = mode === 'video' ? 'video' : 'music';
  const maxItems = Math.min(25, Math.max(1, Number(limit) || 10));

  const isOffline =
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' && navigator.onLine === false;

  if (isOffline) {
    return getCuratedFallback(cleanQuery, { mode: normalizedMode, limit: maxItems });
  }

  const apiBase = resolveApiBaseUrl();
  const canTryProxy = hasBackendApi(apiBase);

  // 1. Primary v2 connector endpoint
  if (canTryProxy) {
    const v2Url = `${apiBase}/api/connectors-v2/youtube-search?q=${encodeURIComponent(cleanQuery)}&mode=${encodeURIComponent(normalizedMode)}&limit=${maxItems}`;
    const v2Data = await fetchJsonIfAvailable(v2Url);
    const v2Items = normalizeTrackList(v2Data?.items || v2Data?.results || [], {
      mode: normalizedMode,
      limit: maxItems,
    });
    if (v2Items.length > 0) {
      return {
        items: v2Items,
        provider: v2Data?.provider || 'youtube-connectors-v2',
        message: v2Data?.message || `Found ${v2Items.length} embeddable tracks for "${cleanQuery}".`,
      };
    }

    // 2. Legacy YouTube search proxy endpoint
    const legacyUrl = `${apiBase}/api/youtube/search?q=${encodeURIComponent(cleanQuery)}&mode=${encodeURIComponent(normalizedMode)}&limit=${maxItems}`;
    const legacyData = await fetchJsonIfAvailable(legacyUrl);
    const legacyItems = normalizeTrackList(legacyData?.items || legacyData?.results || [], {
      mode: normalizedMode,
      limit: maxItems,
    });
    if (legacyItems.length > 0) {
      return {
        items: legacyItems,
        provider: legacyData?.provider || 'youtube-proxy',
        message: legacyData?.message || `Found ${legacyItems.length} embeddable tracks for "${cleanQuery}".`,
      };
    }
  }

  // 3. Existing dashboardApi media proxy
  try {
    const proxyData = await searchMediaTracks(cleanQuery, normalizedMode);
    const proxyItems = normalizeTrackList(proxyData?.results || proxyData?.items || [], {
      mode: normalizedMode,
      limit: maxItems,
    });
    if (proxyItems.length > 0) {
      return {
        items: proxyItems,
        provider: proxyData?.provider || 'media-search-proxy',
        message: proxyData?.message || `Found ${proxyItems.length} embeddable tracks for "${cleanQuery}".`,
      };
    }
  } catch {
    // Continue to next fallback
  }

  // 4. Optional direct YouTube Data API v3 (guarantees type=video & videoEmbeddable=true)
  const directApiKey = getEnv('VITE_YOUTUBE_API_KEY', '').trim();
  if (directApiKey) {
    const directUrl = buildYouTubeSearchApiUrl(cleanQuery, {
      apiKey: directApiKey,
      mode: normalizedMode,
      limit: maxItems,
    });
    const apiData = await fetchJsonIfAvailable(directUrl);
    const apiItems = normalizeTrackList(
      (apiData?.items || []).map((entry) => ({
        id: entry?.id?.videoId || entry?.id,
        title: entry?.snippet?.title,
        channelTitle: entry?.snippet?.channelTitle,
        artist: entry?.snippet?.channelTitle,
        thumbnail: entry?.snippet?.thumbnails?.medium?.url || entry?.snippet?.thumbnails?.default?.url,
      })),
      { mode: normalizedMode, limit: maxItems },
    );
    if (apiItems.length > 0) {
      return {
        items: apiItems,
        provider: 'youtube-data-api-v3',
        message: `Found ${apiItems.length} embeddable tracks via YouTube Data API v3.`,
      };
    }
  }

  // 5. Graceful curated embeddable fallback
  return getCuratedFallback(cleanQuery, { mode: normalizedMode, limit: maxItems });
}
