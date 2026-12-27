import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Clock,
  Hand,
  Heart,
  MessageSquare,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Send,
  SkipBack,
  SkipForward,
  Sparkles,
  Telescope,
  BookOpen,
  ExternalLink,
  Timer,
  X,
} from 'lucide-react';

import { CURATED_MP3S, useBackgroundAudio } from './BackgroundAudioProvider.jsx';
import {
  STUDENT_TOPIC_PRESETS,
  detectSpaceTopic,
  fetchNasaSpaceImages,
  searchFreeStudentKnowledge,
} from '../services/openKnowledgeClient.js';
import { fetchVisualCardsClient } from '../services/freeConnectorsClient.js';
import {
  pushLiveRunEvent,
  subscribeDoerLive,
  updateLiveNasaImages,
  updateLiveResearch,
} from '../services/doerLiveBus.js';

const ZEN_WIDGET_STORAGE_KEY = 'doer_zen_widgets';

function extractImageSearchQuery(rawText = '') {
  const cleaned = `${rawText || ''}`.trim();
  if (!cleaned) return '';
  const stripped = cleaned
    .replace(/^(please\s+)?(can you\s+|could you\s+)?(show|fetch|find|get|search|give|provide|display|load|bring|generate)(\s+me)?(\s+(some|an?|the|real|live|hd))?\s+(images?|pictures?|photos?|pics?|visuals?|wallpapers?)\s+(of|about|for|from|on)?\s*/i, '')
    .replace(/\s*(from\s+(the\s+)?internet|around\s+(the\s+)?circle|in\s+zen\s*space|please)\s*$/i, '')
    .trim();
  return stripped || cleaned;
}

const DEFAULT_ZEN_WIDGETS = {
  askBar: true,
  clock: false,
  focusTimer: false,
  audioDeck: false,
  quickLinks: false,
  gestureStatus: false,
  nasaSpace: true,
  knowledgeHub: false,
};

const ZEN_WIDGET_OPTIONS = [
  {
    id: 'askBar',
    label: 'Ask Doer Bar',
    description: 'Minimal floating command bar below the planet',
    icon: MessageSquare,
  },
  {
    id: 'clock',
    label: 'Cosmic Clock',
    description: 'Ambient time and date readout above the planet',
    icon: Clock,
  },
  {
    id: 'focusTimer',
    label: 'Focus Timer',
    description: 'Pomodoro countdown synchronized with Doer Focus',
    icon: Timer,
  },
  {
    id: 'audioDeck',
    label: 'Interstellar Synth Deck',
    description: '432Hz offline WebAudio spectrum, warmth & resonance',
    icon: Music2,
  },
  {
    id: 'quickLinks',
    label: 'Quick Orbits',
    description: 'Minimal sector shortcuts for instant navigation',
    icon: Sparkles,
  },
  {
    id: 'gestureStatus',
    label: 'Hand Control Pill',
    description: 'One-tap hand tracking toggle inside Zen Space',
    icon: Hand,
  },
  {
    id: 'nasaSpace',
    label: 'NASA Live Space',
    description: 'Auto-loads contextual NASA images when discussing space',
    icon: Telescope,
  },
  {
    id: 'knowledgeHub',
    label: '2027 Student APIs',
    description: 'Free papers & books: Neuroscience, Nervous System & Philosophy',
    icon: BookOpen,
  },
];

const ZEN_QUICK_ORBITS = [
  { id: 'chat', label: 'Chat' },
  { id: 'home', label: 'Home' },
  { id: 'research', label: 'Research' },
  { id: 'run', label: 'Run' },
  { id: 'apps', label: 'Apps' },
  { id: 'gesture', label: 'Gesture Lab' },
];

