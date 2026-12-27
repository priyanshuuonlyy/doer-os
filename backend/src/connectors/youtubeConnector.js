/**
 * Doer OS - YouTube Music Connector (Ollama Tool-Calling Ready)
 * Always enforces videoEmbeddable=true & type=video on YouTube Data API v3 queries
 * and emits structured player control commands consumed by the YouTube IFrame Player API mini-player.
 */

import { env } from '../config/env.js';
import { searchMediaTracks } from '../services/mediaSearchService.js';

const YOUTUBE_SEARCH_API_URL = 'https://www.googleapis.com/youtube/v3/search';
const ALLOWED_COMMANDS = new Set([
  'play',
  'pause',
  'toggle',
  'next',
  'previous',
  'stop',
  'mute',
  'unmute',
  'set_volume',
  'seek',
]);

function normalizeTrack(item = {}) {
  const videoId = item.id || item.videoId || '';
  if (!videoId) return null;
  const thumb = item.thumbnail || item.thumb || `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
  return {
    videoId,
    id: videoId,
    title: item.title || 'Untitled track',
    channel: item.channelTitle || item.channel || 'YouTube',
    channelTitle: item.channelTitle || item.channel || 'YouTube',
    thumb,
    thumbnail: thumb,
    embedUrl: `https://www.youtube.com/embed/${videoId}?enablejsapi=1`,
    watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

/**
 * Direct embeddable YouTube Data API v3 search guaranteeing type=video & videoEmbeddable=true.
 */
export async function searchYouTubeApiDirect(
  query,
  {
    apiKey = env.youtubeApiKey,
    mode = 'music',
    limit = 6,
    fetchFn = fetch,
  } = {},
) {
  if (!apiKey) return null;
  const cleanQ = `${query || ''}`.trim() || 'lofi focus music';
  const url = new URL(YOUTUBE_SEARCH_API_URL);
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('videoEmbeddable', 'true');
  url.searchParams.set('safeSearch', 'moderate');
  url.searchParams.set('maxResults', String(Math.min(12, Math.max(1, Number(limit) || 6))));
  url.searchParams.set('q', mode === 'music' && !/\b(song|music|audio|lofi|ambient)\b/i.test(cleanQ) ? `${cleanQ} music` : cleanQ);
  if (mode === 'music') {
    url.searchParams.set('videoCategoryId', '10');
  }
  url.searchParams.set('key', apiKey);

  const response = await fetchFn(url.toString(), {
    headers: { Accept: 'application/json' },
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(8000)
      : undefined,
  });

  if (!response.ok) {
    throw new Error(`YouTube Data API HTTP ${response.status}`);
  }

  const data = await response.json();
  return (data.items || [])
    .map((it) =>
      normalizeTrack({
        videoId: it.id?.videoId,
        title: it.snippet?.title,
        channelTitle: it.snippet?.channelTitle,
        thumbnail: it.snippet?.thumbnails?.medium?.url || it.snippet?.thumbnails?.default?.url,
      }),
    )
    .filter(Boolean);
}

/**
 * Searches embeddable YouTube tracks with graceful fallback chain:
 *   1. YouTube Data API v3 (type=video & videoEmbeddable=true)
 *   2. Existing mediaSearchService (HTML scraper + Invidious)
 *   3. Empty/offline graceful response
 */
export async function searchEmbeddableYouTube(
  query,
  {
    mode = 'music',
    limit = 6,
    apiKey = env.youtubeApiKey,
    fetchFn = fetch,
    mediaSearchFn = searchMediaTracks,
  } = {},
) {
  const cleanQ = `${query || ''}`.trim() || 'lofi focus beats';
  const normalizedMode = mode === 'video' ? 'video' : 'music';
  const maxItems = Math.min(12, Math.max(1, Number(limit) || 6));

  if (apiKey) {
    try {
      const apiItems = await searchYouTubeApiDirect(cleanQ, {
        apiKey,
        mode: normalizedMode,
        limit: maxItems,
        fetchFn,
      });
      if (apiItems && apiItems.length > 0) {
        return {
          query: cleanQ,
          mode: normalizedMode,
          provider: 'youtube-data-api-v3',
          embeddableOnly: true,
          items: apiItems,
        };
      }
    } catch {
      // Fall through to scraper/Invidious fallback
    }
  }

  try {
    const fallback = await mediaSearchFn(cleanQ, normalizedMode);
    const items = (fallback?.results || []).map(normalizeTrack).filter(Boolean).slice(0, maxItems);
    return {
      query: cleanQ,
      mode: normalizedMode,
      provider: items.length ? 'youtube-public-fallback' : 'offline',
      embeddableOnly: true,
      items,
      message: fallback?.message || '',
    };
  } catch (error) {
    return {
      query: cleanQ,
      mode: normalizedMode,
      provider: 'offline',
      embeddableOnly: true,
      items: [],
      message: error.message || 'YouTube search unavailable offline.',
    };
  }
}

/**
 * Tool handler: play_youtube_track
 * Returns a structured playerCommand payload for the frontend YouTube IFrame Player API mini-player.
 */
export async function playYouTubeTrack({
  query,
  videoId,
  mode = 'audio',
  autoplay = true,
  searchFn = searchEmbeddableYouTube,
} = {}) {
  const cleanId = `${videoId || ''}`.trim();
  const displayMode = mode === 'video' ? 'video' : 'audio';

  if (cleanId) {
    const track = normalizeTrack({ videoId: cleanId, title: query || 'YouTube track' });
    return {
      action: 'play_track',
      provider: 'direct-id',
      track,
      candidates: [track],
      playerCommand: {
        type: 'load',
        videoId: track.videoId,
        title: track.title,
        channel: track.channel,
        thumb: track.thumb,
        mode: displayMode,
        autoplay: autoplay !== false,
        queue: [track],
        issuedAt: Date.now(),
      },
    };
  }

  const searchRes = await searchFn(query || 'deep focus lofi beats', { mode: 'music', limit: 6 });
  const top = searchRes.items[0] || null;
  if (!top) {
    return {
      action: 'play_track',
      provider: searchRes.provider,
      track: null,
      candidates: [],
      playerCommand: null,
      message: searchRes.message || 'No embeddable YouTube tracks found.',
    };
  }

  return {
    action: 'play_track',
    provider: searchRes.provider,
    track: top,
    candidates: searchRes.items,
    playerCommand: {
      type: 'load',
      videoId: top.videoId,
      title: top.title,
      channel: top.channel,
      thumb: top.thumb,
      mode: displayMode,
      autoplay: autoplay !== false,
      queue: searchRes.items,
      issuedAt: Date.now(),
    },
  };
}

/**
 * Tool handler: control_youtube_player
 * Programmatically play, pause, skip, mute, seek, or change volume in the mini-player.
 */
export function controlYouTubePlayer({ command = 'toggle', volume, seekSeconds } = {}) {
  const normalized = `${command || ''}`.trim().toLowerCase().replace(/-/g, '_');
  if (!ALLOWED_COMMANDS.has(normalized)) {
    throw new Error(`Unsupported player command "${command}". Allowed: ${Array.from(ALLOWED_COMMANDS).join(', ')}`);
  }

  const playerCommand = {
    type: normalized,
    issuedAt: Date.now(),
  };

  if (normalized === 'set_volume') {
    const parsed = Number(volume);
    playerCommand.volume = Number.isFinite(parsed) ? Math.min(100, Math.max(0, Math.round(parsed))) : 70;
  }

  if (normalized === 'seek') {
    const parsed = Number(seekSeconds);
    playerCommand.seekSeconds = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  }

  return {
    action: 'control_player',
    playerCommand,
  };
}
