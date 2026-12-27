import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createInterstellarSynth } from '../services/interstellarSynth.js';
import { fetchSmartPlaylist } from '../services/dashboardApi.js';
import {
  CURATED_EMBEDDABLE_TRACKS,
  parseYouTubeUrl,
  searchEmbeddableTracks,
} from '../services/youtubeSearchUtil.js';
import {
  reportPlayerState,
  subscribePlayerCommands,
} from '../services/youtubePlayerBus.js';
import {
  DEFAULT_EQ_STATE,
  EQ_PRESETS,
  EQ_STORAGE_KEY,
  createSpatialEqEngine,
} from '../services/spatialEqEngine.js';
import { hasBackendApi } from '../services/apiAvailability.js';

const BackgroundAudioContext = createContext(null);

const YT_SCRIPT_ID = 'yt-iframe-api-script';
const EMBED_ERROR_LABELS = {
  2: 'Invalid YouTube video ID.',
  5: 'HTML5 player playback error.',
  100: 'Video unavailable or removed.',
  101: 'Embedding disabled by video owner.',
  150: 'Embedding restricted by video owner.',
};
const MAX_CONSECUTIVE_SKIP_ERRORS = 8;

const STORAGE_KEYS = {
  currentTrack: 'doer-current-track',
  volume: 'doer-media-volume',
  activeSource: 'doer-active-source',
  synthWarmth: 'doer-synth-warmth',
  synthResonance: 'doer-synth-resonance',
  shuffle: 'doer-media-shuffle',
  repeat: 'doer-media-repeat',
  history: 'doer-media-history',
  likedIds: 'doer-media-liked',
  likedTracks: 'doer-liked-songs',
  affinities: 'doer-media-profile',
  smartPlaylist: 'doer-smart-playlist',
  queue: 'doer-media-queue',
  autoplay: 'doer-autoplay-enabled',
  smartMix: 'doer-smart-mix-enabled',
};

/* Offline procedural WebAudio space synths + fallback ambient streams */
export const CURATED_MP3S = [
  {
    id: 'synth-interstellar-432',
    title: 'Procedural Cosmos · 432Hz Binaural Pad',
    artist: 'Interstellar Synth Deck (Offline WebAudio)',
    album: 'Doer Deep Cosmos Engine',
    coverUrl: './assets/nasa-galactic-cosmos.jpg',
    url: '',
    source: 'synth',
    genre: '432Hz Ambient',
  },
  {
    id: 'synth-solar-wind',
    title: 'Solar Wind · 528Hz Pulsar Harmonics',
    artist: 'Interstellar Synth Deck (Offline WebAudio)',
    album: 'Doer Deep Cosmos Engine',
    coverUrl: './assets/nasa-galactic-cosmos.jpg',
    url: '',
    source: 'synth',
    genre: '528Hz Space',
  },
  {
    id: 'mp3-nebula',
    title: 'Nebula Dreamscape',
    artist: 'Cosmic Echoes',
    album: 'Doer OS Cinematic Soundtrack',
    coverUrl: './assets/nasa-galactic-cosmos.jpg',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    source: 'mp3',
    genre: 'Chill',
  },
  {
    id: 'mp3-cyber',
    title: 'Cybernetic Flow',
    artist: 'Synthwave Pilot',
    album: 'Doer OS Cinematic Soundtrack',
    coverUrl: './assets/nasa-galactic-cosmos.jpg',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
    source: 'mp3',
    genre: 'Energy',
  },
  {
    id: 'mp3-stardust',
    title: 'Stardust Solitude',
    artist: 'Lofi Core',
    album: 'Doer OS Focus Beats',
    coverUrl: './assets/nasa-galactic-cosmos.jpg',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3',
    source: 'mp3',
    genre: 'Focus',
  },
];

// Helper to safe-parse LocalStorage
const getLocalStorage = (key, fallback) => {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const val = localStorage.getItem(key);
    return val !== null ? JSON.parse(val) : fallback;
  } catch {
    return fallback;
  }
};

const setLocalStorage = (key, value) => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
};

const clampPercent = (val, fallback = 60) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, num));
};

const normalizeQueueTrack = (track) => {
  if (!track || !track.id) return null;
  const source = track.source || (track.url ? 'mp3' : 'youtube');
  const thumbnail =
    track.thumbnail ||
    track.thumb ||
    track.coverUrl ||
    (source === 'youtube' ? `https://i.ytimg.com/vi/${track.id}/mqdefault.jpg` : './assets/nasa-galactic-cosmos.jpg');
  return {
    ...track,
    id: track.id,
    title: track.title || 'Untitled Track',
    artist: track.artist || track.channelTitle || track.channel || 'YouTube',
    channelTitle: track.channelTitle || track.channel || track.artist || 'YouTube',
    coverUrl: track.coverUrl || thumbnail,
    thumbnail,
    source,
    genre: track.genre || 'Focus',
  };
};

const initLikedState = () => {
  const rawTracks = getLocalStorage(STORAGE_KEYS.likedTracks, []);
  const rawIds = getLocalStorage(STORAGE_KEYS.likedIds, []);
  const tracks = Array.isArray(rawTracks)
    ? rawTracks.filter((item) => item && item.id)
    : [];
  const idSet = new Set(
    Array.isArray(rawIds) ? rawIds.filter((id) => typeof id === 'string' && id) : [],
  );
  for (const track of tracks) {
    idSet.add(track.id);
  }
  return {
    tracks,
    ids: Array.from(idSet),
  };
};

