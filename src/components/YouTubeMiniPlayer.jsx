/**
 * Doer OS - Controllable YouTube IFrame Player API Mini-Player
 * Replaces static <iframe> with window.YT.Player so Doer OS chat/agent tools
 * can programmatically load, play, pause, skip, mute, seek, and change volume
 * while the user continues chatting and researching.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Headphones,
  Video,
  Search,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import GlassPanel from './GlassPanel.jsx';
import { useDashboardRuntime } from '../hooks/useDashboardRuntime.js';
import { searchEmbeddableYouTubeClient } from '../services/freeConnectorsClient.js';
import {
  reportPlayerState,
  subscribePlayerCommands,
} from '../services/youtubePlayerBus.js';

const YT_SCRIPT_ID = 'doer-yt-iframe-api';
const EMBED_ERROR_LABELS = {
  2: 'Invalid video ID.',
  5: 'HTML5 player error.',
  100: 'Video unavailable or removed.',
  101: 'Embedding disabled by video owner.',
  150: 'Embedding restricted by video owner.',
};

let ytApiPromise = null;

function loadYouTubeIframeApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window unavailable'));
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    const timeout = setTimeout(() => {
      ytApiPromise = null;
      reject(new Error('YouTube IFrame API load timeout'));
    }, 12000);

    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout);
      if (typeof prevReady === 'function') prevReady();
      resolve(window.YT);
    };

    if (!document.getElementById(YT_SCRIPT_ID)) {
      const tag = document.createElement('script');
      tag.id = YT_SCRIPT_ID;
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        clearTimeout(timeout);
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API'));
      };
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

function formatSeconds(sec = 0) {
  const safe = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function YouTubeMiniPlayer({ compact = false }) {
  const { rocket } = useDashboardRuntime?.() ?? { rocket: { trigger: () => {} } };
  const [query, setQuery] = useState('');
  const [queue, setQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [mode, setMode] = useState('audio');
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(75);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loading, setLoading] = useState(false);
  const [providerLabel, setProviderLabel] = useState('');
  const [error, setError] = useState('');
  const [playerReady, setPlayerReady] = useState(false);

  const playerHostRef = useRef(null);
  const playerRef = useRef(null);
  const pendingLoadRef = useRef(null);
  const queueRef = useRef([]);
  const queueIndexRef = useRef(-1);
  const volumeRef = useRef(75);
  const unplayableIdsRef = useRef(new Set());

  const currentTrack = queueIndex >= 0 && queue[queueIndex] ? queue[queueIndex] : null;

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    queueIndexRef.current = queueIndex;
  }, [queueIndex]);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  const syncState = useCallback(
    (overrides = {}) => {
      const track = queueRef.current[queueIndexRef.current] || null;
      reportPlayerState({
        videoId: track?.videoId || null,
        title: track?.title || '',
        channel: track?.channel || '',
        thumb: track?.thumb || '',
        mode,
        isPlaying,
        muted,
        volume,
        currentTime,
        duration,
        queueLength: queueRef.current.length,
        ...overrides,
      });
    },
    [mode, isPlaying, muted, volume, currentTime, duration],
  );

  const skipTrack = useCallback((delta = 1) => {
    const list = queueRef.current;
    if (!list.length) return;
    const start = queueIndexRef.current >= 0 ? queueIndexRef.current : 0;
    for (let step = 1; step <= list.length; step += 1) {
      const nextIdx = (start + delta * step + list.length) % list.length;
      const candidate = list[nextIdx];
      if (candidate?.videoId && !unplayableIdsRef.current.has(candidate.videoId)) {
        setQueueIndex(nextIdx);
        setError('');
        const player = playerRef.current;
        if (player && typeof player.loadVideoById === 'function') {
          player.loadVideoById(candidate.videoId);
        } else {
          pendingLoadRef.current = { videoId: candidate.videoId, autoplay: true };
        }
        return;
      }
    }
    setError('No embeddable tracks left in this queue. Try another search.');
    setIsPlaying(false);
  }, []);

  const ensurePlayer = useCallback(
    async (initialVideoId = null, autoplay = true) => {
      if (playerRef.current) return playerRef.current;
      try {
        const YT = await loadYouTubeIframeApi();
        if (!playerHostRef.current) return null;

        const player = new YT.Player(playerHostRef.current, {
          width: '100%',
          height: '100%',
          videoId: initialVideoId || undefined,
          playerVars: {
            autoplay: autoplay ? 1 : 0,
            controls: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            origin: typeof window !== 'undefined' ? window.location.origin : undefined,
          },
          events: {
            onReady: (ev) => {
              playerRef.current = ev.target;
              setPlayerReady(true);
              try {
                ev.target.setVolume(volumeRef.current);
              } catch {
                // Ignore if player not yet accepting volume
              }
              if (pendingLoadRef.current?.videoId) {
                const { videoId: vid, autoplay: auto } = pendingLoadRef.current;
                pendingLoadRef.current = null;
                if (auto) ev.target.loadVideoById(vid);
                else ev.target.cueVideoById(vid);
              }
            },
            onStateChange: (ev) => {
              // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
              if (ev.data === 1) {
                setIsPlaying(true);
                setError('');
                syncState({ isPlaying: true, lastError: null });
              } else if (ev.data === 2) {
                setIsPlaying(false);
                syncState({ isPlaying: false });
              } else if (ev.data === 0) {
                skipTrack(1);
              }
            },
            onError: (ev) => {
              const badTrack = queueRef.current[queueIndexRef.current];
              if (badTrack?.videoId) {
                unplayableIdsRef.current.add(badTrack.videoId);
              }
              const reason = EMBED_ERROR_LABELS[ev.data] || `Playback error (${ev.data})`;
              setError(`${reason} Auto-skipping to next embeddable track...`);
              syncState({ lastError: reason });
              setTimeout(() => skipTrack(1), 600);
            },
          },
        });
        playerRef.current = player;
        return player;
      } catch (err) {
        setError(err.message || 'YouTube IFrame API unavailable offline.');
        return null;
      }
    },
    [skipTrack, syncState],
  );

  const loadTrack = useCallback(
    async (track, { nextQueue = null, targetIndex = 0, targetMode, autoplay = true } = {}) => {
      if (!track?.videoId) return;
      if (Array.isArray(nextQueue) && nextQueue.length) {
        setQueue(nextQueue);
        setQueueIndex(targetIndex);
      } else {
        setQueue((prev) => {
          const existing = prev.findIndex((t) => t.videoId === track.videoId);
          if (existing >= 0) {
            setQueueIndex(existing);
            return prev;
          }
          setQueueIndex(0);
          return [track, ...prev];
        });
      }
      if (targetMode === 'audio' || targetMode === 'video') {
        setMode(targetMode);
      }
      setError('');
      rocket?.trigger?.();

      if (playerRef.current && playerReady && typeof playerRef.current.loadVideoById === 'function') {
        if (autoplay) playerRef.current.loadVideoById(track.videoId);
        else playerRef.current.cueVideoById(track.videoId);
      } else {
        pendingLoadRef.current = { videoId: track.videoId, autoplay };
        await ensurePlayer(track.videoId, autoplay);
      }
      syncState({ videoId: track.videoId, title: track.title, isPlaying: autoplay });
    },
    [ensurePlayer, playerReady, rocket, syncState],
  );

  const handleSearch = useCallback(
    async (overrideQuery) => {
      const q = `${overrideQuery ?? query ?? ''}`.trim() || 'lofi focus beats';
      if (overrideQuery !== undefined) setQuery(q);
      try {
        setLoading(true);
        setError('');
        rocket?.trigger?.();
        const data = await searchEmbeddableYouTubeClient(q, { mode: 'music', limit: 6 });
        const items = data?.items || [];
        setProviderLabel(data?.provider || '');
        setQueue(items);
        if (!items.length) {
          setQueueIndex(-1);
          setError('No embeddable results returned. Try another query.');
        } else if (data?.provider === 'offline-sample') {
          setError('Backend YouTube proxy offline — loaded embeddable focus samples.');
        }
      } catch (err) {
        setError(err.message || 'YouTube search failed.');
      } finally {
        setLoading(false);
      }
    },
    [query, rocket],
  );

  const togglePlayPause = useCallback(() => {
    const player = playerRef.current;
    if (!player) {
      if (currentTrack) void loadTrack(currentTrack, { targetIndex: queueIndex });
      return;
    }
    try {
      if (isPlaying) player.pauseVideo?.();
      else player.playVideo?.();
    } catch {
      // Ignore transient YT API call error
    }
  }, [currentTrack, isPlaying, loadTrack, queueIndex]);

  const applyVolume = useCallback(
    (nextVol) => {
      const clamped = Math.min(100, Math.max(0, Math.round(Number(nextVol) || 0)));
      setVolume(clamped);
      if (clamped > 0 && muted) {
        setMuted(false);
        playerRef.current?.unMute?.();
      }
      playerRef.current?.setVolume?.(clamped);
      syncState({ volume: clamped, muted: clamped === 0 ? muted : false });
    },
    [muted, syncState],
  );

  const toggleMute = useCallback(() => {
    const player = playerRef.current;
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (nextMuted) player?.mute?.();
    else player?.unMute?.();
    syncState({ muted: nextMuted });
  }, [muted, syncState]);

  const seekTo = useCallback(
    (seconds) => {
      const safe = Math.max(0, Number(seconds) || 0);
      setCurrentTime(safe);
      playerRef.current?.seekTo?.(safe, true);
      syncState({ currentTime: safe });
    },
    [syncState],
  );

  // Subscribe to programmatic commands from Ollama tools / chat agents
  useEffect(() => {
    return subscribePlayerCommands((cmd) => {
      switch (cmd.type) {
        case 'load':
          void loadTrack(
            {
              videoId: cmd.videoId,
              title: cmd.title || 'YouTube track',
              channel: cmd.channel || 'YouTube',
              thumb: cmd.thumb || `https://i.ytimg.com/vi/${cmd.videoId}/mqdefault.jpg`,
            },
            {
              nextQueue: Array.isArray(cmd.queue) && cmd.queue.length ? cmd.queue : null,
              targetIndex: 0,
              targetMode: cmd.mode || 'audio',
              autoplay: cmd.autoplay !== false,
            },
          );
          break;
        case 'play':
          playerRef.current?.playVideo?.();
          break;
        case 'pause':
          playerRef.current?.pauseVideo?.();
          break;
        case 'toggle':
          togglePlayPause();
          break;
        case 'next':
          skipTrack(1);
          break;
        case 'previous':
          skipTrack(-1);
          break;
        case 'stop':
          playerRef.current?.stopVideo?.();
          setIsPlaying(false);
          break;
        case 'mute':
          setMuted(true);
          playerRef.current?.mute?.();
          break;
        case 'unmute':
          setMuted(false);
          playerRef.current?.unMute?.();
          break;
        case 'set_volume':
          applyVolume(cmd.volume);
          break;
        case 'seek':
          seekTo(cmd.seekSeconds);
          break;
        default:
          break;
      }
    });
  }, [applyVolume, loadTrack, seekTo, skipTrack, togglePlayPause]);

  // Poll playback elapsed / duration smoothly while playing
  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setInterval(() => {
      const player = playerRef.current;
      if (!player || typeof player.getCurrentTime !== 'function') return;
      const t = Number(player.getCurrentTime() || 0);
      const d = Number(player.getDuration?.() || 0);
      setCurrentTime(t);
      setDuration(d);
    }, 1000);
    return () => clearInterval(timer);
  }, [isPlaying]);

  // Destroy YT player cleanly on unmount
  useEffect(() => {
    return () => {
      try {
        playerRef.current?.destroy?.();
      } catch {
        // Ignore teardown issues
      }
      playerRef.current = null;
    };
  }, []);

  return (
    <GlassPanel className="youtube-widget-panel space-y-3 overflow-hidden">
      <div className="youtube-widget-head flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="mono-kicker">YouTube IFrame Player API</p>
          <h3 className="text-base font-semibold truncate">
            {compact ? 'Focus mini-player' : 'Controllable music & research player'}
          </h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {providerLabel && (
            <span className="text-[10px] px-2 py-0.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 text-emerald-200">
              {providerLabel === 'youtube-data-api-v3' ? 'Embeddable API' : providerLabel}
            </span>
          )}
          <button
            className="source-action text-xs"
            type="button"
            onClick={() => void handleSearch('lofi focus beats')}
          >
            Quick lofi
          </button>
        </div>
      </div>

      <div className="youtube-widget-search flex gap-2">
        <input
          className="glass-input flex-1 min-w-0"
          placeholder="Search embeddable YouTube music..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void handleSearch()}
        />
        <button
          className="source-action shrink-0 inline-flex items-center gap-1"
          type="button"
          onClick={() => void handleSearch()}
          disabled={loading}
        >
          <Search size={14} />
          {loading ? '...' : 'Search'}
        </button>
      </div>

      {error && (
        <p className="text-xs text-amber-200/90 flex items-center gap-1.5 bg-amber-500/10 border border-amber-400/20 rounded-lg px-2.5 py-1.5">
          <AlertCircle size={13} className="shrink-0" />
          <span className="min-w-0 break-words">{error}</span>
        </p>
      )}

      {/* Persistent YT.Player host mount */}
      <div
        className={`rounded-xl border border-white/10 bg-black/30 overflow-hidden transition-all ${
          currentTrack && mode === 'video' ? 'aspect-video w-full' : 'h-0 border-0'
        }`}
      >
        <div ref={playerHostRef} className="w-full h-full" />
      </div>

      {/* Programmatic Mini-Player Controls */}
      {currentTrack && (
        <div className="rounded-xl border border-emerald-400/20 bg-slate-950/50 p-3 space-y-2.5 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            {currentTrack.thumb && (
              <img
                src={currentTrack.thumb}
                alt=""
                className="w-12 h-12 rounded-lg object-cover shrink-0 border border-white/10"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">{currentTrack.title}</p>
              <p className="text-xs text-slate-400 truncate">{currentTrack.channel}</p>
            </div>
            <a
              href={`https://www.youtube.com/watch?v=${currentTrack.videoId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-emerald-300 shrink-0"
              title="Open on YouTube"
            >
              <ExternalLink size={14} />
            </a>
          </div>

          {/* Seek / progress bar */}
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span className="tabular-nums w-9 text-right">{formatSeconds(currentTime)}</span>
            <input
              type="range"
              min={0}
              max={Math.max(1, Math.floor(duration || 1))}
              value={Math.min(Math.floor(currentTime), Math.max(1, Math.floor(duration || 1)))}
              onChange={(e) => seekTo(Number(e.target.value))}
              className="flex-1 accent-emerald-400 h-1 cursor-pointer"
              aria-label="Seek track"
            />
            <span className="tabular-nums w-9">{formatSeconds(duration)}</span>
          </div>

          {/* Transport + volume controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="source-action !px-2 !py-1"
                onClick={() => skipTrack(-1)}
                title="Previous track"
                aria-label="Previous track"
              >
                <SkipBack size={14} />
              </button>
              <button
                type="button"
                className="source-action !px-3 !py-1 !bg-emerald-500/20 !border-emerald-400/40 !text-emerald-200"
                onClick={togglePlayPause}
                title={isPlaying ? 'Pause' : 'Play'}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button
                type="button"
                className="source-action !px-2 !py-1"
                onClick={() => skipTrack(1)}
                title="Next track"
                aria-label="Next track"
              >
                <SkipForward size={14} />
              </button>
              <button
                type="button"
                className="source-action !px-2 !py-1 text-xs inline-flex items-center gap-1"
                onClick={() => setMode((m) => (m === 'audio' ? 'video' : 'audio'))}
                title="Toggle Audio/Video view"
              >
                {mode === 'audio' ? <Video size={13} /> : <Headphones size={13} />}
                {mode === 'audio' ? 'Video' : 'Audio'}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="text-slate-300 hover:text-emerald-300"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
              >
                {muted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(e) => applyVolume(Number(e.target.value))}
                className="w-20 accent-emerald-400 h-1 cursor-pointer"
                aria-label="Volume"
              />
            </div>
          </div>
        </div>
      )}

      {/* Search results queue */}
      {queue.length > 0 && (
        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {queue.map((item, idx) => {
            const active = idx === queueIndex;
            return (
              <div
                key={item.videoId}
                className={`rounded-xl border p-2.5 transition-colors ${
                  active
                    ? 'border-emerald-400/40 bg-emerald-500/10'
                    : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex gap-2.5 items-center min-w-0">
                  {item.thumb && (
                    <img
                      src={item.thumb}
                      className="w-16 h-10 rounded-md object-cover shrink-0"
                      alt=""
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-xs text-white line-clamp-1">{item.title}</p>
                    <p className="text-[11px] text-slate-400 truncate">{item.channel}</p>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      className="source-action !px-2 !py-1 text-[11px] inline-flex items-center gap-1"
                      onClick={() => void loadTrack(item, { nextQueue: queue, targetIndex: idx, targetMode: 'audio' })}
                    >
                      <Headphones size={12} />
                      Play
                    </button>
                    <button
                      type="button"
                      className="source-action !px-2 !py-1 text-[11px] inline-flex items-center gap-1"
                      onClick={() => void loadTrack(item, { nextQueue: queue, targetIndex: idx, targetMode: 'video' })}
                    >
                      <Play size={12} />
                      Video
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </GlassPanel>
  );
}