function readZenWidgetConfig() {
  if (typeof window === 'undefined') {
    return DEFAULT_ZEN_WIDGETS;
  }
  try {
    const raw = window.localStorage.getItem(ZEN_WIDGET_STORAGE_KEY);
    if (!raw) return DEFAULT_ZEN_WIDGETS;
    return { ...DEFAULT_ZEN_WIDGETS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_ZEN_WIDGETS;
  }
}

function formatFocusClock(totalSeconds) {
  const safe = Math.max(0, Math.round(totalSeconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Full-bleed ultra-minimalist Zen Space modeled after Comet Browser's /b/zen view.
 * Combines the central eclipse planet, NASA Spitzer cosmic backdrop, ambient audio toggle,
 * and a Comet-style bottom-left widget selector pill.
 */
function ZenSpaceView({
  assistantHub,
  currentSearch = '',
  focusTimeRemaining = 1500,
  gestureControlEnabled = false,
  gestureControlStatus = { state: 'off' },
  isFocusTimerActive = false,
  onExecuteCommand,
  onExit,
  onNavigate,
  onPauseFocusTimer,
  onResetFocusTimer,
  onStartFocusTimer,
  onToggleGestureControl,
}) {
  const planetPatternId = useId();
  const {
    activeSource,
    buildAdaptivePlaylist,
    changeSynthResonance,
    changeSynthWarmth,
    currentTrack,
    getAnalyserNode,
    isBuildingPlaylist,
    isPlaying,
    likedIds = [],
    playNext,
    playPrevious,
    playTrack,
    playlistReason,
    recommendations = [],
    smartPlaylist = [],
    synthResonance = 48,
    synthWarmth = 64,
    toggleLike,
    togglePlay,
  } = useBackgroundAudio();

  const [widgetsOpen, setWidgetsOpen] = useState(false);
  const [ambientPaused, setAmbientPaused] = useState(false);
  const [audioDeckTab, setAudioDeckTab] = useState('synth'); // 'synth' | 'youtube'
  const [widgetConfig, setWidgetConfig] = useState(readZenWidgetConfig);
  const [now, setNow] = useState(() => new Date());
  const [promptText, setPromptText] = useState('');
  const [lastSubmittedQuery, setLastSubmittedQuery] = useState('');
  const [nasaPhoto, setNasaPhoto] = useState(null);
  const [nasaTopic, setNasaTopic] = useState('');
  const [orbitImages, setOrbitImages] = useState([]);
  const [orbitImageLoading, setOrbitImageLoading] = useState(false);
  const [orbitImageTopic, setOrbitImageTopic] = useState('');
  const [selectedOrbitImg, setSelectedOrbitImg] = useState(null);
  const [knowledgeQuery, setKnowledgeQuery] = useState('');
  const [knowledgeResults, setKnowledgeResults] = useState([]);
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);

  const loadOrbitImagesForQuery = async (rawQuery) => {
    const topic = extractImageSearchQuery(rawQuery) || 'james webb nebula';
    const spaceHit = detectSpaceTopic(topic);
    setOrbitImageLoading(true);
    setOrbitImageTopic(topic);
    try {
      const items = await fetchVisualCardsClient(spaceHit || topic, {
        preferNasa: Boolean(spaceHit),
        limit: 6,
      });
      if (Array.isArray(items) && items.length > 0) {
        const cleanItems = items.filter((it) => it && it.imageUrl).slice(0, 6);
        setOrbitImages(cleanItems);
        setNasaPhoto(cleanItems[0]);
        setNasaTopic(topic);
        if (spaceHit) {
          updateLiveNasaImages({ topic: spaceHit, images: cleanItems });
        }
        pushLiveRunEvent({
          stage: 'Zen Visual Orbit',
          source: spaceHit ? 'NASA Image Library' : 'Wikimedia Commons',
          detail: `Loaded ${cleanItems.length} images for "${topic}" around center circle`,
          status: 'done',
          count: cleanItems.length,
          url: cleanItems[0].url || '',
        });
      }
    } catch {
      // Non-blocking fallback
    } finally {
      setOrbitImageLoading(false);
    }
  };

  // Sync live NASA imagery & student research from the cross-surface Doer Live Bus
  useEffect(() => {
    return subscribeDoerLive((snap) => {
      if (snap.nasaImages?.length) {
        setNasaPhoto(snap.nasaImages[0]);
        setNasaTopic(snap.spaceTopic || '');
        setOrbitImages((prev) => (prev.length ? prev : snap.nasaImages.slice(0, 6)));
        setOrbitImageTopic((prev) => prev || snap.spaceTopic || '');
      }
      if (snap.researchResults?.length && !knowledgeResults.length) {
        setKnowledgeResults(snap.researchResults.slice(0, 6));
      }
    });
  }, []);

  // Automatically fetch contextual NASA / Wikimedia internet images around the center circle
  useEffect(() => {
    if (!widgetConfig.nasaSpace) return undefined;
    const latestUserMsg = [...(assistantHub?.activity || [])]
      .reverse()
      .find((m) => m?.role === 'user' && m?.text)?.text || '';
    const candidate = lastSubmittedQuery || currentSearch || latestUserMsg || 'james webb nebula';
    const topic = extractImageSearchQuery(candidate) || 'james webb nebula';
    const spaceHit = detectSpaceTopic(topic);
    let cancelled = false;
    setOrbitImageLoading(true);
    fetchVisualCardsClient(spaceHit || topic, {
      preferNasa: Boolean(spaceHit),
      limit: 6,
    })
      .then((items) => {
        if (cancelled || !Array.isArray(items) || !items.length) return;
        const cleanItems = items.filter((it) => it && it.imageUrl).slice(0, 6);
        if (!cleanItems.length) return;
        setOrbitImages(cleanItems);
        setOrbitImageTopic(topic);
        setNasaPhoto(cleanItems[0]);
        setNasaTopic(spaceHit || topic);
        if (spaceHit) {
          updateLiveNasaImages({ topic: spaceHit, images: cleanItems });
        }
        pushLiveRunEvent({
          stage: 'Zen Visual Orbit',
          source: spaceHit ? 'NASA Image Library' : 'Wikimedia Commons',
          detail: `Loaded ${cleanItems.length} images for "${topic}"`,
          status: 'done',
          count: cleanItems.length,
          url: cleanItems[0].url || '',
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setOrbitImageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [widgetConfig.nasaSpace, lastSubmittedQuery, currentSearch, assistantHub?.activity?.length]);

  const runKnowledgeSearch = async (queryText) => {
    const clean = `${queryText || ''}`.trim();
    if (!clean) return;
    setKnowledgeQuery(clean);
    setKnowledgeLoading(true);
    pushLiveRunEvent({
      stage: 'Student Research',
      source: 'NASA · OpenAlex · Europe PMC · Wikipedia · Open Library',
      detail: `Searching free repositories for "${clean}"`,
      status: 'running',
      query: clean,
    });
    try {
      const data = await searchFreeStudentKnowledge(clean);
      setKnowledgeResults((data.results || []).slice(0, 8));
      updateLiveResearch({
        query: clean,
        results: data.results || [],
        sourceBreakdown: data.sourceBreakdown || {},
      });
      pushLiveRunEvent({
        stage: 'Student Research',
        source: Object.keys(data.sourceBreakdown || {}).join(', ') || 'Open Knowledge',
        detail: `Found ${data.totalResults || 0} open-access results`,
        status: 'done',
        count: data.totalResults || 0,
      });
      void loadOrbitImagesForQuery(clean);
      const spaceHit = detectSpaceTopic(clean);
      if (spaceHit) {
        const imgs = await fetchNasaSpaceImages(spaceHit, 3).catch(() => []);
        if (imgs.length) {
          setNasaPhoto(imgs[0]);
          setNasaTopic(spaceHit);
          updateLiveNasaImages({ topic: spaceHit, images: imgs });
        }
      }
    } finally {
      setKnowledgeLoading(false);
    }
  };

  const planetStageRef = useRef(null);
  const spectrumCanvasRef = useRef(null);
  const widgetDrawerRef = useRef(null);
  const widgetToggleRef = useRef(null);

  const activeWidgetCount = Object.values(widgetConfig).filter(Boolean).length;

  useEffect(() => {
    try {
      window.localStorage.setItem(ZEN_WIDGET_STORAGE_KEY, JSON.stringify(widgetConfig));
    } catch {
      // Ignore storage quota errors
    }
  }, [widgetConfig]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('doer:zen-ambient-toggle', { detail: { paused: ambientPaused } }),
    );
  }, [ambientPaused]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined') {
        window.__doerAudioEnergy = 0;
      }
      window.dispatchEvent(
        new CustomEvent('doer:zen-ambient-toggle', { detail: { paused: false } }),
      );
    };
  }, []);

  // 60Hz ref-driven audio spectrum & concentric planet harmonic aura loop (0 React re-renders)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    let rafId = 0;
    const freqBins = new Uint8Array(128);
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothTreble = 0;

    const tick = (ts) => {
      const t = ts * 0.001;
      const analyser = getAnalyserNode?.();
      let bass = 0;
      let mid = 0;
      let treble = 0;
      let hasLiveSignal = false;

      if (isPlaying && analyser) {
        analyser.getByteFrequencyData(freqBins);
        for (let i = 1; i < 12; i += 1) bass += freqBins[i];
        bass /= 11 * 255;
        for (let i = 12; i < 42; i += 1) mid += freqBins[i];
        mid /= 30 * 255;
        for (let i = 42; i < 96; i += 1) treble += freqBins[i];
        treble /= 54 * 255;
        hasLiveSignal = bass + mid + treble > 0.015;
      }

      if (isPlaying && !hasLiveSignal) {
        // Gentle organic 432Hz harmonic envelope floor when muted or warming up
        bass = 0.34 + 0.16 * Math.sin(t * 1.45);
        mid = 0.26 + 0.14 * Math.sin(t * 2.1 + 1.1);
        treble = 0.18 + 0.1 * Math.sin(t * 3.05 + 2.4);
      }

      smoothBass += (bass - smoothBass) * 0.14;
      smoothMid += (mid - smoothMid) * 0.14;
      smoothTreble += (treble - smoothTreble) * 0.14;

      window.__doerAudioEnergy = isPlaying
        ? Math.min(1, smoothBass * 0.65 + smoothMid * 0.35)
        : 0;

      if (planetStageRef.current) {
        planetStageRef.current.style.setProperty('--zen-bass', smoothBass.toFixed(3));
        planetStageRef.current.style.setProperty('--zen-mid', smoothMid.toFixed(3));
        planetStageRef.current.style.setProperty('--zen-treble', smoothTreble.toFixed(3));
      }

      const canvas = spectrumCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const barCount = 36;
          const gap = 3;
          const barW = (w - gap * (barCount - 1)) / barCount;
          const warmthFactor = 0.65 + (synthWarmth / 100) * 0.55;
          const resFactor = 0.65 + (synthResonance / 100) * 0.65;

          for (let i = 0; i < barCount; i += 1) {
            const x = i * (barW + gap);
            // Background guide track bar
            ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
            ctx.beginPath();
            ctx.roundRect
              ? ctx.roundRect(x, 2, barW, h - 4, 2)
              : ctx.rect(x, 2, barW, h - 4);
            ctx.fill();

            let level = 0.08;
            if (isPlaying) {
              if (hasLiveSignal) {
                const binIndex = Math.min(110, Math.floor(1 + Math.pow(i / barCount, 1.45) * 78));
                level = Math.max(0.1, (freqBins[binIndex] / 255) * 1.28);
              } else {
                const bell = Math.exp(-Math.pow((i - 9) / 10, 2)) * warmthFactor;
                const overtone = Math.exp(-Math.pow((i - 23) / 8, 2)) * 0.52 * resFactor;
                const wave = 0.72 + 0.28 * Math.sin(t * 2.6 + i * 0.34);
                level = Math.min(0.95, Math.max(0.1, (bell + overtone) * wave));
              }
            }

            const activeH = Math.max(3, Math.round(level * (h - 6)));
            const y = h - 2 - activeH;
            ctx.fillStyle = isPlaying
              ? i < 22
                ? 'rgba(0, 229, 170, 0.92)'
                : 'rgba(124, 243, 215, 0.78)'
              : 'rgba(0, 229, 170, 0.25)';
            ctx.beginPath();
            ctx.roundRect
              ? ctx.roundRect(x, y, barW, activeH, 2)
              : ctx.rect(x, y, barW, activeH);
            ctx.fill();
          }
        }
      }

      if (isPlaying || widgetConfig.audioDeck) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [getAnalyserNode, isPlaying, synthResonance, synthWarmth, widgetConfig.audioDeck]);

  useEffect(() => {
    if (!widgetConfig.clock) {
      return undefined;
    }
    setNow(new Date());
    const intervalId = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [widgetConfig.clock]);

  useEffect(() => {
    const handlePointerMove = (event) => {
      if (!planetStageRef.current) return;
      const nx = (event.clientX / (window.innerWidth || 1) - 0.5) * 2;
      const ny = (event.clientY / (window.innerHeight || 1) - 0.5) * 2;
      planetStageRef.current.style.setProperty('--zen-shift-x', `${(-nx * 14).toFixed(2)}px`);
      planetStageRef.current.style.setProperty('--zen-shift-y', `${(-ny * 10).toFixed(2)}px`);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, []);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (!widgetsOpen) return;
      if (
        widgetDrawerRef.current?.contains(event.target) ||
        widgetToggleRef.current?.contains(event.target)
      ) {
        return;
      }
      setWidgetsOpen(false);
    };

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (widgetsOpen) {
        setWidgetsOpen(false);
      } else {
        onExit?.();
      }
    };

    const handleGestureAction = (event) => {
      if (event.detail?.action !== 'close-surface') return;
      if (widgetsOpen) {
        setWidgetsOpen(false);
      } else {
        onExit?.();
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('doer:gesture-action', handleGestureAction);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('doer:gesture-action', handleGestureAction);
    };
  }, [onExit, widgetsOpen]);

  const toggleWidget = (widgetId) => {
    setWidgetConfig((prev) => ({
      ...prev,
      [widgetId]: !prev[widgetId],
    }));
  };

  const resetWidgets = () => {
    setWidgetConfig(DEFAULT_ZEN_WIDGETS);
  };

  const handleZenPromptSubmit = async (event) => {
    event.preventDefault();
    const clean = promptText.trim();
    if (!clean) return;
    setLastSubmittedQuery(clean);
    setPromptText('');
    // Fetch real internet images directly around the center circle on every prompt
    if (widgetConfig.nasaSpace) {
      void loadOrbitImagesForQuery(clean);
    }
    const wantsImageOnly = /\b(images?|pictures?|photos?|pics?|visuals?)\b/i.test(clean);
    if (!wantsImageOnly) {
      await onExecuteCommand?.(clean);
    }
  };

  const latestReplyText = lastSubmittedQuery
    ? assistantHub?.resultCards?.[0]?.summary || assistantHub?.statusText || ''
    : '';

  const formattedTime = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const formattedDate = now.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div
      className={`zen-space-shell ${ambientPaused ? 'zen-space-paused' : ''}`.trim()}
      data-zen-space="true"
    >
      {/* Contextual live NASA backdrop overlay (transparent & non-blocking) */}
      {widgetConfig.nasaSpace && nasaPhoto?.imageUrl ? (
        <>
          <img
            alt={nasaPhoto.title || 'NASA space visual'}
            src={nasaPhoto.imageUrl}
            style={{
              position: 'fixed',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: 0.24,
              pointerEvents: 'none',
              zIndex: 0,
              transition: 'opacity 0.6s ease',
            }}
          />
          <a
            href={nasaPhoto.url || 'https://images.nasa.gov'}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              position: 'fixed',
              right: 20,
              bottom: 22,
              zIndex: 25,
              maxWidth: 280,
              padding: '8px 12px',
              borderRadius: 12,
              background: 'rgba(6, 11, 22, 0.36)',
              backdropFilter: 'blur(14px)',
              WebkitBackdropFilter: 'blur(14px)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#eef2f7',
              textDecoration: 'none',
              fontSize: 11,
              display: 'grid',
              gap: 2,
            }}
          >
            <span style={{ color: '#7cf3d7', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Telescope size={11} /> {nasaPhoto.credit || 'NASA Public Domain'}{nasaTopic ? ` · ${nasaTopic}` : ''}
            </span>
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {nasaPhoto.title}
            </span>
          </a>
        </>
      ) : null}

      {/* Top-left Comet-style minimal glyph */}
      <button
        aria-label="Return to Doer Chat"
        className="zen-emblem-btn"
        onClick={() => onExit?.()}
        title="Return to Doer Workspace"
        type="button"
      >
        <svg
          aria-hidden="true"
          className="zen-emblem-svg"
          fill="none"
          viewBox="0 0 32 32"
        >
          <path
            d="M5 17.5C5 10.6 10.6 5 17.5 5c4.5 0 8.5 2.4 10.7 6"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.9"
          />
          <path
            d="M9.4 21.6A9.8 9.8 0 0 1 17.8 9.4c2.8 0 5.3 1.2 7.1 3.1"
            stroke="currentColor"
            strokeLinecap="round"
            strokeOpacity="0.82"
            strokeWidth="1.8"
          />
          <path
            d="M14 25a6.2 6.2 0 0 1 3.8-11.2c1.6 0 3 .6 4.1 1.6"
            stroke="currentColor"
            strokeLinecap="round"
            strokeOpacity="0.65"
            strokeWidth="1.7"
          />
        </svg>
      </button>

      {/* Subtle top-right Exit & Hand Control utilities */}
      <div className="zen-top-controls">
        <button
          className={`zen-ghost-pill ${gestureControlEnabled ? 'zen-ghost-pill-live' : ''}`.trim()}
          onClick={() => onToggleGestureControl?.()}
          title="Toggle hand gesture cursor inside Zen Space"
          type="button"
        >
          <Hand size={13} />
          <span>{gestureControlEnabled ? 'Hand Live' : 'Hand Control'}</span>
        </button>
        <button
          className="zen-ghost-pill"
          onClick={() => onExit?.()}
          title="Exit Zen Space (Esc)"
          type="button"
        >
          <X size={13} />
          <span>Exit Zen</span>
        </button>
      </div>

      {/* Central Comet-inspired 3D celestial sphere, harmonic sound-wave aura & orbital image ring */}
      <div className="zen-planet-stage" ref={planetStageRef}>
        <div aria-hidden="true" className="zen-planet-aura" />
        <div
          aria-hidden="true"
          className={`zen-planet-harmonics ${isPlaying ? 'is-playing' : ''}`.trim()}
        >
          <span className="zen-harmonic-ring zen-harmonic-ring-1" />
          <span className="zen-harmonic-ring zen-harmonic-ring-2" />
          <span className="zen-harmonic-ring zen-harmonic-ring-3" />
          <span className="zen-harmonic-ring zen-harmonic-ring-4" />
        </div>
        <div aria-hidden="true" className="zen-planet-moon" />
        <div aria-hidden="true" className="zen-planet-body">
          <svg
            className="zen-planet-surface"
            viewBox="0 0 200 200"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <filter id={planetPatternId}>
                <feTurbulence
                  baseFrequency="0.044 0.056"
                  numOctaves="5"
                  seed="14"
                  type="fractalNoise"
                />
                <feColorMatrix
                  type="matrix"
                  values="
                    1.2  0.2  0    0 -0.22
                    0.3  0.7  0.3  0 -0.25
                    0.1  0.6  0.9  0 -0.18
                    0    0    0    0.72 0"
                />
              </filter>
            </defs>
            <rect
              filter={`url(#${planetPatternId})`}
              height="200"
              opacity="0.68"
              width="200"
              x="0"
              y="0"
            />
          </svg>
          <div className="zen-planet-terminator" />
          <div className="zen-planet-rim" />
        </div>
      </div>

      {/* Live Orbiting Internet Images Ring surrounding the center circle (NASA + Wikimedia Commons) */}
      {widgetConfig.nasaSpace && orbitImages.length > 0 ? (
        <div
          aria-label={`Images around Zen Space for ${orbitImageTopic || 'current topic'}`}
          className={`zen-orbit-gallery ${ambientPaused ? 'is-paused' : ''}`.trim()}
        >
          <div className="zen-orbit-track">
            {orbitImages.map((img, idx) => {
              const angleDeg = (360 / orbitImages.length) * idx;
              return (
                <div
                  key={img.id || img.imageUrl || idx}
                  className="zen-orbit-slot"
                  style={{ '--zen-orbit-angle': `${angleDeg}deg` }}
                >
                  <button
                    className="zen-orbit-card"
                    onClick={() => setSelectedOrbitImg(img)}
                    title={`${img.title} (${img.source || 'Internet'}) — click to expand`}
                    type="button"
                  >
                    <img
                      alt={img.title || orbitImageTopic || 'Fetched visual'}
                      loading="lazy"
                      src={img.imageUrl}
                      onError={(e) => {
                        e.currentTarget.closest('.zen-orbit-slot')?.setAttribute('style', 'display:none');
                      }}
                    />
                    <span className="zen-orbit-card-cap">
                      {img.title}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
          {orbitImageLoading ? (
            <div className="zen-orbit-status">Fetching visuals for “{orbitImageTopic}”…</div>
          ) : null}
        </div>
      ) : null}

      {/* Full-size transparent lightbox when clicking any orbiting image card */}
      <AnimatePresence>
        {selectedOrbitImg ? (
          <motion.div
            animate={{ opacity: 1 }}
            className="zen-orbit-lightbox"
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
            onClick={() => setSelectedOrbitImg(null)}
            role="dialog"
            aria-label={selectedOrbitImg.title || 'Image preview'}
          >
            <div className="zen-orbit-lightbox-inner" onClick={(e) => e.stopPropagation()}>
              <button
                aria-label="Close image preview"
                className="zen-orbit-lightbox-close"
                onClick={() => setSelectedOrbitImg(null)}
                type="button"
              >
                <X size={16} />
              </button>
              <img
                alt={selectedOrbitImg.title || 'Image preview'}
                src={selectedOrbitImg.imageUrl}
              />
              <div className="zen-orbit-lightbox-meta">
                <div>
                  <strong>{selectedOrbitImg.title}</strong>
                  <span>{selectedOrbitImg.credit || selectedOrbitImg.source || 'Public Web'}</span>
                </div>
                <a
                  href={selectedOrbitImg.url || selectedOrbitImg.imageUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Open Source <ExternalLink size={12} />
                </a>
              </div>
              {selectedOrbitImg.description ? (
                <p>{selectedOrbitImg.description}</p>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Optional toggleable Zen HUD widgets */}
      <div className="zen-widgets-layer">
        <AnimatePresence>
          {widgetConfig.clock && (
            <motion.div
              animate={{ opacity: 1, y: 0 }}
              className="zen-widget-clock"
              exit={{ opacity: 0, y: -8 }}
              initial={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
            >
              <strong>{formattedTime}</strong>
              <span>{formattedDate}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {widgetConfig.focusTimer && (
            <motion.div
              animate={{ opacity: 1, scale: 1 }}
              className="zen-widget-card zen-widget-focus"
              exit={{ opacity: 0, scale: 0.96 }}
              initial={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2 }}
            >
              <span className="zen-widget-kicker">Focus Timer</span>
              <strong>{formatFocusClock(focusTimeRemaining)}</strong>
              <div className="zen-widget-mini-actions">
                <button
                  onClick={() =>
                    isFocusTimerActive ? onPauseFocusTimer?.() : onStartFocusTimer?.()
                  }
                  type="button"
                >
                  {isFocusTimerActive ? <Pause size={13} /> : <Play size={13} />}
                  <span>{isFocusTimerActive ? 'Pause' : 'Start'}</span>
                </button>
                <button onClick={() => onResetFocusTimer?.()} type="button">
                  <RotateCcw size={13} />
                  <span>Reset</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {widgetConfig.askBar && (
            <motion.div
              animate={{ opacity: 1, y: 0 }}
              className="zen-widget-ask-wrap"
              exit={{ opacity: 0, y: 10 }}
              initial={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.22 }}
            >
              {latestReplyText ? (
                <div className="zen-widget-ask-reply">
                  <Sparkles size={13} />
                  <span>{latestReplyText}</span>
                </div>
              ) : null}
              <form className="zen-widget-ask-form" onSubmit={handleZenPromptSubmit}>
                <Sparkles className="zen-ask-icon" size={15} />
                <input
                  aria-label="Ask Doer in Zen Space"
                  onChange={(e) => setPromptText(e.target.value)}
                  placeholder="Ask Doer anything in quiet focus..."
                  type="text"
                  value={promptText}
                />
                <button
                  aria-label="Send command"
                  className="zen-ask-send"
                  disabled={!promptText.trim() || assistantHub?.isExecuting}
                  type="submit"
                >
                  <Send size={14} />
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {widgetConfig.audioDeck && (
            <motion.div
              animate={{ opacity: 1, y: 0 }}
              className="zen-widget-card zen-widget-audio zen-synth-deck"
              exit={{ opacity: 0, y: 10 }}
              initial={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.2 }}
            >
              <div style={{ display: 'flex', gap: '6px', marginBottom: '2px' }}>
                <button
                  onClick={() => setAudioDeckTab('synth')}
                  style={{
                    flex: 1,
                    padding: '5px 8px',
                    borderRadius: '999px',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: audioDeckTab === 'synth' ? 'rgba(0, 229, 170, 0.2)' : 'rgba(255,255,255,0.05)',
                    border: `1px solid ${audioDeckTab === 'synth' ? 'rgba(0, 229, 170, 0.55)' : 'rgba(255,255,255,0.1)'}`,
                    color: audioDeckTab === 'synth' ? '#a7f3d0' : '#cbd5e1',
                  }}
                  type="button"
                >
                  432Hz Synth
                </button>
                <button
                  onClick={() => setAudioDeckTab('youtube')}
                  style={{
                    flex: 1,
                    padding: '5px 8px',
                    borderRadius: '999px',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: audioDeckTab === 'youtube' ? 'rgba(56, 189, 248, 0.22)' : 'rgba(255,255,255,0.05)',
                    border: `1px solid ${audioDeckTab === 'youtube' ? 'rgba(56, 189, 248, 0.55)' : 'rgba(255,255,255,0.1)'}`,
                    color: audioDeckTab === 'youtube' ? '#bae6fd' : '#cbd5e1',
                  }}
                  type="button"
                >
                  YouTube Smart Mix
                </button>
              </div>

              <div className="zen-synth-head">
                <div className="zen-audio-meta">
                  <strong>{audioDeckTab === 'youtube' ? 'YouTube Smart Mix' : 'Interstellar Synth Deck'}</strong>
                  <small>
                    {currentTrack?.title ||
                      'Procedural Cosmos · 432Hz Binaural Pad (Offline WebAudio)'}
                  </small>
                </div>
                <div className="zen-synth-transport">
                  <button aria-label="Previous track" onClick={playPrevious} type="button">
                    <SkipBack size={13} />
                  </button>
                  <button
                    aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
                    className={isPlaying ? 'is-playing' : ''}
                    onClick={togglePlay}
                    type="button"
                  >
                    {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                  </button>
                  <button aria-label="Next track" onClick={playNext} type="button">
                    <SkipForward size={13} />
                  </button>
                </div>
              </div>

              {audioDeckTab === 'synth' ? (
                <>
                  <canvas
                    aria-label="432Hz audio frequency spectrum"
                    className="zen-synth-spectrum"
                    height="42"
                    ref={spectrumCanvasRef}
                    width="268"
                  />

                  <div className="zen-synth-sliders">
                    <label className="zen-synth-slider-group">
                      <span>WARMTH</span>
                      <input
                        aria-label="Synth Warmth"
                        max="100"
                        min="0"
                        onChange={(e) => changeSynthWarmth?.(Number(e.target.value))}
                        type="range"
                        value={synthWarmth}
                      />
                    </label>
                    <label className="zen-synth-slider-group">
                      <span>RESONANCE</span>
                      <input
                        aria-label="Synth Resonance"
                        max="100"
                        min="0"
                        onChange={(e) => changeSynthResonance?.(Number(e.target.value))}
                        type="range"
                        value={synthResonance}
                      />
                    </label>
                  </div>

                  {activeSource === 'youtube' ? (
                    <button
                      onClick={() => playTrack(CURATED_MP3S[0])}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '10px',
                        fontSize: '11px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        background: 'rgba(0, 229, 170, 0.14)',
                        border: '1px solid rgba(0, 229, 170, 0.4)',
                        color: '#a7f3d0',
                      }}
                      type="button"
                    >
                      Switch Back to 432Hz Space Synth
                    </button>
                  ) : null}
                </>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '11px', color: 'rgba(188, 208, 228, 0.78)', lineHeight: 1.3 }}>
                    {playlistReason || 'Adaptive YouTube mix from your research & likes'}
                  </div>

                  <button
                    disabled={isBuildingPlaylist}
                    onClick={() => buildAdaptivePlaylist?.({ mood: 'deep-research' })}
                    style={{
                      padding: '7px 10px',
                      borderRadius: '10px',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      background: 'rgba(56, 189, 248, 0.18)',
                      border: '1px solid rgba(56, 189, 248, 0.48)',
                      color: '#e0f2fe',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                    type="button"
                  >
                    <Sparkles size={12} />
                    <span>{isBuildingPlaylist ? 'Curating YouTube Mix…' : 'Generate / Refresh YouTube Mix'}</span>
                  </button>

                  <div style={{ maxHeight: '148px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    {(smartPlaylist.length ? smartPlaylist : recommendations.filter((t) => t.source === 'youtube'))
                      .slice(0, 5)
                      .map((track) => {
                        const isCurrent = currentTrack?.id === track.id;
                        const trackLiked = likedIds.includes(track.id);
                        return (
                          <div
                            key={track.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '5px 7px',
                              borderRadius: '9px',
                              background: isCurrent ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255,255,255,0.04)',
                              border: `1px solid ${isCurrent ? 'rgba(56, 189, 248, 0.4)' : 'rgba(255,255,255,0.07)'}`,
                            }}
                          >
                            <button
                              aria-label={`Play ${track.title}`}
                              onClick={() => playTrack(track)}
                              style={{
                                width: '22px',
                                height: '22px',
                                borderRadius: '999px',
                                border: 'none',
                                background: 'rgba(56, 189, 248, 0.22)',
                                color: '#e0f2fe',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                              type="button"
                            >
                              {isCurrent && isPlaying ? <Pause size={11} /> : <Play size={11} />}
                            </button>
                            <div
                              onClick={() => playTrack(track)}
                              role="button"
                              style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                              tabIndex={0}
                            >
                              <div style={{ fontSize: '11.5px', color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {track.title}
                              </div>
                              <div style={{ fontSize: '10px', color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {track.artist || track.channelTitle || 'YouTube'}
                              </div>
                            </div>
                            <button
                              aria-label={`Like ${track.title}`}
                              onClick={() => toggleLike?.(track)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: trackLiked ? '#fb7185' : '#64748b',
                                cursor: 'pointer',
                                padding: '2px',
                                flexShrink: 0,
                              }}
                              type="button"
                            >
                              <Heart size={12} fill={trackLiked ? 'currentColor' : 'none'} />
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {widgetConfig.gestureStatus && (
            <motion.div
              animate={{ opacity: 1, y: 0 }}
              className="zen-widget-card zen-widget-gesture"
              exit={{ opacity: 0, y: 10 }}
              initial={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.2 }}
            >
              <span className="zen-widget-kicker">Gesture Control</span>
              <strong>
                {gestureControlEnabled
                  ? gestureControlStatus?.state === 'tracking'
                    ? 'Tracking Active'
                    : 'Camera Calibrating...'
                  : 'Standby'}
              </strong>
              <button
                className={`zen-gesture-toggle ${gestureControlEnabled ? 'is-live' : ''}`.trim()}
                onClick={() => onToggleGestureControl?.()}
                type="button"
              >
                <Hand size={13} />
                <span>{gestureControlEnabled ? 'Turn Off' : 'Enable Hand Cursor'}</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {widgetConfig.knowledgeHub && (
            <motion.div
              animate={{ opacity: 1, y: 0 }}
              className="zen-widget-card"
              exit={{ opacity: 0, y: 10 }}
              initial={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.2 }}
              style={{
                width: 'min(360px, calc(100vw - 32px))',
                background: 'rgba(6, 11, 22, 0.42)',
                backdropFilter: 'blur(18px)',
                WebkitBackdropFilter: 'blur(18px)',
                border: '1px solid rgba(124,243,215,0.2)',
                borderRadius: 16,
                padding: 12,
                display: 'grid',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="zen-widget-kicker" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <BookOpen size={12} /> 2027 Free Student APIs
                </span>
                <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.55)' }}>Zero-key open access</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {STUDENT_TOPIC_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => runKnowledgeSearch(preset.query)}
                    style={{
                      fontSize: 10.5,
                      padding: '4px 8px',
                      borderRadius: 999,
                      border: '1px solid rgba(124,243,215,0.28)',
                      background: 'rgba(0,229,170,0.08)',
                      color: '#bdf9ea',
                      cursor: 'pointer',
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runKnowledgeSearch(knowledgeQuery);
                }}
                style={{ display: 'flex', gap: 6 }}
              >
                <input
                  value={knowledgeQuery}
                  onChange={(e) => setKnowledgeQuery(e.target.value)}
                  placeholder="Neuroscience, vagus nerve, Stoicism, JWST..."
                  style={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: 11.5,
                    padding: '6px 9px',
                    borderRadius: 9,
                    border: '1px solid rgba(255,255,255,0.14)',
                    background: 'rgba(0,0,0,0.25)',
                    color: '#fff',
                    outline: 'none',
                  }}
                />
                <button
                  type="submit"
                  disabled={knowledgeLoading}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 9,
                    border: '1px solid rgba(124,243,215,0.35)',
                    background: 'rgba(0,229,170,0.16)',
                    color: '#7cf3d7',
                    fontSize: 11,
                    cursor: 'pointer',
                  }}
                >
                  {knowledgeLoading ? '…' : 'Go'}
                </button>
              </form>
              {knowledgeResults.length > 0 && (
                <div style={{ maxHeight: 165, overflowY: 'auto', display: 'grid', gap: 6 }}>
                  {knowledgeResults.slice(0, 6).map((item, i) => (
                    <a
                      key={`${item.source}-${i}`}
                      href={item.url || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        textDecoration: 'none',
                        padding: '6px 8px',
                        borderRadius: 9,
                        background: 'rgba(255,255,255,0.04)',
                        border: '1px solid rgba(255,255,255,0.07)',
                        color: '#eef2f7',
                        display: 'grid',
                        gap: 2,
                      }}
                    >
                      <span style={{ fontSize: 10, color: '#7cf3d7', display: 'flex', justifyContent: 'space-between' }}>
                        <span>{item.source}{item.year ? ` · ${item.year}` : ''}</span>
                        <ExternalLink size={10} />
                      </span>
                      <span style={{ fontSize: 11.5, fontWeight: 500 }}>{item.title}</span>
                      {item.snippet ? (
                        <span style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.62)' }}>{item.snippet.slice(0, 110)}</span>
                      ) : null}
                    </a>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {widgetConfig.quickLinks && (
            <motion.div
              animate={{ opacity: 1, y: 0 }}
              className="zen-widget-quicklinks"
              exit={{ opacity: 0, y: 10 }}
              initial={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.22 }}
            >
              {ZEN_QUICK_ORBITS.map((orbit) => (
                <button
                  key={orbit.id}
                  onClick={() => onNavigate?.(orbit.id)}
                  type="button"
                >
                  {orbit.label}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom-left Comet controls: circular Play/Pause + ······ Widget Selector */}
      <div className="zen-bottom-left-bar">
        <button
          aria-label={isPlaying ? 'Pause ambient soundtrack' : 'Play ambient soundtrack'}
          className={`zen-control-circle ${isPlaying ? 'is-active' : ''}`.trim()}
          onClick={togglePlay}
          title={
            isPlaying
              ? `Pause (${currentTrack?.title || 'Ambient Audio'})`
              : `Play (${currentTrack?.title || 'Ambient Audio'})`
          }
          type="button"
        >
          {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" style={{ marginLeft: 2 }} />}
        </button>

        <button
          aria-expanded={widgetsOpen}
          aria-label="Zen widgets"
          className={`zen-control-dots-pill ${widgetsOpen || activeWidgetCount > 0 ? 'is-active' : ''}`.trim()}
          onClick={() => setWidgetsOpen((prev) => !prev)}
          ref={widgetToggleRef}
          title="Check Zen Widget options"
          type="button"
        >
          <span aria-hidden="true" className="zen-dots-row">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </span>
        </button>

        <button
          aria-label="Toggle Interstellar Synth Deck"
          aria-pressed={Boolean(widgetConfig.audioDeck)}
          className={`zen-control-freq-pill ${widgetConfig.audioDeck ? 'is-active' : ''}`.trim()}
          onClick={() => toggleWidget('audioDeck')}
          title="Open 432Hz Interstellar Synth Deck"
          type="button"
        >
          432Hz
        </button>
      </div>

      {/* Widget Switcher Popover ("checkwidget option") */}
      <AnimatePresence>
        {widgetsOpen && (
          <motion.div
            animate={{ opacity: 1, y: 0, scale: 1 }}
            aria-label="Zen Space widgets"
            className="zen-widget-popover"
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            ref={widgetDrawerRef}
            role="dialog"
            transition={{ duration: 0.18 }}
          >
            <div className="zen-widget-popover-head">
              <div>
                <span className="zen-widget-kicker">Zen Widgets</span>
                <strong>{activeWidgetCount} active</strong>
              </div>
              <button
                className="zen-reset-btn"
                disabled={activeWidgetCount === 0 && !ambientPaused}
                onClick={() => {
                  resetWidgets();
                  setAmbientPaused(false);
                }}
                type="button"
              >
                Pure Zen
              </button>
            </div>

            <div className="zen-widget-list">
              {ZEN_WIDGET_OPTIONS.map((item) => {
                const Icon = item.icon;
                const checked = Boolean(widgetConfig[item.id]);
                return (
                  <button
                    aria-checked={checked}
                    className={`zen-widget-option-row ${checked ? 'is-checked' : ''}`.trim()}
                    key={item.id}
                    onClick={() => toggleWidget(item.id)}
                    role="switch"
                    type="button"
                  >
                    <span className="zen-widget-option-icon">
                      <Icon size={14} />
                    </span>
                    <span className="zen-widget-option-copy">
                      <strong>{item.label}</strong>
                      <small>{item.description}</small>
                    </span>
                    <span className={`zen-widget-checkbox ${checked ? 'is-checked' : ''}`.trim()}>
                      {checked ? <Check size={12} /> : null}
                    </span>
                  </button>
                );
              })}

              <button
                aria-checked={!ambientPaused}
                className={`zen-widget-option-row ${!ambientPaused ? 'is-checked' : ''}`.trim()}
                onClick={() => setAmbientPaused((prev) => !prev)}
                role="switch"
                type="button"
              >
                <span className="zen-widget-option-icon">
                  <Sparkles size={14} />
                </span>
                <span className="zen-widget-option-copy">
                  <strong>Starfield Motion</strong>
                  <small>{ambientPaused ? 'Cosmos drift paused' : 'Live 3D galactic drift'}</small>
                </span>
                <span className={`zen-widget-checkbox ${!ambientPaused ? 'is-checked' : ''}`.trim()}>
                  {!ambientPaused ? <Check size={12} /> : null}
                </span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default ZenSpaceView;