export function BackgroundAudioProvider({ children }) {
  // Playback states (auto-migrate legacy SoundHelix default to offline 432Hz procedural cosmos synth)
  const [currentTrack, setCurrentTrack] = useState(() => {
    const saved = getLocalStorage(STORAGE_KEYS.currentTrack, null);
    if (!saved || saved.id === 'mp3-deep-space') {
      return CURATED_MP3S[0];
    }
    return saved;
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => clampPercent(getLocalStorage(STORAGE_KEYS.volume, 60), 60));
  const [isMuted, setIsMuted] = useState(false);
  const [activeSource, setActiveSource] = useState(() => {
    const savedTrack = getLocalStorage(STORAGE_KEYS.currentTrack, null);
    if (!savedTrack || savedTrack.id === 'mp3-deep-space' || savedTrack.source === 'synth') {
      return 'synth';
    }
    return savedTrack.source || getLocalStorage(STORAGE_KEYS.activeSource, 'synth');
  });
  const [synthWarmth, setSynthWarmth] = useState(() =>
    clampPercent(getLocalStorage(STORAGE_KEYS.synthWarmth, 64), 64),
  );
  const [synthResonance, setSynthResonance] = useState(() =>
    clampPercent(getLocalStorage(STORAGE_KEYS.synthResonance, 48), 48),
  );
  const [isShuffle, setIsShuffle] = useState(() => Boolean(getLocalStorage(STORAGE_KEYS.shuffle, false)));
  const [isRepeat, setIsRepeat] = useState(() => Boolean(getLocalStorage(STORAGE_KEYS.repeat, false)));
  const [autoplay, setAutoplay] = useState(() => {
    const saved = getLocalStorage(STORAGE_KEYS.autoplay, true);
    return typeof saved === 'boolean' ? saved : true;
  });
  const [smartMixEnabled, setSmartMixEnabled] = useState(() => {
    const saved = getLocalStorage(STORAGE_KEYS.smartMix, true);
    return typeof saved === 'boolean' ? saved : true;
  });
  const [isPopoutOpen, setIsPopoutOpen] = useState(false);
  const [eqState, setEqState] = useState(() => {
    const saved = getLocalStorage(EQ_STORAGE_KEY, null);
    if (!saved || !Array.isArray(saved.gains)) return DEFAULT_EQ_STATE;
    return { ...DEFAULT_EQ_STATE, ...saved };
  });

  // YouTube Player lifecycle states
  const [playerReady, setPlayerReady] = useState(false);
  const [embedError, setEmbedError] = useState(null);

  // Queue, history, likes & recommendation states
  const [queue, setQueue] = useState(() => {
    const saved = getLocalStorage(STORAGE_KEYS.queue, []);
    return Array.isArray(saved) ? saved.map(normalizeQueueTrack).filter(Boolean) : [];
  });
  const [history, setHistory] = useState(() => {
    const saved = getLocalStorage(STORAGE_KEYS.history, []);
    return Array.isArray(saved) ? saved : [];
  });
  const initialLikes = useRef(null);
  if (!initialLikes.current) {
    initialLikes.current = initLikedState();
  }
  const [likedIds, setLikedIds] = useState(() => initialLikes.current.ids);
  const [likedTracks, setLikedTracks] = useState(() => initialLikes.current.tracks);
  const [affinities, setAffinities] = useState(() =>
    getLocalStorage(STORAGE_KEYS.affinities, { genres: {}, artists: {} }),
  );
  const [relatedTracks, setRelatedTracks] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [smartPlaylist, setSmartPlaylist] = useState(() => {
    const saved = getLocalStorage(STORAGE_KEYS.smartPlaylist, []);
    return Array.isArray(saved) ? saved : [];
  });
  const [isBuildingPlaylist, setIsBuildingPlaylist] = useState(false);
  const [playlistMood, setPlaylistMood] = useState('deep-research');
  const [playlistReason, setPlaylistReason] = useState('Adaptive mix ready');
  const [playlistSource, setPlaylistSource] = useState('curated');
  const [researchContext, setResearchContext] = useState({ topics: [], language: 'auto' });

  // Cross-tab leadership tracking
  const [isLeader, setIsLeader] = useState(true);
  const [syncMessage, setSyncMessage] = useState(null);

  // Refs for audio drivers & lifecycle
  const audioRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const ytContainerRef = useRef(null);
  const playerReadyRef = useRef(false);
  const pendingYtLoadRef = useRef(null);
  const unplayableIdsRef = useRef(new Set());
  const consecutiveErrorsRef = useRef(0);
  const autoSkipTimerRef = useRef(null);
  const broadcastChannelRef = useRef(null);
  const playStartTimeRef = useRef(0);
  const skipLoggedRef = useRef(false);
  const loadedTrackSignatureRef = useRef(null);

  // Web Audio API refs for frequency analysis (particles / visualizer) + procedural synth
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const eqEngineRef = useRef(null);
  const sourceNodeRef = useRef(null);
  const synthRef = useRef(null);
  if (!synthRef.current) {
    synthRef.current = createInterstellarSynth();
  }

  // Sync state variables with refs to prevent stale closures in async callbacks
  const currentTrackRef = useRef(currentTrack);
  const recommendationsRef = useRef(recommendations);
  const smartPlaylistRef = useRef(smartPlaylist);
  const queueRef = useRef(queue);
  const historyRef = useRef(history);
  const likedIdsRef = useRef(likedIds);
  const likedTracksRef = useRef(likedTracks);
  const isMutedRef = useRef(isMuted);
  const isShuffleRef = useRef(isShuffle);
  const isRepeatRef = useRef(isRepeat);
  const autoplayRef = useRef(autoplay);
  const smartMixEnabledRef = useRef(smartMixEnabled);
  const activeSourceRef = useRef(activeSource);
  const isPlayingRef = useRef(isPlaying);
  const isLeaderRef = useRef(isLeader);
  const volumeRef = useRef(volume);
  const currentTimeRef = useRef(currentTime);
  const durationRef = useRef(duration);
  const synthWarmthRef = useRef(synthWarmth);
  const synthResonanceRef = useRef(synthResonance);

  // Action refs for stable subscriptions
  const playTrackRef = useRef(() => {});
  const advanceTrackRef = useRef(() => {});
  const playPreviousRef = useRef(() => {});
  const togglePlayRef = useRef(() => {});
  const playAudioRef = useRef(() => {});
  const pauseAudioRef = useRef(() => {});
  const stopPlaybackRef = useRef(() => {});
  const seekToRef = useRef(() => {});
  const changeVolumeRef = useRef(() => {});
  const setMutedStateRef = useRef(() => {});
  const toggleMuteRef = useRef(() => {});

  useEffect(() => { currentTrackRef.current = currentTrack; }, [currentTrack]);
  useEffect(() => { recommendationsRef.current = recommendations; }, [recommendations]);
  useEffect(() => { smartPlaylistRef.current = smartPlaylist; }, [smartPlaylist]);
  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { historyRef.current = history; }, [history]);
  useEffect(() => { likedIdsRef.current = likedIds; }, [likedIds]);
  useEffect(() => { likedTracksRef.current = likedTracks; }, [likedTracks]);
  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  useEffect(() => { isShuffleRef.current = isShuffle; }, [isShuffle]);
  useEffect(() => { isRepeatRef.current = isRepeat; }, [isRepeat]);
  useEffect(() => { autoplayRef.current = autoplay; }, [autoplay]);
  useEffect(() => { smartMixEnabledRef.current = smartMixEnabled; }, [smartMixEnabled]);
  useEffect(() => { activeSourceRef.current = activeSource; }, [activeSource]);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { isLeaderRef.current = isLeader; }, [isLeader]);
  useEffect(() => { volumeRef.current = volume; }, [volume]);
  useEffect(() => { currentTimeRef.current = currentTime; }, [currentTime]);
  useEffect(() => { durationRef.current = duration; }, [duration]);
  useEffect(() => { synthWarmthRef.current = synthWarmth; }, [synthWarmth]);
  useEffect(() => { synthResonanceRef.current = synthResonance; }, [synthResonance]);

  // Persist initial merged likes if needed
  useEffect(() => {
    setLocalStorage(STORAGE_KEYS.likedIds, likedIds);
  }, [likedIds]);

  useEffect(() => {
    setLocalStorage(STORAGE_KEYS.likedTracks, likedTracks);
  }, [likedTracks]);

  const clearAutoSkipTimer = useCallback(() => {
    if (autoSkipTimerRef.current) {
      clearTimeout(autoSkipTimerRef.current);
      autoSkipTimerRef.current = null;
    }
  }, []);

  const clearEmbedError = useCallback(() => {
    setEmbedError(null);
    reportPlayerState({ lastError: null });
  }, []);

  const ensureWebAudioGraph = useCallback(() => {
    try {
      if (!audioContextRef.current && typeof window !== 'undefined') {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256; // 128 frequency bins
          analyser.smoothingTimeConstant = 0.82;
          if (!eqEngineRef.current) {
            eqEngineRef.current = createSpatialEqEngine(ctx, analyser);
            eqEngineRef.current?.applyState(eqState);
          }
          const inputTarget = eqEngineRef.current?.inputNode || analyser;
          if (audioRef.current && !sourceNodeRef.current) {
            const source = ctx.createMediaElementSource(audioRef.current);
            source.connect(inputTarget);
            sourceNodeRef.current = source;
          }
          analyser.connect(ctx.destination);
          audioContextRef.current = ctx;
          analyserRef.current = analyser;
        }
      }
      if (audioContextRef.current && analyserRef.current) {
        if (!eqEngineRef.current) {
          eqEngineRef.current = createSpatialEqEngine(audioContextRef.current, analyserRef.current);
          eqEngineRef.current?.applyState(eqState);
        }
        synthRef.current.attach(
          audioContextRef.current,
          eqEngineRef.current?.inputNode || analyserRef.current,
        );
      }
    } catch (e) {
      console.warn('Web Audio API init failed:', e);
    }
  }, []);

  const broadcastMessage = useCallback((action, payload) => {
    if (broadcastChannelRef.current) {
      try {
        broadcastChannelRef.current.postMessage({
          action,
          payload,
          senderTabId: typeof window !== 'undefined' ? window.name || 'tab' : 'tab',
        });
      } catch {
        // Ignore closed channel
      }
    }
  }, []);

  const applyYtVolume = useCallback((vol, muted) => {
    const p = ytPlayerRef.current;
    if (!p || !playerReadyRef.current) return;
    try {
      if (muted) {
        p.mute?.();
        p.setVolume?.(0);
      } else {
        p.unMute?.();
        p.setVolume?.(clampPercent(vol, 60));
      }
    } catch {
      // Ignore transient YT API error
    }
  }, []);

  // Update genre & artist affinities
  const updateAffinity = useCallback((genre, artist, amount) => {
    if (!genre && !artist) return;
    setAffinities((prev) => {
      const updated = {
        genres: { ...(prev?.genres || {}) },
        artists: { ...(prev?.artists || {}) },
      };

      if (genre) {
        updated.genres[genre] = Math.max(0, (updated.genres[genre] ?? 0) + amount);
      }
      if (artist) {
        updated.artists[artist] = Math.max(0, (updated.artists[artist] ?? 0) + amount);
      }

      setLocalStorage(STORAGE_KEYS.affinities, updated);
      return updated;
    });
  }, []);

  // Log track in Play History list
  const logPlayHistory = useCallback((track) => {
    if (!track || !track.id) return;
    setHistory((prev) => {
      const cleaned = prev.filter((t) => t.id !== track.id);
      const updated = [{ ...track, playedAt: Date.now() }, ...cleaned].slice(0, 25);
      setLocalStorage(STORAGE_KEYS.history, updated);
      return updated;
    });
  }, []);

  // Record active play durations to check if track was completed or skipped
  const logAffinityDuration = useCallback(() => {
    const track = currentTrackRef.current;
    if (!track || skipLoggedRef.current || !playStartTimeRef.current) return;
    const durationPlayed = (Date.now() - playStartTimeRef.current) / 1000;

    if (durationPlayed > 15) {
      updateAffinity(track.genre, track.artist, 4);
      skipLoggedRef.current = true;
    } else if (durationPlayed < 6 && durationPlayed > 0.5) {
      updateAffinity(track.genre, track.artist, -2);
      skipLoggedRef.current = true;
    }
  }, [updateAffinity]);

  // Toggle Liked track (kept strictly in sync across likedIds & likedTracks)
  const toggleLikeTrack = useCallback(
    (trackOrId) => {
      if (!trackOrId) return;
      const trackObj =
        typeof trackOrId === 'string'
          ? likedTracksRef.current.find((t) => t.id === trackOrId) ||
            historyRef.current.find((t) => t.id === trackOrId) ||
            recommendationsRef.current.find((t) => t.id === trackOrId) ||
            (currentTrackRef.current?.id === trackOrId ? currentTrackRef.current : { id: trackOrId, title: 'Saved Track', source: 'youtube' })
          : normalizeQueueTrack(trackOrId);

      if (!trackObj?.id) return;
      const currentlyLiked =
        likedIdsRef.current.includes(trackObj.id) ||
        likedTracksRef.current.some((t) => t.id === trackObj.id);

      let nextIds;
      let nextTracks;
      if (currentlyLiked) {
        nextIds = likedIdsRef.current.filter((id) => id !== trackObj.id);
        nextTracks = likedTracksRef.current.filter((t) => t.id !== trackObj.id);
        updateAffinity(trackObj.genre, trackObj.artist, -10);
      } else {
        nextIds = [trackObj.id, ...likedIdsRef.current.filter((id) => id !== trackObj.id)];
        nextTracks = [
          { ...trackObj, likedAt: Date.now() },
          ...likedTracksRef.current.filter((t) => t.id !== trackObj.id),
        ];
        updateAffinity(trackObj.genre, trackObj.artist, 10);
      }

      likedIdsRef.current = nextIds;
      likedTracksRef.current = nextTracks;
      setLikedIds(nextIds);
      setLikedTracks(nextTracks);
      setLocalStorage(STORAGE_KEYS.likedIds, nextIds);
      setLocalStorage(STORAGE_KEYS.likedTracks, nextTracks);
    },
    [updateAffinity],
  );

  const isLiked = useCallback(
    (id) => Boolean(id && likedIds.includes(id)),
    [likedIds],
  );

  // Queue helpers
  const persistQueue = useCallback((nextQueue) => {
    queueRef.current = nextQueue;
    setQueue(nextQueue);
    setLocalStorage(STORAGE_KEYS.queue, nextQueue);
  }, []);

  const addToQueue = useCallback(
    (track) => {
      const normalized = normalizeQueueTrack(track);
      if (!normalized) return;
      setQueue((prev) => {
        if (prev.some((t) => t.id === normalized.id)) return prev;
        const next = [...prev, normalized];
        queueRef.current = next;
        setLocalStorage(STORAGE_KEYS.queue, next);
        return next;
      });
    },
    [],
  );

  const removeFromQueue = useCallback(
    (indexOrId) => {
      setQueue((prev) => {
        const next =
          typeof indexOrId === 'number'
            ? prev.filter((_, idx) => idx !== indexOrId)
            : prev.filter((item) => item.id !== indexOrId);
        queueRef.current = next;
        setLocalStorage(STORAGE_KEYS.queue, next);
        return next;
      });
    },
    [],
  );

  const clearQueue = useCallback(() => {
    persistQueue([]);
  }, [persistQueue]);

  // Toggle helpers
  const toggleShuffle = useCallback(() => {
    const nextVal = !isShuffleRef.current;
    isShuffleRef.current = nextVal;
    setIsShuffle(nextVal);
    setLocalStorage(STORAGE_KEYS.shuffle, nextVal);
    broadcastMessage('SHUFFLE', { isShuffle: nextVal });
  }, [broadcastMessage]);

  const toggleRepeat = useCallback(() => {
    const nextVal = !isRepeatRef.current;
    isRepeatRef.current = nextVal;
    setIsRepeat(nextVal);
    setLocalStorage(STORAGE_KEYS.repeat, nextVal);
    broadcastMessage('REPEAT', { isRepeat: nextVal });
  }, [broadcastMessage]);

  const toggleAutoplay = useCallback(() => {
    const nextVal = !autoplayRef.current;
    autoplayRef.current = nextVal;
    setAutoplay(nextVal);
    setLocalStorage(STORAGE_KEYS.autoplay, nextVal);
  }, []);

  const toggleSmartMix = useCallback(() => {
    const nextVal = !smartMixEnabledRef.current;
    smartMixEnabledRef.current = nextVal;
    setSmartMixEnabled(nextVal);
    setLocalStorage(STORAGE_KEYS.smartMix, nextVal);
  }, []);

  const togglePopout = useCallback(() => {
    setIsPopoutOpen((prev) => !prev);
  }, []);

  // Fetch related tracks from YouTube API / fallback via backend proxy so suggestions stay locked to the playing song
  const fetchRelatedTracks = useCallback(async (videoId, currentGenre = 'Study', seedTitle = '') => {
    if (!videoId) return;
    try {
      const baseUrl = import.meta.env?.VITE_API_BASE_URL || '';
      if (!hasBackendApi(baseUrl)) return;
      const params = new URLSearchParams({
        videoId,
        genre: currentGenre || 'Study',
      });
      if (seedTitle) params.set('seedTitle', seedTitle);
      const url = `${baseUrl}/api/media/related?${params.toString()}`;
      const res = await fetch(url, { credentials: 'include' });
      const contentType = res.headers?.get?.('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) return;
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0 && currentTrackRef.current?.id === videoId) {
        const tagged = data
          .filter((item) => item && item.id && item.id !== videoId)
          .map((item) => ({
            ...item,
            relatedToId: videoId,
            isRelated: true,
            album: item.album || 'Recommended',
          }));
        setRelatedTracks(tagged);
      }
    } catch {
      // Quietly ignore when backend proxy is offline
    }
  }, []);

  const playTrack = useCallback(
    (track, { resetErrorCount = true, preserveError = false } = {}) => {
      if (!track || !track.id) return;
      clearAutoSkipTimer();
      if (resetErrorCount) {
        consecutiveErrorsRef.current = 0;
      }
      if (!preserveError) {
        setEmbedError(null);
      }

      const nextSource = track.source || (track.url ? 'mp3' : 'youtube');
      const normalized = normalizeQueueTrack({ ...track, source: nextSource }) || track;
      const trackSig = `${nextSource}:${normalized.id}`;
      loadedTrackSignatureRef.current = trackSig;

      // Take leadership & sync refs immediately before async state updates
      setIsLeader(true);
      isLeaderRef.current = true;
      activeSourceRef.current = nextSource;
      isPlayingRef.current = true;
      currentTrackRef.current = normalized;
      currentTimeRef.current = 0;
      skipLoggedRef.current = false;
      playStartTimeRef.current = Date.now();

      setActiveSource(nextSource);
      setLocalStorage(STORAGE_KEYS.activeSource, nextSource);
      setLocalStorage(STORAGE_KEYS.currentTrack, normalized);
      setCurrentTrack(normalized);
      setCurrentTime(0);
      setDuration(0);
      setIsPlaying(true);

      // Pause inactive engines
      if (nextSource !== 'youtube' && ytPlayerRef.current && playerReadyRef.current) {
        try { ytPlayerRef.current.pauseVideo?.(); } catch {}
      }
      if (nextSource !== 'mp3' && audioRef.current) {
        audioRef.current.pause();
      }
      if (nextSource !== 'synth') {
        synthRef.current?.stop();
      }

      if (nextSource === 'youtube') {
        pendingYtLoadRef.current = null;
        if (audioRef.current) audioRef.current.src = '';
        void fetchRelatedTracks(normalized.id, normalized.genre, normalized.title);
      }

      ensureWebAudioGraph();
      if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume().catch(() => {});
      }

      if (nextSource === 'synth') {
        synthRef.current.setVolume(isMutedRef.current ? 0 : volumeRef.current / 100);
        synthRef.current.setWarmth(synthWarmthRef.current);
        synthRef.current.setResonance(synthResonanceRef.current);
        synthRef.current.start(normalized.id);
      } else if (nextSource === 'mp3') {
        if (audioRef.current) {
          audioRef.current.src = normalized.url;
          audioRef.current.volume = isMutedRef.current ? 0 : volumeRef.current / 100;
          audioRef.current.play().catch((e) => console.warn('HTML5 audio play blocked:', e));
        }
      } else if (nextSource === 'youtube') {
        const player = ytPlayerRef.current;
        if (player && playerReadyRef.current && typeof player.loadVideoById === 'function') {
          try {
            player.loadVideoById({ videoId: normalized.id, startSeconds: 0 });
            player.playVideo?.();
            applyYtVolume(volumeRef.current, isMutedRef.current);
          } catch (err) {
            console.warn('YouTube loadVideoById failed, queuing load:', err);
            pendingYtLoadRef.current = { videoId: normalized.id, autoplay: true };
          }
        } else {
          // Queue pending load until window.YT.Player fires onReady
          pendingYtLoadRef.current = { videoId: normalized.id, autoplay: true };
        }
      }

      logPlayHistory(normalized);
      broadcastMessage('PLAY', { track: normalized, time: 0 });
    },
    [applyYtVolume, broadcastMessage, clearAutoSkipTimer, ensureWebAudioGraph, fetchRelatedTracks, logPlayHistory],
  );

  const playFromQueue = useCallback(
    (index) => {
      const currentQueue = queueRef.current;
      if (index < 0 || index >= currentQueue.length) return;
      const target = currentQueue[index];
      const remaining = currentQueue.filter((_, idx) => idx !== index);
      persistQueue(remaining);
      playTrack(target);
    },
    [persistQueue, playTrack],
  );

  // Ref mirror for relatedTracks so advanceTrack always steps straight into songs related to the active track
  const relatedTracksRef = useRef(relatedTracks);
  useEffect(() => { relatedTracksRef.current = relatedTracks; }, [relatedTracks]);

  const advanceTrack = useCallback(
    ({ fromAutoEnd = false, fromError = false } = {}) => {
      const activeTrack = currentTrackRef.current;

      // 1. Repeat current track (never repeat an unplayable errored track)
      if (!fromError && isRepeatRef.current && activeTrack && !unplayableIdsRef.current.has(activeTrack.id)) {
        playTrack(activeTrack);
        return;
      }

      // 2. Respect autoplay setting when ending naturally
      if (fromAutoEnd && !fromError && !autoplayRef.current) {
        isPlayingRef.current = false;
        setIsPlaying(false);
        return;
      }

      // 3. Seamless Related Songs -> Smart Recommendations -> Curated Pool (Queue removed per cockpit simplification)
      const currentRelated = (relatedTracksRef.current || []).filter(
        (t) => t?.id && t.id !== activeTrack?.id && t.relatedToId === activeTrack?.id,
      );
      const basePool = [
        ...currentRelated,
        ...(recommendationsRef.current.length > 0
          ? recommendationsRef.current
          : [...CURATED_EMBEDDABLE_TRACKS, ...CURATED_MP3S]),
      ];

      const fallbackPool = [...basePool, ...CURATED_EMBEDDABLE_TRACKS, ...CURATED_MP3S];
      const seen = new Set();
      const dedupedPlayable = fallbackPool.filter((t) => {
        if (!t?.id || seen.has(t.id) || unplayableIdsRef.current.has(t.id)) return false;
        seen.add(t.id);
        return true;
      });

      if (dedupedPlayable.length === 0) {
        isPlayingRef.current = false;
        setIsPlaying(false);
        setEmbedError('No playable tracks available right now. Try searching another track.');
        return;
      }

      const poolWithoutCurrent = dedupedPlayable.filter((t) => t.id !== activeTrack?.id);
      const candidates = poolWithoutCurrent.length > 0 ? poolWithoutCurrent : dedupedPlayable;

      if (isShuffleRef.current && candidates.length > 1) {
        const span = smartMixEnabledRef.current ? Math.min(candidates.length, 6) : candidates.length;
        const nextIdx = Math.floor(Math.random() * span);
        playTrack(candidates[nextIdx] || candidates[0], {
          resetErrorCount: !fromError,
          preserveError: fromError,
        });
        return;
      }

      const currentIdx = dedupedPlayable.findIndex((t) => t.id === activeTrack?.id);
      if (currentIdx !== -1 && dedupedPlayable.length > 1) {
        const nextIdx = (currentIdx + 1) % dedupedPlayable.length;
        playTrack(dedupedPlayable[nextIdx], {
          resetErrorCount: !fromError,
          preserveError: fromError,
        });
      } else {
        playTrack(candidates[0], {
          resetErrorCount: !fromError,
          preserveError: fromError,
        });
      }
    },
    [persistQueue, playTrack],
  );

  const playNext = useCallback(() => {
    advanceTrack({ fromAutoEnd: false });
  }, [advanceTrack]);

  const playPrevious = useCallback(() => {
    const activeTrack = currentTrackRef.current;
    const pool =
      recommendationsRef.current.length > 0
        ? recommendationsRef.current
        : [...CURATED_EMBEDDABLE_TRACKS, ...CURATED_MP3S];
    const playable = pool.filter((t) => t?.id && !unplayableIdsRef.current.has(t.id));
    if (!playable.length) return;

    if (isShuffleRef.current && playable.length > 1) {
      const nextIdx = Math.floor(Math.random() * playable.length);
      playTrack(playable[nextIdx]);
      return;
    }

    const currentIdx = playable.findIndex((t) => t.id === activeTrack?.id);
    if (currentIdx !== -1) {
      const prevIdx = (currentIdx - 1 + playable.length) % playable.length;
      playTrack(playable[prevIdx]);
    } else if (historyRef.current.length > 1 && !unplayableIdsRef.current.has(historyRef.current[1]?.id)) {
      playTrack(historyRef.current[1]);
    } else {
      playTrack(playable[0]);
    }
  }, [playTrack]);

  const playAudio = useCallback(() => {
    clearAutoSkipTimer();
    consecutiveErrorsRef.current = 0;
    const track = currentTrackRef.current;
    const sourceType = track?.source || activeSourceRef.current;
    ensureWebAudioGraph();
    if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume().catch(() => {});
    }

    if (sourceType === 'synth') {
      synthRef.current.setVolume(isMutedRef.current ? 0 : volumeRef.current / 100);
      synthRef.current.setWarmth(synthWarmthRef.current);
      synthRef.current.setResonance(synthResonanceRef.current);
      synthRef.current.start(track?.id || 'synth-interstellar-432');
    } else if (sourceType === 'mp3') {
      if (audioRef.current) {
        if (!audioRef.current.src && track?.url) {
          audioRef.current.src = track.url;
        }
        audioRef.current.play().catch((e) => {
          console.warn('Browser blocked HTML5 audio autoplay:', e);
        });
      }
    } else if (sourceType === 'youtube') {
      const p = ytPlayerRef.current;
      if (p && playerReadyRef.current && typeof p.playVideo === 'function') {
        try {
          applyYtVolume(volumeRef.current, isMutedRef.current);
          p.playVideo();
        } catch (err) {
          console.warn('YouTube playVideo failed:', err);
        }
      } else if (track?.id) {
        pendingYtLoadRef.current = { videoId: track.id, autoplay: true };
      }
    }
    isPlayingRef.current = true;
    setIsPlaying(true);
    playStartTimeRef.current = Date.now();
    logPlayHistory(track);
  }, [applyYtVolume, clearAutoSkipTimer, ensureWebAudioGraph, logPlayHistory]);

  const pauseAudio = useCallback(() => {
    clearAutoSkipTimer();
    const sourceType = currentTrackRef.current?.source || activeSourceRef.current;
    if (sourceType === 'synth') {
      synthRef.current?.stop();
    } else if (sourceType === 'mp3') {
      if (audioRef.current) audioRef.current.pause();
    } else if (sourceType === 'youtube') {
      if (ytPlayerRef.current && playerReadyRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
        try { ytPlayerRef.current.pauseVideo(); } catch {}
      }
      if (pendingYtLoadRef.current) {
        pendingYtLoadRef.current = { ...pendingYtLoadRef.current, autoplay: false };
      }
    }
    isPlayingRef.current = false;
    setIsPlaying(false);
    logAffinityDuration();
  }, [clearAutoSkipTimer, logAffinityDuration]);

  const stopPlayback = useCallback(() => {
    clearAutoSkipTimer();
    const sourceType = currentTrackRef.current?.source || activeSourceRef.current;
    if (sourceType === 'synth') {
      synthRef.current?.stop();
    } else if (sourceType === 'mp3' && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    } else if (sourceType === 'youtube' && ytPlayerRef.current && playerReadyRef.current) {
      try { ytPlayerRef.current.stopVideo?.(); } catch {}
    }
    pendingYtLoadRef.current = null;
    isPlayingRef.current = false;
    currentTimeRef.current = 0;
    setIsPlaying(false);
    setCurrentTime(0);
    logAffinityDuration();
  }, [clearAutoSkipTimer, logAffinityDuration]);

  const togglePlay = useCallback(() => {
    if (!isLeaderRef.current) {
      setIsLeader(true);
      isLeaderRef.current = true;
      broadcastMessage('TAKE_OVER_PLAYBACK', { trackId: currentTrackRef.current?.id });
    }

    if (isPlayingRef.current) {
      pauseAudio();
      broadcastMessage('PAUSE', {});
    } else {
      playAudio();
      broadcastMessage('PLAY', { track: currentTrackRef.current, time: currentTimeRef.current });
    }
  }, [broadcastMessage, pauseAudio, playAudio]);

  const changeSynthWarmth = useCallback((nextVal) => {
    const clamped = clampPercent(nextVal, 64);
    synthWarmthRef.current = clamped;
    setSynthWarmth(clamped);
    setLocalStorage(STORAGE_KEYS.synthWarmth, clamped);
    synthRef.current?.setWarmth(clamped);
  }, []);

  const changeSynthResonance = useCallback((nextVal) => {
    const clamped = clampPercent(nextVal, 48);
    synthResonanceRef.current = clamped;
    setSynthResonance(clamped);
    setLocalStorage(STORAGE_KEYS.synthResonance, clamped);
    synthRef.current?.setResonance(clamped);
  }, []);

  const seekTo = useCallback(
    (seconds) => {
      const safe = Math.max(0, Number(seconds) || 0);
      const sourceType = currentTrackRef.current?.source || activeSourceRef.current;
      currentTimeRef.current = safe;
      setCurrentTime(safe);
      if (sourceType === 'mp3') {
        if (audioRef.current) audioRef.current.currentTime = safe;
      } else if (sourceType === 'youtube') {
        if (ytPlayerRef.current && playerReadyRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
          try { ytPlayerRef.current.seekTo(safe, true); } catch {}
        }
      }
      reportPlayerState({ currentTime: safe });
      broadcastMessage('SEEK', { time: safe });
    },
    [broadcastMessage],
  );

  const changeVolume = useCallback(
    (newVolume) => {
      const clamped = clampPercent(newVolume, volumeRef.current);
      volumeRef.current = clamped;
      setVolume(clamped);
      setLocalStorage(STORAGE_KEYS.volume, clamped);

      const effectiveVol = isMutedRef.current ? 0 : clamped;
      synthRef.current?.setVolume(effectiveVol / 100);
      if (audioRef.current) {
        audioRef.current.volume = effectiveVol / 100;
      }
      applyYtVolume(clamped, isMutedRef.current);
      reportPlayerState({ volume: clamped, muted: isMutedRef.current });
      broadcastMessage('VOLUME', { volume: clamped, isMuted: isMutedRef.current });
    },
    [applyYtVolume, broadcastMessage],
  );

  const setMutedState = useCallback(
    (nextMuted) => {
      const mutedBool = Boolean(nextMuted);
      isMutedRef.current = mutedBool;
      setIsMuted(mutedBool);

      synthRef.current?.setVolume(mutedBool ? 0 : volumeRef.current / 100);
      if (audioRef.current) {
        audioRef.current.volume = mutedBool ? 0 : volumeRef.current / 100;
      }
      applyYtVolume(volumeRef.current, mutedBool);
      reportPlayerState({ muted: mutedBool, volume: volumeRef.current });
      broadcastMessage('VOLUME', { volume: volumeRef.current, isMuted: mutedBool });
    },
    [applyYtVolume, broadcastMessage],
  );

  const toggleMute = useCallback(() => {
    setMutedState(!isMutedRef.current);
  }, [setMutedState]);

  // Keep action refs current
  useEffect(() => {
    playTrackRef.current = playTrack;
    advanceTrackRef.current = advanceTrack;
    playPreviousRef.current = playPrevious;
    togglePlayRef.current = togglePlay;
    playAudioRef.current = playAudio;
    pauseAudioRef.current = pauseAudio;
    stopPlaybackRef.current = stopPlayback;
    seekToRef.current = seekTo;
    changeVolumeRef.current = changeVolume;
    setMutedStateRef.current = setMutedState;
    toggleMuteRef.current = toggleMute;
  }, [
    advanceTrack,
    changeVolume,
    pauseAudio,
    playAudio,
    playPrevious,
    playTrack,
    seekTo,
    setMutedState,
    stopPlayback,
    toggleMute,
    togglePlay,
  ]);

  // Initialize standard HTML5 audio element + Web Audio API analyser ONCE
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.playsInline = true;
    audio.crossOrigin = 'anonymous';
    audioRef.current = audio;

    const onPlay = () => {
      if (activeSourceRef.current === 'mp3') {
        isPlayingRef.current = true;
        setIsPlaying(true);
      }
    };
    const onPause = () => {
      if (activeSourceRef.current === 'mp3') {
        isPlayingRef.current = false;
        setIsPlaying(false);
      }
    };
    const onTimeUpdate = () => {
      if (activeSourceRef.current === 'mp3') {
        currentTimeRef.current = audio.currentTime || 0;
        setCurrentTime(audio.currentTime || 0);
      }
    };
    const onDurationChange = () => {
      if (activeSourceRef.current === 'mp3') {
        const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
        durationRef.current = dur;
        setDuration(dur);
      }
    };
    const onEnded = () => {
      if (activeSourceRef.current === 'mp3') {
        isPlayingRef.current = false;
        setIsPlaying(false);
        advanceTrackRef.current({ fromAutoEnd: true });
      }
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('ended', onEnded);

    ensureWebAudioGraph();
    synthRef.current.setWarmth(synthWarmthRef.current);
    synthRef.current.setResonance(synthResonanceRef.current);
    synthRef.current.setVolume(isMutedRef.current ? 0 : volumeRef.current / 100);

    return () => {
      clearAutoSkipTimer();
      audio.pause();
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('ended', onEnded);
      synthRef.current?.dispose();
    };
  }, [clearAutoSkipTimer, ensureWebAudioGraph]);

  // Load initial/externally changed track source (Synth / MP3 / YouTube) without interrupting playTrack()
  useEffect(() => {
    if (!currentTrack || !currentTrack.id) return;
    const source = currentTrack.source || (currentTrack.url ? 'mp3' : 'youtube');
    const sig = `${source}:${currentTrack.id}`;
    if (loadedTrackSignatureRef.current === sig) return;
    loadedTrackSignatureRef.current = sig;

    if (source !== 'mp3' && audioRef.current) audioRef.current.pause();
    if (source !== 'synth') synthRef.current?.stop();
    if (source !== 'youtube' && ytPlayerRef.current && playerReadyRef.current) {
      try { ytPlayerRef.current.pauseVideo?.(); } catch {}
    }

    if (source === 'synth') {
      setActiveSource('synth');
      activeSourceRef.current = 'synth';
      setLocalStorage(STORAGE_KEYS.activeSource, 'synth');
      if (audioRef.current) audioRef.current.src = '';
      ensureWebAudioGraph();
      synthRef.current.setVolume(isMutedRef.current ? 0 : volumeRef.current / 100);
      if (isLeaderRef.current && isPlayingRef.current) {
        synthRef.current.start(currentTrack.id);
      }
    } else if (source === 'mp3') {
      setActiveSource('mp3');
      activeSourceRef.current = 'mp3';
      setLocalStorage(STORAGE_KEYS.activeSource, 'mp3');
      if (audioRef.current && currentTrack.url) {
        audioRef.current.src = currentTrack.url;
        audioRef.current.volume = isMutedRef.current ? 0 : volumeRef.current / 100;
        audioRef.current.load();
      }
    } else if (source === 'youtube') {
      setActiveSource('youtube');
      activeSourceRef.current = 'youtube';
      setLocalStorage(STORAGE_KEYS.activeSource, 'youtube');
      if (audioRef.current) audioRef.current.src = '';
      void fetchRelatedTracks(currentTrack.id, currentTrack.genre, currentTrack.title);

      if (!isPlayingRef.current) {
        if (ytPlayerRef.current && playerReadyRef.current && typeof ytPlayerRef.current.cueVideoById === 'function') {
          try {
            ytPlayerRef.current.cueVideoById({ videoId: currentTrack.id, startSeconds: 0 });
            applyYtVolume(volumeRef.current, isMutedRef.current);
          } catch (e) {
            console.warn('YouTube Player cue failed:', e);
          }
        } else {
          pendingYtLoadRef.current = { videoId: currentTrack.id, autoplay: false };
        }
      }
    }

    setLocalStorage(STORAGE_KEYS.currentTrack, currentTrack);
    setCurrentTime(0);
    setDuration(0);
    skipLoggedRef.current = false;
    playStartTimeRef.current = Date.now();
  }, [applyYtVolume, currentTrack, ensureWebAudioGraph, fetchRelatedTracks]);

  // Crisp 300ms currentTime and duration polling while YouTube is playing
  useEffect(() => {
    if (activeSource !== 'youtube' || !isPlaying) return undefined;
    const timer = setInterval(() => {
      const p = ytPlayerRef.current;
      if (!p || !playerReadyRef.current || typeof p.getCurrentTime !== 'function') return;
      try {
        const nextTime = Number(p.getCurrentTime());
        const nextDuration = Number(p.getDuration?.());
        if (Number.isFinite(nextTime) && nextTime >= 0) {
          currentTimeRef.current = nextTime;
          setCurrentTime(nextTime);
        }
        if (Number.isFinite(nextDuration) && nextDuration >= 0) {
          durationRef.current = nextDuration;
          setDuration(nextDuration);
        }
      } catch {
        // Ignore transient YouTube iframe polling error
      }
    }, 300);
    return () => clearInterval(timer);
  }, [activeSource, isPlaying, currentTrack?.id]);

  // Report live state snapshots to youtubePlayerBus for chat/Ollama awareness
  useEffect(() => {
    reportPlayerState({
      videoId: currentTrack?.source === 'youtube' ? currentTrack.id : null,
      title: currentTrack?.title || '',
      channel: currentTrack?.channelTitle || currentTrack?.artist || '',
      thumb: currentTrack?.thumbnail || currentTrack?.coverUrl || '',
      mode: 'audio',
      isPlaying,
      muted: isMuted,
      volume,
      currentTime: currentTimeRef.current,
      duration: durationRef.current,
      queueLength: queue.length,
      lastError: embedError,
    });
  }, [currentTrack, embedError, isMuted, isPlaying, queue.length, volume]);

  // Subscribe to programmatic player commands from chat/Ollama tool calls
  useEffect(() => {
    return subscribePlayerCommands((cmd) => {
      switch (cmd.type) {
        case 'load': {
          const parsed = parseYouTubeUrl(cmd.videoId || cmd.url || '');
          const videoId = parsed.id || `${cmd.videoId || ''}`.trim();
          if (!videoId) break;
          const normalized = normalizeQueueTrack({
            id: videoId,
            title: cmd.title || 'YouTube Track',
            artist: cmd.channel || cmd.artist || 'YouTube',
            channelTitle: cmd.channel || cmd.artist || 'YouTube',
            thumbnail: cmd.thumb || cmd.thumbnail || `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
            coverUrl: cmd.thumb || cmd.coverUrl || `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
            source: 'youtube',
            genre: cmd.genre || 'Focus',
            album: 'AI Player Command',
          });
          if (!normalized) break;

          if (Array.isArray(cmd.queue) && cmd.queue.length > 0) {
            const rest = cmd.queue
              .map((item) =>
                normalizeQueueTrack({
                  ...item,
                  id: item.id || item.videoId,
                  source: 'youtube',
                }),
              )
              .filter((item) => item && item.id !== videoId);
            if (rest.length > 0) {
              persistQueue(rest);
            }
          }

          if (cmd.autoplay === false) {
            setCurrentTrack(normalized);
            setActiveSource('youtube');
            activeSourceRef.current = 'youtube';
            currentTrackRef.current = normalized;
            loadedTrackSignatureRef.current = `youtube:${normalized.id}`;
            isPlayingRef.current = false;
            setIsPlaying(false);
            setLocalStorage(STORAGE_KEYS.currentTrack, normalized);
            setLocalStorage(STORAGE_KEYS.activeSource, 'youtube');
            if (ytPlayerRef.current && playerReadyRef.current && typeof ytPlayerRef.current.cueVideoById === 'function') {
              try {
                ytPlayerRef.current.cueVideoById({ videoId: normalized.id, startSeconds: 0 });
              } catch {}
            } else {
              pendingYtLoadRef.current = { videoId: normalized.id, autoplay: false };
            }
          } else {
            playTrackRef.current(normalized);
          }
          break;
        }
        case 'play':
          playAudioRef.current();
          break;
        case 'pause':
          pauseAudioRef.current();
          break;
        case 'toggle':
          togglePlayRef.current();
          break;
        case 'next':
          advanceTrackRef.current({ fromAutoEnd: false });
          break;
        case 'previous':
          playPreviousRef.current();
          break;
        case 'stop':
          stopPlaybackRef.current();
          break;
        case 'mute':
          setMutedStateRef.current(true);
          break;
        case 'unmute':
          setMutedStateRef.current(false);
          break;
        case 'set_volume':
          if (cmd.volume > 0 && isMutedRef.current) {
            setMutedStateRef.current(false);
          }
          changeVolumeRef.current(cmd.volume);
          break;
        case 'seek':
          seekToRef.current(cmd.seekSeconds);
          break;
        default:
          break;
      }
    });
  }, [persistQueue]);

  /* ==========================================================================
     Media Session API Integration (Mobile Background Audio Lock)
     ========================================================================== */
  useEffect(() => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator) || !currentTrack) return;

    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist || 'Doer OS Ambient',
        album: currentTrack.album || 'Doer OS Cinematic Beats',
        artwork: [
          {
            src:
              currentTrack.coverUrl ||
              'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=256',
            sizes: '256x256',
            type: 'image/jpeg',
          },
        ],
      });

      navigator.mediaSession.setActionHandler('play', () => {
        playAudioRef.current();
        broadcastMessage('PLAY', { track: currentTrackRef.current, time: currentTimeRef.current });
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        pauseAudioRef.current();
        broadcastMessage('PAUSE', {});
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => playPreviousRef.current());
      navigator.mediaSession.setActionHandler('nexttrack', () => advanceTrackRef.current({ fromAutoEnd: false }));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined) {
          seekToRef.current(details.seekTime);
        }
      });
    } catch (e) {
      console.warn('Media Session API failed to register:', e);
    }
  }, [broadcastMessage, currentTrack]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {}
  }, [isPlaying]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      if (duration > 0) {
        navigator.mediaSession.setPositionState({
          duration,
          playbackRate: 1,
          position: Math.min(currentTime, duration),
        });
      }
    } catch {}
  }, [currentTime, duration]);

  // Resume AudioContext + playback when user returns from background (mobile)
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const ctx = audioContextRef.current;
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        if (isPlayingRef.current && activeSourceRef.current === 'mp3' && audioRef.current?.paused) {
          audioRef.current.play().catch(() => {});
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  /* ==========================================================================
     BroadcastChannel Integration (Cross-Tab Synchronization, mounted once)
     ========================================================================== */
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return undefined;

    if (!window.name) {
      window.name = `doer-tab-${Math.random().toString(36).substring(2, 7)}`;
    }

    const channel = new BroadcastChannel('doer-ambient-audio');
    broadcastChannelRef.current = channel;

    const handleChannelMessage = (event) => {
      const { action, payload } = event.data || {};
      if (!action) return;

      switch (action) {
        case 'REQUEST_SYNC':
          if (isLeaderRef.current && isPlayingRef.current) {
            broadcastMessage('SYNC_STATE', {
              currentTrack: currentTrackRef.current,
              isPlaying: isPlayingRef.current,
              currentTime: currentTimeRef.current,
              volume: volumeRef.current,
              isMuted: isMutedRef.current,
              activeSource: activeSourceRef.current,
            });
          }
          break;

        case 'SYNC_STATE':
          if (!payload) break;
          setSyncMessage('Active playback on another tab');
          setIsLeader(false);
          isLeaderRef.current = false;
          setCurrentTrack(payload.currentTrack);
          setIsPlaying(payload.isPlaying);
          setCurrentTime(payload.currentTime);
          setActiveSource(payload.activeSource);
          setVolume(payload.volume);
          setIsMuted(payload.isMuted);
          break;

        case 'PLAY':
          if (!payload) break;
          setSyncMessage('Synced with another tab');
          setIsLeader(false);
          isLeaderRef.current = false;
          setIsPlaying(true);
          isPlayingRef.current = true;
          if (payload.track) setCurrentTrack(payload.track);
          if (typeof payload.time === 'number') setCurrentTime(payload.time);
          break;

        case 'PAUSE':
          setIsPlaying(false);
          isPlayingRef.current = false;
          break;

        case 'SEEK':
          if (!isLeaderRef.current && typeof payload?.time === 'number') {
            setCurrentTime(payload.time);
            currentTimeRef.current = payload.time;
            if (activeSourceRef.current === 'mp3' && audioRef.current) {
              audioRef.current.currentTime = payload.time;
            }
          }
          break;

        case 'VOLUME':
          if (!isLeaderRef.current && payload) {
            setVolume(payload.volume);
            volumeRef.current = payload.volume;
            setIsMuted(payload.isMuted);
            isMutedRef.current = payload.isMuted;
          }
          break;

        case 'SHUFFLE':
          if (!isLeaderRef.current && typeof payload?.isShuffle === 'boolean') {
            setIsShuffle(payload.isShuffle);
            isShuffleRef.current = payload.isShuffle;
          }
          break;

        case 'REPEAT':
          if (!isLeaderRef.current && typeof payload?.isRepeat === 'boolean') {
            setIsRepeat(payload.isRepeat);
            isRepeatRef.current = payload.isRepeat;
          }
          break;

        case 'TAKE_OVER_PLAYBACK':
          setSyncMessage('Synced with another tab');
          setIsLeader(false);
          isLeaderRef.current = false;
          setIsPlaying(false);
          isPlayingRef.current = false;
          synthRef.current?.stop();
          if (audioRef.current) audioRef.current.pause();
          if (ytPlayerRef.current && playerReadyRef.current) {
            try { ytPlayerRef.current.pauseVideo?.(); } catch {}
          }
          break;

        default:
          break;
      }
    };

    channel.addEventListener('message', handleChannelMessage);
    broadcastMessage('REQUEST_SYNC', {});

    return () => {
      channel.removeEventListener('message', handleChannelMessage);
      channel.close();
      broadcastChannelRef.current = null;
    };
  }, [broadcastMessage]);

  const updateResearchContext = useCallback((next = {}) => {
    const nextTopics = Array.isArray(next.topics)
      ? next.topics.map((t) => `${t ?? ''}`.trim()).filter(Boolean).slice(0, 5)
      : [];
    const nextLanguage = next.language || 'auto';
    setResearchContext((prev) => {
      const sameLang = prev.language === nextLanguage;
      const sameTopics =
        prev.topics.length === nextTopics.length &&
        prev.topics.every((val, idx) => val === nextTopics[idx]);
      if (sameLang && sameTopics) {
        return prev;
      }
      return { topics: nextTopics, language: nextLanguage };
    });
  }, []);

  const buildAdaptivePlaylist = useCallback(
    async ({ mood, researchTopics } = {}) => {
      const targetMood = mood || playlistMood || 'deep-research';
      setPlaylistMood(targetMood);
      setIsBuildingPlaylist(true);

      const topics =
        Array.isArray(researchTopics) && researchTopics.length
          ? researchTopics
          : researchContext.topics;

      const sortedGenres = Object.entries(affinities.genres || {})
        .sort((a, b) => b[1] - a[1])
        .map(([g]) => g);
      const sortedArtists = Object.entries(affinities.artists || {})
        .sort((a, b) => b[1] - a[1])
        .map(([a]) => a);

      const likedPool = [...smartPlaylist, ...history, ...relatedTracks, ...likedTracks].filter((t) =>
        likedIds.includes(t.id),
      );
      const likedTitles = likedPool.map((t) => t.title).filter(Boolean).slice(0, 3);

      try {
        const apiPayload = await fetchSmartPlaylist({
          mood: targetMood,
          preferredGenres: sortedGenres.slice(0, 3),
          recentArtists: sortedArtists.slice(0, 3),
          likedTitles,
          researchTopics: topics.slice(0, 3),
        });

        let finalTracks = [];
        let reason = `Curated for ${targetMood.replace('-', ' ')} mode`;
        let source = 'curated';

        if (apiPayload && Array.isArray(apiPayload.tracks) && apiPayload.tracks.length > 0) {
          finalTracks = apiPayload.tracks;
          reason = apiPayload.reason || reason;
          source = apiPayload.source || 'youtube-api';
        } else {
          const poolMap = {};
          [...CURATED_EMBEDDABLE_TRACKS, ...history, ...relatedTracks].forEach((t) => {
            if (t?.id && t.source === 'youtube') {
              poolMap[t.id] = t;
            }
          });
          finalTracks = Object.values(poolMap);
          reason = topics[0]
            ? `Local learned mix · Research: ${topics[0]}`
            : sortedGenres[0]
              ? `Local learned mix · Genre: ${sortedGenres[0]}`
              : 'Local adaptive cosmic YouTube mix';
          source = 'curated';
        }

        setSmartPlaylist(finalTracks);
        setPlaylistReason(reason);
        setPlaylistSource(source);
        setLocalStorage(STORAGE_KEYS.smartPlaylist, finalTracks);
        return finalTracks;
      } finally {
        setIsBuildingPlaylist(false);
      }
    },
    [affinities, history, likedIds, likedTracks, playlistMood, relatedTracks, researchContext.topics, smartPlaylist],
  );

  const searchAndPlayYouTube = useCallback(async (query) => {
    const clean = `${query ?? ''}`.trim();
    if (!clean) return null;

    try {
      // Allow passing direct YouTube URL or 11-char ID
      const parsed = parseYouTubeUrl(clean);
      if (parsed.valid && parsed.id) {
        const directTrack = normalizeQueueTrack({
          id: parsed.id,
          title: 'YouTube Track',
          artist: 'YouTube',
          channelTitle: 'YouTube',
          source: 'youtube',
          genre: 'Focus',
          album: 'Direct YouTube Link',
        });
        playTrackRef.current(directTrack);
        return directTrack;
      }

      const payload = await searchEmbeddableTracks(clean, { mode: 'music', limit: 10 });
      const items = Array.isArray(payload?.items) ? payload.items : [];
      const first =
        items.find((item) => item?.id && !unplayableIdsRef.current.has(item.id)) ||
        items[0];
      if (!first?.id) return null;

      const track = {
        ...first,
        album: payload?.provider === 'curated-fallback' ? 'Smart Cosmic Mix' : 'Voice YouTube Search',
      };

      const siblings = items.filter((item) => item?.id && item.id !== track.id);
      if (siblings.length > 0) {
        setRelatedTracks(siblings);
      }

      playTrackRef.current(track);
      return track;
    } catch (err) {
      console.warn('[BackgroundAudio] Embeddable YouTube search failed:', err?.message || err);
      return null;
    }
  }, []);

  // Re-generate recommendations list whenever affinities, history, smartPlaylist, research, related tracks, or smartMixEnabled change
  useEffect(() => {
    const allTracksMap = {};
    [...smartPlaylist, ...CURATED_EMBEDDABLE_TRACKS, ...CURATED_MP3S, ...history, ...relatedTracks].forEach((t) => {
      if (t && t.id) {
        allTracksMap[t.id] = t;
      }
    });
    const allTracks = Object.values(allTracksMap);

    if (!smartMixEnabled) {
      setRecommendations(allTracks);
      return;
    }

    const topicTokens = (researchContext.topics || [])
      .join(' ')
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3);

    const scored = allTracks.map((track) => {
      let score = 0;

      // Strongly surface songs directly related to the currently playing track
      if (track.relatedToId && track.relatedToId === currentTrack?.id) score += 28;
      if (currentTrack?.genre && track.genre && track.genre === currentTrack.genre) score += 12;
      if (currentTrack?.artist && track.artist && track.artist === currentTrack.artist) score += 14;
      if (likedIds.includes(track.id)) score += 15;
      if (track.genre && affinities.genres?.[track.genre]) {
        score += affinities.genres[track.genre] * 3;
      }
      if (track.artist && affinities.artists?.[track.artist]) {
        score += affinities.artists[track.artist] * 4;
      }
      if (track.album === 'Smart Cosmic Mix') score += 6;
      if (track.album === 'Recommended') score += 5;
      if (topicTokens.length && track.title) {
        const lowerTitle = track.title.toLowerCase();
        if (topicTokens.some((tok) => lowerTitle.includes(tok))) {
          score += 8;
        }
      }

      return { ...track, recScore: score };
    });

    const sorted = scored
      .sort((a, b) => b.recScore - a.recScore)
      .map(({ recScore, ...track }) => track);

    setRecommendations(sorted);
  }, [affinities, currentTrack?.artist, currentTrack?.genre, currentTrack?.id, likedIds, history, relatedTracks, smartPlaylist, researchContext.topics, smartMixEnabled]);

  // Auto-log full play duration when track changes/unmounts
  useEffect(() => {
    return () => {
      logAffinityDuration();
    };
  }, [currentTrack?.id, logAffinityDuration]);

  /* ==========================================================================
     YouTube IFrame Player API Integration (Persistent Hidden Global Player)
     ========================================================================== */
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;
    let isDisposed = false;

    // Build hidden off-screen YouTube IFrame container so playback persists across all routes
    let container = document.getElementById('doer-hidden-yt-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'doer-hidden-yt-container';
      container.setAttribute('aria-hidden', 'true');
      container.style.position = 'fixed';
      container.style.width = '200px';
      container.style.height = '200px';
      container.style.left = '-9999px';
      container.style.top = '-9999px';
      container.style.pointerEvents = 'none';
      container.style.opacity = '0';
      container.style.overflow = 'hidden';
      document.body.appendChild(container);
    }

    const node = document.createElement('div');
    node.id = 'doer-global-yt-node';
    container.appendChild(node);
    ytContainerRef.current = node;

    const initializeYTPlayer = () => {
      if (isDisposed || ytPlayerRef.current || !window.YT?.Player) return;

      const initialVideoId =
        pendingYtLoadRef.current?.videoId ||
        (currentTrackRef.current?.source === 'youtube' ? currentTrackRef.current.id : undefined);

      try {
        ytPlayerRef.current = new window.YT.Player(node, {
          height: '100%',
          width: '100%',
          videoId: initialVideoId || undefined,
          playerVars: {
            autoplay: 0,
            controls: 0,
            enablejsapi: 1,
            origin: window.location.origin,
            playsinline: 1,
            modestbranding: 1,
            rel: 0,
          },
          events: {
            onReady: (ev) => {
              if (isDisposed) return;
              ytPlayerRef.current = ev.target;
              playerReadyRef.current = true;
              setPlayerReady(true);
              applyYtVolume(volumeRef.current, isMutedRef.current);

              const pending = pendingYtLoadRef.current;
              pendingYtLoadRef.current = null;

              if (pending?.videoId) {
                try {
                  if (pending.autoplay === false) {
                    ev.target.cueVideoById({ videoId: pending.videoId, startSeconds: 0 });
                  } else {
                    ev.target.loadVideoById({ videoId: pending.videoId, startSeconds: 0 });
                    ev.target.playVideo?.();
                    isPlayingRef.current = true;
                    setIsPlaying(true);
                  }
                } catch (err) {
                  console.warn('Failed to flush pending YouTube load:', err);
                }
                return;
              }

              if (currentTrackRef.current?.source === 'youtube' && currentTrackRef.current.id) {
                try {
                  if (isPlayingRef.current) {
                    ev.target.loadVideoById({ videoId: currentTrackRef.current.id, startSeconds: 0 });
                    ev.target.playVideo?.();
                  } else {
                    ev.target.cueVideoById({ videoId: currentTrackRef.current.id, startSeconds: 0 });
                  }
                } catch (err) {
                  console.warn('Initial YouTube cue/load failed:', err);
                }
              }
            },
            onStateChange: (ev) => {
              if (isDisposed) return;
              const State = window.YT?.PlayerState;
              if (!State) return;
              if (ev.data === State.PLAYING) {
                if (activeSourceRef.current !== 'youtube') {
                  try { ev.target.pauseVideo?.(); } catch {}
                  return;
                }
                consecutiveErrorsRef.current = 0;
                clearAutoSkipTimer();
                setEmbedError(null);
                isPlayingRef.current = true;
                setIsPlaying(true);
                if (audioRef.current) audioRef.current.pause();
                synthRef.current?.stop();
              } else if (ev.data === State.PAUSED) {
                if (activeSourceRef.current === 'youtube') {
                  isPlayingRef.current = false;
                  setIsPlaying(false);
                }
              } else if (ev.data === State.CUED) {
                if (isPlayingRef.current && activeSourceRef.current === 'youtube') {
                  try { ev.target.playVideo?.(); } catch {}
                } else if (activeSourceRef.current === 'youtube') {
                  isPlayingRef.current = false;
                  setIsPlaying(false);
                }
              } else if (ev.data === State.ENDED) {
                isPlayingRef.current = false;
                setIsPlaying(false);
                advanceTrackRef.current({ fromAutoEnd: true });
              }
            },
            onError: (ev) => {
              if (isDisposed) return;
              const code = Number(ev?.data);
              const reason =
                EMBED_ERROR_LABELS[code] ||
                (Number.isFinite(code) ? `YouTube playback error (${code}).` : 'YouTube playback error.');

              const failedId = currentTrackRef.current?.source === 'youtube' ? currentTrackRef.current.id : null;
              if (failedId) {
                unplayableIdsRef.current.add(failedId);
              }

              isPlayingRef.current = false;
              setIsPlaying(false);
              clearAutoSkipTimer();

              if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_SKIP_ERRORS) {
                setEmbedError(`${reason} Auto-skip paused after repeated errors.`);
                reportPlayerState({ lastError: reason, isPlaying: false });
                return;
              }

              consecutiveErrorsRef.current += 1;
              setEmbedError(`${reason} Skipping to the next playable track...`);
              reportPlayerState({ lastError: reason, isPlaying: false });

              autoSkipTimerRef.current = setTimeout(() => {
                autoSkipTimerRef.current = null;
                if (!isDisposed) {
                  advanceTrackRef.current({ fromAutoEnd: true, fromError: true });
                }
              }, 700);
            },
          },
        });
      } catch (e) {
        console.warn('Failed to construct global YT player:', e);
        setEmbedError('Unable to initialize YouTube player.');
      }
    };

    const loadYT = () => {
      if (window.YT && typeof window.YT.Player === 'function') {
        initializeYTPlayer();
        return;
      }

      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prevReady === 'function') {
          try { prevReady(); } catch {}
        }
        initializeYTPlayer();
      };

      const existingScript =
        document.getElementById(YT_SCRIPT_ID) ||
        document.querySelector('script[src*="youtube.com/iframe_api"]');
      if (!existingScript) {
        const s = document.createElement('script');
        s.id = YT_SCRIPT_ID;
        s.src = 'https://www.youtube.com/iframe_api';
        s.async = true;
        s.onerror = () => {
          if (!isDisposed) {
            setEmbedError('Could not load YouTube IFrame API (offline or blocked).');
          }
        };
        document.head.appendChild(s);
      }
    };

    loadYT();

    return () => {
      isDisposed = true;
      clearAutoSkipTimer();
      playerReadyRef.current = false;
      setPlayerReady(false);
      if (ytPlayerRef.current && typeof ytPlayerRef.current.destroy === 'function') {
        try {
          ytPlayerRef.current.destroy();
        } catch {}
      }
      ytPlayerRef.current = null;
      if (container && container.contains(node)) {
        container.removeChild(node);
      }
      ytContainerRef.current = null;
    };
  }, [applyYtVolume, clearAutoSkipTimer]);

  useEffect(() => {
    setLocalStorage(EQ_STORAGE_KEY, eqState);
    eqEngineRef.current?.applyState(eqState);
  }, [eqState]);

  const setEqBand = useCallback((bandIdx, gainDb) => {
    setEqState((prev) => {
      const nextGains = [...(prev.gains || DEFAULT_EQ_STATE.gains)];
      if (bandIdx >= 0 && bandIdx < nextGains.length) {
        nextGains[bandIdx] = Math.max(-12, Math.min(12, Math.round(Number(gainDb) * 2) / 2));
      }
      return { ...prev, enabled: true, preset: 'custom', gains: nextGains };
    });
  }, []);

  const applyEqPreset = useCallback((presetId) => {
    const found = EQ_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setEqState((prev) => ({
      ...prev,
      enabled: true,
      preset: found.id,
      gains: [...found.gains],
      spatialDepth: found.spatialDepth,
    }));
  }, []);

  const setEqSpatialDepth = useCallback((depth) => {
    const clamped = Math.max(0, Math.min(100, Math.round(Number(depth) || 0)));
    setEqState((prev) => ({ ...prev, enabled: true, spatialDepth: clamped }));
  }, []);

  const toggleEqEnabled = useCallback(() => {
    setEqState((prev) => ({ ...prev, enabled: !prev.enabled }));
  }, []);

  const resetEq = useCallback(() => {
    setEqState(DEFAULT_EQ_STATE);
  }, []);

  return (
    <BackgroundAudioContext.Provider
      value={{
        eqState,
        setEqBand,
        applyEqPreset,
        setEqSpatialDepth,
        toggleEqEnabled,
        resetEq,
        currentTrack,
        isPlaying,
        currentTime,
        duration,
        volume,
        isMuted,
        activeSource,
        playerReady,
        embedError,
        clearEmbedError,
        queue,
        addToQueue,
        removeFromQueue,
        clearQueue,
        playFromQueue,
        history,
        relatedTracks,
        recommendations,
        likedIds,
        likedTracks,
        isLiked,
        isLeader,
        syncMessage,
        isShuffle,
        isRepeat,
        autoplay,
        toggleAutoplay,
        smartMixEnabled,
        toggleSmartMix,
        isPopoutOpen,
        togglePopout,
        setIsPopoutOpen,
        toggleShuffle,
        toggleRepeat,
        togglePlay,
        seekTo,
        changeVolume,
        toggleMute,
        playTrack,
        playNext,
        playPrevious,
        toggleLike: toggleLikeTrack,
        setSyncMessage,
        synthWarmth,
        synthResonance,
        changeSynthWarmth,
        changeSynthResonance,
        smartPlaylist,
        isBuildingPlaylist,
        playlistMood,
        playlistReason,
        playlistSource,
        affinities,
        buildAdaptivePlaylist,
        updateResearchContext,
        searchAndPlayYouTube,
        playAudio,
        pauseAudio,
        getAnalyserNode: () => analyserRef.current,
        analyserNode: analyserRef.current,
        audioContext: audioContextRef.current,
      }}
    >
      {children}
    </BackgroundAudioContext.Provider>
  );
}

export function useBackgroundAudio() {
  const context = useContext(BackgroundAudioContext);
  if (!context) {
    throw new Error('useBackgroundAudio must be used inside BackgroundAudioProvider');
  }
  return context;
}
