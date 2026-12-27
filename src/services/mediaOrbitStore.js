/**
 * Media Orbit Store & Shared Curated Utilities
 * Pure client-side catalog, mood definitions, formatters, and safe storage helpers.
 * Intentionally decoupled from Firebase / backend SDKs.
 */

export const MEDIA_ORBIT_DEFAULT_COVER = './assets/nasa-galactic-cosmos.jpg';

export function decodeHtmlEntities(input) {
  const str = `${input ?? ''}`;
  if (!str || !str.includes('&')) return str;
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : _;
    });
}

export const MEDIA_ORBIT_STORAGE_KEYS = {
  liked: 'doer-liked-songs',
  autoplay: 'doer-autoplay-enabled',
  volume: 'doer-media-volume',
  smartMix: 'doer-smart-mix-enabled',
  mood: 'doer-playlist-mood',
  queue: 'doer-media-queue',
};

export const MEDIA_ORBIT_CATALOG = [
  {
    id: 'rFZHOHl-L8A',
    title: 'Lofi Hip Hop Radio',
    artist: 'Lofi Girl',
    channelTitle: 'Lofi Girl',
    genre: 'Study',
    bpm: 82,
    frequencyLabel: '432 Hz',
    durationSec: 0,
    isLive: true,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/rFZHOHl-L8A/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/rFZHOHl-L8A/mqdefault.jpg',
    ambientTint: 'rgba(255, 90, 0, 0.24)',
  },
  {
    id: 'lTRiuFIWV54',
    title: '1 A.M Study Session',
    artist: 'Lofi Girl',
    channelTitle: 'Lofi Girl',
    genre: 'Study',
    bpm: 78,
    frequencyLabel: '432 Hz',
    durationSec: 3674,
    isLive: false,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/lTRiuFIWV54/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/lTRiuFIWV54/mqdefault.jpg',
    ambientTint: 'rgba(99, 102, 241, 0.22)',
  },
  {
    id: 'wuthjwzUFqg',
    title: 'Chillhop Essentials · Summer',
    artist: 'Chillhop Music',
    channelTitle: 'Chillhop Music',
    genre: 'Chill',
    bpm: 88,
    frequencyLabel: '440 Hz',
    durationSec: 4520,
    isLive: false,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/wuthjwzUFqg/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/wuthjwzUFqg/mqdefault.jpg',
    ambientTint: 'rgba(139, 92, 246, 0.22)',
  },
  {
    id: 'WPni755-Krg',
    title: 'Study Music — Alpha Waves',
    artist: 'Yellow Brick Cinema',
    channelTitle: 'Yellow Brick Cinema',
    genre: 'Focus',
    bpm: 72,
    frequencyLabel: '10 Hz Alpha',
    durationSec: 10800,
    isLive: false,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/WPni755-Krg/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/WPni755-Krg/mqdefault.jpg',
    ambientTint: 'rgba(14, 165, 233, 0.2)',
  },
  {
    id: 'lkkGlVWvkLk',
    title: 'Intense Study — 40Hz Gamma',
    artist: 'Study Sonic Focus',
    channelTitle: 'Study Sonic Focus',
    genre: 'Focus',
    bpm: 76,
    frequencyLabel: '40 Hz Gamma',
    durationSec: 7200,
    isLive: false,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/lkkGlVWvkLk/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/lkkGlVWvkLk/mqdefault.jpg',
    ambientTint: 'rgba(56, 189, 248, 0.2)',
  },
  {
    id: 'am1VJP0RnmQ',
    title: 'Flow State — Synthwave Coding',
    artist: 'Cosmic Hippo',
    channelTitle: 'Cosmic Hippo',
    genre: 'Energy',
    bpm: 114,
    frequencyLabel: '440 Hz',
    durationSec: 3960,
    isLive: false,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/am1VJP0RnmQ/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/am1VJP0RnmQ/mqdefault.jpg',
    ambientTint: 'rgba(255, 90, 0, 0.3)',
  },
  {
    id: 'cu_vihKMWeA',
    title: 'Synthwave Coding Mix · 1987',
    artist: 'Devs FM',
    channelTitle: 'Devs FM',
    genre: 'Energy',
    bpm: 118,
    frequencyLabel: 'Analog Synth',
    durationSec: 5400,
    isLive: false,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/cu_vihKMWeA/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/cu_vihKMWeA/mqdefault.jpg',
    ambientTint: 'rgba(234, 88, 12, 0.24)',
  },
  {
    id: 'lve6KTZTKDw',
    title: 'Chillhop Essentials · Spring',
    artist: 'Chillhop Music',
    channelTitle: 'Chillhop Music',
    genre: 'Chill',
    bpm: 86,
    frequencyLabel: '440 Hz',
    durationSec: 4200,
    isLive: false,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/lve6KTZTKDw/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/lve6KTZTKDw/mqdefault.jpg',
    ambientTint: 'rgba(168, 85, 247, 0.22)',
  },
  {
    id: 'NJuSStkIZBg',
    title: 'Rainy Jazz Café Ambience',
    artist: 'Coffee Shop Vibes',
    channelTitle: 'Coffee Shop Vibes',
    genre: 'Ambient',
    bpm: 68,
    frequencyLabel: '528 Hz',
    durationSec: 10800,
    isLive: false,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/NJuSStkIZBg/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/NJuSStkIZBg/mqdefault.jpg',
    ambientTint: 'rgba(217, 119, 6, 0.2)',
  },
  {
    id: 'p23xYtRcKPs',
    title: 'My School Days · Lofi Mix',
    artist: 'The Jazz Hop Café',
    channelTitle: 'The Jazz Hop Café',
    genre: 'Jazz',
    bpm: 92,
    frequencyLabel: '440 Hz',
    durationSec: 3600,
    isLive: false,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/p23xYtRcKPs/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/p23xYtRcKPs/mqdefault.jpg',
    ambientTint: 'rgba(245, 158, 11, 0.22)',
  },
  {
    id: 'BTMGRcej55o',
    title: 'Evening Walks · Midnight Lofi',
    artist: 'The Jazz Hop Café',
    channelTitle: 'The Jazz Hop Café',
    genre: 'Jazz',
    bpm: 84,
    frequencyLabel: '440 Hz',
    durationSec: 3420,
    isLive: false,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/BTMGRcej55o/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/BTMGRcej55o/mqdefault.jpg',
    ambientTint: 'rgba(124, 58, 237, 0.2)',
  },
  {
    id: 'CFGLoQIhmow',
    title: 'Lofi Hip Hop Mix — Part 1',
    artist: 'Lofi Girl',
    channelTitle: 'Lofi Girl',
    genre: 'Chill',
    bpm: 80,
    frequencyLabel: '432 Hz',
    durationSec: 3900,
    isLive: false,
    source: 'youtube',
    coverUrl: 'https://i.ytimg.com/vi/CFGLoQIhmow/mqdefault.jpg',
    thumbnail: 'https://i.ytimg.com/vi/CFGLoQIhmow/mqdefault.jpg',
    ambientTint: 'rgba(236, 72, 153, 0.2)',
  },
];

