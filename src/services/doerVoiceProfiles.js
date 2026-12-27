/**
 * Doer OS - "Doer" Voice Personas & Qwen3-TTS Client Engine
 * Maps 6 sleek tactical Doer personas onto official Alibaba Model Studio
 * Qwen3-TTS voices (`qwen3-tts-flash`) with tuned browser Web Speech fallbacks
 * so voice switching works immediately even before DASHSCOPE_API_KEY / QWEN_API_KEY is added.
 */

export const DOER_VOICE_STORAGE_KEY = 'doer-voice-profile';

export const DOER_VOICE_PROFILES = [
  {
    id: 'doer-core',
    label: 'Core',
    fullName: 'Doer Core',
    role: 'Tactical Command',
    qwenVoice: 'Elias',
    language: 'English',
    tagline: 'Calm, precise systems co-pilot.',
    greeting: 'Doer Core online. All systems nominal. How shall we proceed?',
    accentHex: '#38bdf8',
    accentRgb: '56, 189, 248',
    webSpeech: {
      pitch: 0.9,
      rate: 1.0,
      preferKeywords: ['daniel', 'google uk english male', 'george', 'oliver', 'david', 'ryan', 'male'],
    },
  },
  {
    id: 'doer-atlas',
    label: 'Atlas',
    fullName: 'Doer Atlas',
    role: 'Deep Strategist',
    qwenVoice: 'Eldric Sage',
    language: 'English',
    tagline: 'Measured, analytical baritone.',
    greeting: 'Doer Atlas engaged. Ready to map your next breakthrough.',
    accentHex: '#f59e0b',
    accentRgb: '245, 158, 11',
    webSpeech: {
      pitch: 0.78,
      rate: 0.94,
      preferKeywords: ['arthur', 'guy', 'mark', 'aaron', 'alex', 'rishi', 'male'],
    },
  },
  {
    id: 'doer-nova',
    label: 'Nova',
    fullName: 'Doer Nova',
    role: 'Warm Co-Pilot',
    qwenVoice: 'Cherry',
    language: 'English',
    tagline: 'Bright, natural conversational guide.',
    greeting: 'Doer Nova online. Ready whenever you want to think out loud.',
    accentHex: '#fb7185',
    accentRgb: '251, 113, 133',
    webSpeech: {
      pitch: 1.08,
      rate: 1.04,
      preferKeywords: ['aria', 'jenny', 'samantha', 'google uk english female', 'eve', 'female'],
    },
  },
  {
    id: 'doer-vega',
    label: 'Vega',
    fullName: 'Doer Vega',
    role: 'Crisp Analyst',
    qwenVoice: 'Serena',
    language: 'English',
    tagline: 'Composed, clear research synthesis.',
    greeting: 'Doer Vega initialized. Standing by for live analysis.',
    accentHex: '#34d399',
    accentRgb: '52, 211, 153',
    webSpeech: {
      pitch: 1.0,
      rate: 1.02,
      preferKeywords: ['neerja', 'natasha', 'libby', 'serena', 'zira', 'female'],
    },
  },
  {
    id: 'doer-helios',
    label: 'Helios',
    fullName: 'Doer Helios',
    role: 'Creative Spark',
    qwenVoice: 'Ethan',
    language: 'English',
    tagline: 'Fast, upbeat brainstorming energy.',
    greeting: 'Doer Helios live. Let us throw around some bold ideas.',
    accentHex: '#ff5a00',
    accentRgb: '255, 90, 0',
    webSpeech: {
      pitch: 1.02,
      rate: 1.1,
      preferKeywords: ['andrew', 'eric', 'thomas', 'google us english', 'male'],
    },
  },
  {
    id: 'doer-vivian',
    label: 'Vivian',
    fullName: 'Doer Vivian',
    role: 'Sharp Tactician',
    qwenVoice: 'Vivian',
    language: 'English',
    tagline: 'Direct, razor-sharp executive tone.',
    greeting: 'Doer Vivian standing by. Give me the target.',
    accentHex: '#a78bfa',
    accentRgb: '167, 139, 250',
    webSpeech: {
      pitch: 0.96,
      rate: 1.06,
      preferKeywords: ['sonia', 'hazel', 'karen', 'moira', 'female'],
    },
  },
];

export function getDoerVoiceProfile(profileId) {
  return (
    DOER_VOICE_PROFILES.find((item) => item.id === profileId) || DOER_VOICE_PROFILES[0]
  );
}

export function loadSavedDoerVoiceId() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DOER_VOICE_PROFILES[0].id;
    const raw = window.localStorage.getItem(DOER_VOICE_STORAGE_KEY);
    if (raw && DOER_VOICE_PROFILES.some((item) => item.id === raw)) return raw;
  } catch {
    // Ignore storage errors
  }
  return DOER_VOICE_PROFILES[0].id;
}

export function saveDoerVoiceId(profileId) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(DOER_VOICE_STORAGE_KEY, profileId);
    }
  } catch {
    // Ignore storage errors
  }
}

export function pickBrowserVoiceForProfile(voices = [], profile) {
  if (!Array.isArray(voices) || !voices.length) return null;
  const target = profile || DOER_VOICE_PROFILES[0];
  const englishVoices = voices.filter((v) => /^en(-|$)/i.test(v?.lang || ''));
  const pool = englishVoices.length ? englishVoices : voices;
  const prefs = target.webSpeech?.preferKeywords || [];

  return (
    [...pool].sort((a, b) => {
      const aName = `${a?.name || ''}`.toLowerCase();
      const bName = `${b?.name || ''}`.toLowerCase();
      const aNat = /natural|online|neural/.test(aName) ? 1 : 0;
      const bNat = /natural|online|neural/.test(bName) ? 1 : 0;
      const aIdx = prefs.findIndex((kw) => aName.includes(kw));
      const bIdx = prefs.findIndex((kw) => bName.includes(kw));
      const aRank = aIdx === -1 ? prefs.length : aIdx;
      const bRank = bIdx === -1 ? prefs.length : bIdx;
      return bNat - aNat || aRank - bRank;
    })[0] || null
  );
}

import { hasBackendApi } from './apiAvailability.js';

export async function fetchDoerTtsStatus() {
  try {
    const base = import.meta.env?.VITE_API_BASE_URL || '';
    if (!hasBackendApi(base)) {
      return { qwenConfigured: false, endpointMode: 'browser-fallback' };
    }
    const res = await fetch(`${base}/api/voice/status`, {
      headers: { Accept: 'application/json' },
    });
    const ct = res.headers?.get?.('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      return { qwenConfigured: false, endpointMode: 'browser-fallback' };
    }
    return await res.json();
  } catch {
    return { qwenConfigured: false, endpointMode: 'browser-fallback' };
  }
}

export async function requestQwenTtsAudio({ text, profile, signal }) {
  const activeProfile = profile || DOER_VOICE_PROFILES[0];
  const base = import.meta.env?.VITE_API_BASE_URL || '';
  if (!hasBackendApi(base)) {
    return { ok: false, provider: 'browser-fallback' };
  }
  const res = await fetch(`${base}/api/voice/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    signal,
    body: JSON.stringify({
      text,
      voiceId: activeProfile.id,
      qwenVoice: activeProfile.qwenVoice,
      language: activeProfile.language || 'English',
    }),
  });
  const ct = res.headers?.get?.('content-type') || '';
  if (!res.ok || !ct.includes('application/json')) {
    return { ok: false, provider: 'browser-fallback' };
  }
  return await res.json();
}