export const ORBIT_MOODS = [
  { id: 'deep-research', label: 'Deep Research' },
  { id: 'flow-coding', label: 'Flow Coding' },
  { id: 'cosmic-chill', label: 'Cosmic Chill' },
  { id: 'high-energy', label: 'High Energy' },
];

export function formatClock(seconds) {
  const num = Number(seconds);
  if (!Number.isFinite(num) || num <= 0) {
    return '0:00';
  }
  const whole = Math.floor(num);
  const hours = Math.floor(whole / 3600);
  const mins = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  const paddedSecs = secs < 10 ? `0${secs}` : `${secs}`;
  if (hours > 0) {
    const paddedMins = mins < 10 ? `0${mins}` : `${mins}`;
    return `${hours}:${paddedMins}:${paddedSecs}`;
  }
  return `${mins}:${paddedSecs}`;
}

export function getTrackThumbnail(track) {
  if (!track || typeof track !== 'object') {
    return MEDIA_ORBIT_DEFAULT_COVER;
  }
  if (track.coverUrl) {
    return track.coverUrl;
  }
  if (track.thumbnail) {
    return track.thumbnail;
  }
  const id = typeof track.id === 'string' ? track.id.trim() : '';
  const source = typeof track.source === 'string' ? track.source.toLowerCase() : '';
  if (
    source === 'synth' ||
    source === 'mp3' ||
    id.startsWith('synth-') ||
    id.startsWith('mp3-') ||
    !id
  ) {
    return MEDIA_ORBIT_DEFAULT_COVER;
  }
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}

export function getTrackMetadataLine(track) {
  if (!track || typeof track !== 'object') {
    return '';
  }
  const parts = [];
  if (track.genre) {
    parts.push(String(track.genre).trim());
  }
  const bpm = Number(track.bpm);
  if (Number.isFinite(bpm) && bpm > 0) {
    parts.push(`${Math.round(bpm)} BPM`);
  }
  if (track.frequencyLabel) {
    parts.push(String(track.frequencyLabel).trim());
  }
  if (track.isLive) {
    parts.push('Live');
  }
  return parts.filter(Boolean).join(' • ');
}

export function filterOrbitTracks(tracks, query) {
  if (!Array.isArray(tracks)) {
    return [];
  }
  const normalized = `${query ?? ''}`.trim().toLowerCase();
  if (!normalized) {
    return tracks;
  }
  return tracks.filter((track) => {
    if (!track || typeof track !== 'object') return false;
    const haystack = [
      track.title,
      track.artist,
      track.channelTitle,
      track.genre,
      track.frequencyLabel,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

export function readMediaStorage(key, fallback = null) {
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null || raw === undefined) {
      return fallback;
    }
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeMediaStorage(key, value) {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
