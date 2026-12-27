import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useBackgroundAudio } from './BackgroundAudioProvider.jsx';
import MediaOrbitEqPanel from './MediaOrbitEqPanel.jsx';
import {
  MEDIA_ORBIT_DEFAULT_COVER,
  MEDIA_ORBIT_STORAGE_KEYS,
  decodeHtmlEntities,
  formatClock,
  getTrackThumbnail,
  readMediaStorage,
  writeMediaStorage,
} from '../services/mediaOrbitStore.js';

const ORANGE = '#FF5A00';
const MINI_PILL_HEIGHT = 48;
const OBSTACLE_SELECTOR = [
  'header',
  'nav',
  'form',
  'input',
  'textarea',
  'button',
  'a',
  '.panel',
  '.card',
  '.zen-planet-stage',
  '.zen-orbit-card',
  '.zen-widget-ask-wrap',
  '.zen-top-controls',
  '.mobile-bottom-nav',
  '[role="dialog"]',
  '.chat-composer',
  '.source-card',
  '.assistant-message-bubble',
].join(', ');

function computeOverlapArea(a, b, pad = 8) {
  const ax1 = a.left - pad;
  const ay1 = a.top - pad;
  const ax2 = a.right + pad;
  const ay2 = a.bottom + pad;
  const ox = Math.max(0, Math.min(ax2, b.right) - Math.max(ax1, b.left));
  const oy = Math.max(0, Math.min(ay2, b.bottom) - Math.max(ay1, b.top));
  return ox * oy;
}

function findBestEmptySpot(pageId, pillW, pillH, isMobile) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { x: 20, y: 96 };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const side = isMobile ? 12 : 18;
  const topMin = isMobile ? 72 : 94;
  const bottomSafe = isMobile ? 84 : 20;
  const maxX = Math.max(side, vw - pillW - side);
  const maxY = Math.max(topMin, vh - pillH - bottomSafe);

  const rawCandidates = isMobile
    ? [
        { id: 'top-right', x: maxX, y: topMin },
        { id: 'top-left', x: side, y: topMin },
        { id: 'bottom-right', x: maxX, y: maxY },
        { id: 'bottom-left', x: side, y: maxY },
      ]
    : [
        { id: 'top-right', x: maxX, y: topMin },
        { id: 'upper-mid-right', x: maxX, y: Math.min(maxY, Math.max(topMin, Math.round(vh * 0.27))) },
        { id: 'mid-right', x: maxX, y: Math.min(maxY, Math.max(topMin, Math.round((vh - pillH) * 0.5))) },
        { id: 'lower-mid-right', x: maxX, y: Math.min(maxY, Math.max(topMin, Math.round(vh * 0.72))) },
        { id: 'bottom-right', x: maxX, y: maxY },
        { id: 'top-left', x: side, y: topMin },
        { id: 'bottom-left', x: side, y: maxY },
        { id: 'mid-left', x: side, y: Math.min(maxY, Math.max(topMin, Math.round((vh - pillH) * 0.5))) },
      ];

  const preferredOrder =
    pageId === 'zen'
      ? ['mid-right', 'upper-mid-right', 'top-right', 'mid-left', 'top-left', 'bottom-right']
      : pageId === 'chat'
        ? ['top-right', 'upper-mid-right', 'mid-right', 'bottom-right', 'top-left', 'bottom-left']
        : ['bottom-right', 'lower-mid-right', 'top-right', 'mid-right', 'bottom-left', 'top-left'];

  const obstacles = [];
  try {
    const nodes = document.querySelectorAll(OBSTACLE_SELECTOR);
    for (let i = 0; i < nodes.length; i += 1) {
      const el = nodes[i];
      if (!el || el.closest('[data-media-mini-pill="true"]') || el.closest('.space-backdrop-fixed')) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) continue;
      if (rect.right <= 0 || rect.bottom <= 0 || rect.left >= vw || rect.top >= vh) continue;
      if (rect.width > vw * 0.76 && rect.height > vh * 0.76) continue;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
      obstacles.push(rect);
    }
  } catch {
    // Fallback to preferred corner if DOM query fails
  }

  let best = rawCandidates[0];
  let bestScore = Infinity;
  for (let i = 0; i < rawCandidates.length; i += 1) {
    const cand = rawCandidates[i];
    const box = {
      left: cand.x,
      top: cand.y,
      right: cand.x + pillW,
      bottom: cand.y + pillH,
    };
    let overlap = 0;
    for (let j = 0; j < obstacles.length; j += 1) {
      overlap += computeOverlapArea(box, obstacles[j], 8);
    }
    const prefIdx = preferredOrder.indexOf(cand.id);
    const tieBreak = prefIdx === -1 ? 20 : prefIdx * 3;
    const score = overlap + tieBreak;
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return { x: best.x, y: best.y };
}

export default function MediaOrbitDock({
  activePageId = 'media',
  className = '',
  onNavigateMedia,
}) {
  const audio = useBackgroundAudio() || {};
  const normalizedPageId = `${activePageId || 'media'}`.trim().toLowerCase() || 'media';
  const isMediaPage = normalizedPageId === 'media';

  const currentTrack = audio.currentTrack || null;
  const isPlaying = Boolean(audio.isPlaying);
  const currentTime = Number.isFinite(Number(audio.currentTime))
    ? Math.max(0, Number(audio.currentTime))
    : 0;
  const rawDuration = Number(audio.duration);
  const isLongLiveStream =
    currentTrack?.source === 'youtube' && Number.isFinite(rawDuration) && rawDuration > 172800;
  const hasDuration = Number.isFinite(rawDuration) && rawDuration > 0 && !isLongLiveStream;
  const isLive = Boolean(currentTrack?.isLive) || isLongLiveStream;
  const isSynth = currentTrack?.source === 'synth';
  const progressPct = hasDuration ? Math.min(100, Math.max(0, (currentTime / rawDuration) * 100)) : 0;

  const volume = Number.isFinite(Number(audio.volume))
    ? Math.max(0, Math.min(100, Number(audio.volume)))
    : 60;
  const isMuted = Boolean(audio.isMuted);
  const effectiveVolume = isMuted ? 0 : volume;
  const isShuffle = Boolean(audio.isShuffle);
  const isRepeat = Boolean(audio.isRepeat);
  const isPopoutOpen = Boolean(audio.isPopoutOpen);

  const [fallbackAutoplay, setFallbackAutoplay] = useState(() =>
    Boolean(readMediaStorage(MEDIA_ORBIT_STORAGE_KEYS.autoplay, true)),
  );
  const autoplay = audio.autoplay !== undefined ? Boolean(audio.autoplay) : fallbackAutoplay;

  const [thumbSrc, setThumbSrc] = useState(() => getTrackThumbnail(currentTrack));
  const [eqOpen, setEqOpen] = useState(false);
  const [showRemaining, setShowRemaining] = useState(false);
  const [scrubHover, setScrubHover] = useState(false);
  const [displayTime, setDisplayTime] = useState(currentTime);
  const [dismissedOnOtherTab, setDismissedOnOtherTab] = useState(false);
  const [miniPos, setMiniPos] = useState({ x: 20, y: 96 });
  const [miniDragging, setMiniDragging] = useState(false);
  const miniPillRef = useRef(null);
  const miniDragRef = useRef({ active: false, moved: false, offsetX: 0, offsetY: 0, startX: 0, startY: 0 });
  const userDraggedTabRef = useRef(false);
  const prevIsPlayingRef = useRef(isPlaying);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  // Close EQ drawer automatically when leaving Media tab; reset dismissal when returning or starting playback
  useEffect(() => {
    if (isMediaPage) {
      setDismissedOnOtherTab(false);
      userDraggedTabRef.current = false;
    } else {
      setEqOpen(false);
      userDraggedTabRef.current = false;
    }
  }, [isMediaPage, normalizedPageId]);

  useEffect(() => {
    if (isPlaying && !prevIsPlayingRef.current) {
      setDismissedOnOtherTab(false);
    }
    prevIsPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const shouldShowMiniPill = !isMediaPage && isPlaying && !isPopoutOpen && !dismissedOnOtherTab;

  const repositionToEmptySpace = useCallback(() => {
    if (!shouldShowMiniPill || userDraggedTabRef.current || typeof window === 'undefined') return;
    const width = Math.min(isMobile ? 228 : 244, window.innerWidth - (isMobile ? 24 : 36));
    const next = findBestEmptySpot(normalizedPageId, width, MINI_PILL_HEIGHT, isMobile);
    setMiniPos((prev) =>
      Math.abs(prev.x - next.x) < 2 && Math.abs(prev.y - next.y) < 2 ? prev : next,
    );
  }, [isMobile, normalizedPageId, shouldShowMiniPill]);

  useEffect(() => {
    if (!shouldShowMiniPill || typeof window === 'undefined') return undefined;
    repositionToEmptySpace();
    const t1 = window.setTimeout(repositionToEmptySpace, 160);
    const t2 = window.setTimeout(repositionToEmptySpace, 420);
    const onResize = () => {
      userDraggedTabRef.current = false;
      repositionToEmptySpace();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', onResize);
    };
  }, [repositionToEmptySpace, shouldShowMiniPill]);

  useEffect(() => {
    if (!miniDragging || typeof window === 'undefined') return undefined;
    const onMove = (e) => {
      const dx = Math.abs(e.clientX - miniDragRef.current.startX);
      const dy = Math.abs(e.clientY - miniDragRef.current.startY);
      if (dx > 4 || dy > 4) {
        miniDragRef.current.moved = true;
      }
      const w = miniPillRef.current?.offsetWidth || 236;
      const h = miniPillRef.current?.offsetHeight || MINI_PILL_HEIGHT;
      const nextX = Math.max(8, Math.min(Math.max(8, window.innerWidth - w - 8), e.clientX - miniDragRef.current.offsetX));
      const nextY = Math.max(8, Math.min(Math.max(8, window.innerHeight - h - 8), e.clientY - miniDragRef.current.offsetY));
      setMiniPos({ x: nextX, y: nextY });
    };
    const onUp = () => {
      setMiniDragging(false);
      if (miniDragRef.current.moved) {
        userDraggedTabRef.current = true;
      }
      window.setTimeout(() => {
        miniDragRef.current.moved = false;
      }, 0);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [miniDragging]);

  // Smooth 60fps playhead interpolation between 300ms YouTube/HTML5 polls
  useEffect(() => {
    setDisplayTime(currentTime);
    if (!isPlaying || !hasDuration || isLive || isSynth) return undefined;
    const anchorTime = currentTime;
    const anchorPerf = performance.now();
    let rafId = 0;
    const tick = (now) => {
      const elapsed = Math.max(0, (now - anchorPerf) / 1000);
      setDisplayTime(Math.min(rawDuration, anchorTime + elapsed));
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [currentTime, hasDuration, isLive, isPlaying, isSynth, rawDuration]);

  const smoothPct = hasDuration ? Math.min(100, Math.max(0, (displayTime / rawDuration) * 100)) : 0;
  const remainingSec = hasDuration ? Math.max(0, rawDuration - displayTime) : 0;
  const pctLabel = hasDuration ? `${Math.round(smoothPct)}%` : null;

  useEffect(() => {
    setThumbSrc(getTrackThumbnail(currentTrack));
  }, [currentTrack]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener?.(sync);
    return () => mq.removeListener?.(sync);
  }, []);

  const handleToggleAutoplay = () => {
    if (typeof audio.toggleAutoplay === 'function') {
      audio.toggleAutoplay();
      return;
    }
    setFallbackAutoplay((prev) => {
      const next = !prev;
      writeMediaStorage(MEDIA_ORBIT_STORAGE_KEYS.autoplay, next);
      return next;
    });
  };

  const handleOpenMedia = () => {
    if (typeof onNavigateMedia === 'function') {
      onNavigateMedia();
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.hash = '#/media';
    }
  };

  const handlePopout = () => {
    if (typeof audio.togglePopout === 'function') {
      audio.togglePopout();
      return;
    }
    handleOpenMedia();
  };

  const handleSeek = (e) => {
    if (!hasDuration || isSynth) return;
    const nextSec = Number(e.target.value);
    if (Number.isFinite(nextSec)) {
      audio.seekTo?.(nextSec);
    }
  };

  const handleVolume = (e) => {
    const nextVol = Number(e.target.value);
    if (Number.isFinite(nextVol)) {
      audio.changeVolume?.(nextVol);
    }
  };

  const trackTitle = decodeHtmlEntities(currentTrack?.title || 'Cosmic Audio Deck');
  const trackArtist = decodeHtmlEntities(currentTrack?.artist || currentTrack?.channelTitle || 'Select a track in orbit');

  // Hide completely on non-Media tabs when no song is playing (or popout/dismissed)
  if (!isMediaPage && !shouldShowMiniPill) {
    return null;
  }

  // Minimized floating Comet Mini-Pill that auto-glides into empty space on other tabs
  if (shouldShowMiniPill) {
    const miniWidth = isMobile ? 'min(228px, calc(100vw - 24px))' : 244;
    return (
      <div
        ref={miniPillRef}
        role="region"
        data-media-mini-pill="true"
        aria-label="Minimized Media Player"
        className={`media-orbit-mini-pill ${miniDragging ? 'is-dragging' : ''} ${className}`}
        style={{
          left: miniPos.x,
          top: miniPos.y,
          width: miniWidth,
        }}
        onPointerDown={(e) => {
          if (e.target.closest('button')) return;
          const rect = miniPillRef.current?.getBoundingClientRect();
          miniDragRef.current = {
            active: true,
            moved: false,
            startX: e.clientX,
            startY: e.clientY,
            offsetX: e.clientX - (rect?.left ?? 0),
            offsetY: e.clientY - (rect?.top ?? 0),
          };
          setMiniDragging(true);
        }}
      >
        <div
          className="media-orbit-mini-art"
          onClick={() => {
            if (!miniDragRef.current.moved) handleOpenMedia();
          }}
          title={`Open Media Orbit · ${trackTitle}`}
        >
          <img
            src={thumbSrc}
            alt={trackTitle}
            onError={() => {
              if (thumbSrc !== MEDIA_ORBIT_DEFAULT_COVER) {
                setThumbSrc(MEDIA_ORBIT_DEFAULT_COVER);
              }
            }}
          />
          <span className="media-orbit-mini-dot" aria-hidden="true" />
        </div>

        <button
          type="button"
          className="media-orbit-mini-meta"
          onClick={() => {
            if (!miniDragRef.current.moved) handleOpenMedia();
          }}
          title={`Return to Media Orbit · ${trackTitle}`}
        >
          <span className="media-orbit-mini-title">{trackTitle}</span>
          <span className="media-orbit-mini-sub">
            {isLive ? 'LIVE · ' : pctLabel ? `${pctLabel} · ` : ''}
            {trackArtist}
          </span>
        </button>

        <div className="media-orbit-mini-actions">
          <button
            type="button"
            className="media-orbit-mini-btn is-primary"
            onClick={() => audio.togglePlay?.()}
            aria-label="Pause music"
            title="Pause"
          >
            <Pause size={12} fill="currentColor" />
          </button>
          <button
            type="button"
            className="media-orbit-mini-btn"
            onClick={handleOpenMedia}
            aria-label="Expand Media Orbit"
            title="Open Media tab"
          >
            <Maximize2 size={11} />
          </button>
          <button
            type="button"
            className="media-orbit-mini-btn"
            onClick={() => setDismissedOnOtherTab(true)}
            aria-label="Hide mini player"
            title="Hide mini player (audio keeps playing)"
          >
            <X size={12} />
          </button>
        </div>

        {/* Miniature Comet Streak progress hairline */}
        <div className="media-orbit-mini-progress" aria-hidden="true">
          <div
            className={`orbit-dock-comet-tail is-playing ${isSynth ? 'is-synth' : ''}`}
            style={{ width: `${isSynth ? 100 : smoothPct}%`, height: '100%' }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Media Orbit Playback Dock"
      className={`media-orbit-dock orbit-dock backdrop-blur-xl bg-white/5 border border-white/10 ${className}`}
      style={{
        position: 'fixed',
        left: '50%',
        transform: 'translateX(-50%)',
        bottom: isMobile ? 'calc(76px + env(safe-area-inset-bottom, 0px))' : 18,
        zIndex: 90,
        width: isMobile ? 'calc(100vw - 16px)' : 'min(1080px, calc(100vw - 28px))',
        maxWidth: 'calc(100vw - 16px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: isMobile ? 10 : 18,
        padding: isMobile ? '8px 10px' : '10px 16px',
        borderRadius: isMobile ? 16 : 20,
        background: 'rgba(6, 8, 16, 0.26)',
        backdropFilter: 'blur(18px) saturate(145%)',
        WebkitBackdropFilter: 'blur(18px) saturate(145%)',
        border: '1px solid rgba(255, 255, 255, 0.10)',
        boxShadow:
          '0 12px 36px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
        color: '#F8FAFC',
        boxSizing: 'border-box',
      }}
    >
      {/* Left: Mini Album Art + Track Info (clickable to #/media) */}
      <button
        type="button"
        onClick={handleOpenMedia}
        title={`Open Media Orbit · ${trackTitle}`}
        className="orbit-dock-track flex items-center gap-3 min-w-0 text-left"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: isMobile ? 8 : 12,
          minWidth: 0,
          flex: isMobile ? '1 1 0%' : '0 1 260px',
          background: 'transparent',
          border: 'none',
          padding: 0,
          cursor: 'pointer',
          textAlign: 'left',
          color: 'inherit',
        }}
      >
        <div
          className="orbit-dock-art w-11 h-11 rounded-xl shrink-0 overflow-hidden relative"
          style={{
            width: isMobile ? 40 : 44,
            height: isMobile ? 40 : 44,
            borderRadius: 12,
            flexShrink: 0,
            overflow: 'hidden',
            position: 'relative',
            background: 'rgba(20, 24, 38, 0.95)',
            border: isPlaying
              ? '1px solid rgba(255, 90, 0, 0.65)'
              : '1px solid rgba(255, 255, 255, 0.1)',
            boxShadow: isPlaying ? '0 0 14px rgba(255, 90, 0, 0.28)' : 'none',
          }}
        >
          <img
            src={thumbSrc}
            alt={trackTitle}
            onError={() => {
              if (thumbSrc !== MEDIA_ORBIT_DEFAULT_COVER) {
                setThumbSrc(MEDIA_ORBIT_DEFAULT_COVER);
              }
            }}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>

        <div
          className="orbit-dock-meta min-w-0 flex-1"
          style={{
            minWidth: 0,
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            overflow: 'hidden',
          }}
        >
          <span
            className="orbit-dock-title truncate text-sm font-semibold"
            style={{
              fontSize: isMobile ? 12.5 : 13,
              fontWeight: 600,
              lineHeight: 1.25,
              color: '#FFFFFF',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {trackTitle}
          </span>
          <span
            className="orbit-dock-artist truncate text-xs"
            style={{
              fontSize: isMobile ? 11 : 11.5,
              lineHeight: 1.25,
              color: 'rgba(203, 213, 225, 0.72)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {trackArtist}
          </span>
        </div>
      </button>

      {/* Center: Transport + Scrub Bar */}
      <div
        className="orbit-dock-center flex flex-col items-center gap-1.5 min-w-0 flex-1"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 5,
          minWidth: 0,
          flex: isMobile ? '0 0 auto' : '1 1 auto',
          maxWidth: isMobile ? 'none' : 460,
        }}
      >
        <div
          className="orbit-dock-controls flex items-center justify-center gap-2"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: isMobile ? 4 : 10,
          }}
        >
          {!isMobile && (
            <button
              type="button"
              onClick={() => audio.toggleShuffle?.()}
              title={isShuffle ? 'Shuffle on' : 'Shuffle off'}
              aria-label="Toggle shuffle"
              aria-pressed={isShuffle}
              className="orbit-dock-btn orbit-dock-hide-mobile shrink-0"
              style={{
                width: 30,
                height: 30,
                borderRadius: '9999px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                background: isShuffle ? 'rgba(255, 90, 0, 0.14)' : 'transparent',
                border: 'none',
                color: isShuffle ? ORANGE : 'rgba(203, 213, 225, 0.72)',
                cursor: 'pointer',
              }}
            >
              <Shuffle size={14} />
            </button>
          )}

          <button
            type="button"
            onClick={() => audio.playPrevious?.()}
            title="Previous track"
            aria-label="Previous track"
            className="orbit-dock-btn shrink-0"
            style={{
              width: 32,
              height: 32,
              borderRadius: '9999px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              background: 'transparent',
              border: 'none',
              color: '#E2E8F0',
              cursor: 'pointer',
            }}
          >
            <SkipBack size={16} />
          </button>

          <button
            type="button"
            onClick={() => audio.togglePlay?.()}
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="orbit-dock-play-btn shrink-0"
            style={{
              width: isMobile ? 36 : 38,
              height: isMobile ? 36 : 38,
              borderRadius: '9999px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              background: ORANGE,
              border: 'none',
              color: '#FFFFFF',
              cursor: 'pointer',
              boxShadow: '0 0 20px rgba(255, 90, 0, 0.45)',
            }}
          >
            {isPlaying ? (
              <Pause size={17} fill="currentColor" />
            ) : (
              <Play size={17} fill="currentColor" style={{ transform: 'translateX(1px)' }} />
            )}
          </button>

          <button
            type="button"
            onClick={() => audio.playNext?.()}
            title="Next track"
            aria-label="Next track"
            className="orbit-dock-btn shrink-0"
            style={{
              width: 32,
              height: 32,
              borderRadius: '9999px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              background: 'transparent',
              border: 'none',
              color: '#E2E8F0',
              cursor: 'pointer',
            }}
          >
            <SkipForward size={16} />
          </button>

          {!isMobile && (
            <button
              type="button"
              onClick={() => audio.toggleRepeat?.()}
              title={isRepeat ? 'Repeat on' : 'Repeat off'}
              aria-label="Toggle repeat"
              aria-pressed={isRepeat}
              className="orbit-dock-btn orbit-dock-hide-mobile shrink-0"
              style={{
                width: 30,
                height: 30,
                borderRadius: '9999px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                background: isRepeat ? 'rgba(255, 90, 0, 0.14)' : 'transparent',
                border: 'none',
                color: isRepeat ? ORANGE : 'rgba(203, 213, 225, 0.72)',
                cursor: 'pointer',
              }}
            >
              <Repeat size={14} />
            </button>
          )}
        </div>

        {/* Scrub Bar (hidden on narrow mobile to keep dock single-row & uncluttered) */}
        {!isMobile && (
          <div
            className="orbit-dock-progress orbit-dock-hide-mobile flex items-center gap-2 w-full"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              width: '100%',
              minWidth: 0,
            }}
          >
            <span
              className="orbit-dock-time shrink-0"
              style={{
                fontSize: 10.5,
                fontVariantNumeric: 'tabular-nums',
                color: 'rgba(203, 213, 225, 0.8)',
                minWidth: 34,
                textAlign: 'right',
                flexShrink: 0,
              }}
            >
              {formatClock(displayTime)}
            </span>

            <div
              className="orbit-dock-scrub-wrap relative flex-1 flex items-center"
              onMouseEnter={() => setScrubHover(true)}
              onMouseLeave={() => setScrubHover(false)}
              style={{
                position: 'relative',
                flex: 1,
                minWidth: 80,
                height: 18,
                display: 'flex',
                alignItems: 'center',
              }}
            >
              {/* Comet track rail with faint quarter star markers */}
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  height: scrubHover ? 5 : 4,
                  borderRadius: 9999,
                  background: 'rgba(255, 255, 255, 0.12)',
                  overflow: 'hidden',
                  pointerEvents: 'none',
                  transition: 'height 140ms ease',
                }}
              >
                <div
                  className={`orbit-dock-scrub-fill orbit-dock-comet-tail ${isPlaying ? 'is-playing' : ''} ${isSynth ? 'is-synth' : ''}`}
                  style={{
                    height: '100%',
                    width: `${isSynth ? 100 : smoothPct}%`,
                    borderRadius: 9999,
                  }}
                />
                {/* Subtle quarter section ticks */}
                {!isSynth && [25, 50, 75].map((mark) => (
                  <span
                    key={mark}
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: `${mark}%`,
                      width: 1,
                      background: mark < smoothPct ? 'rgba(224, 246, 255, 0.32)' : 'rgba(255, 255, 255, 0.16)',
                    }}
                  />
                ))}
              </div>

              {/* Luminous Comet Head (coma + swept dual tail + drifting stardust embers) */}
              {hasDuration && !isSynth && (
                <div
                  aria-hidden="true"
                  className={`orbit-dock-comet-head ${isPlaying ? 'is-playing' : ''} ${scrubHover ? 'is-hovered' : ''}`}
                  style={{
                    left: `${smoothPct}%`,
                  }}
                >
                  <span className="orbit-dock-comet-tail-cone" />
                  <span className="orbit-dock-comet-spark orbit-dock-comet-spark-1" />
                  <span className="orbit-dock-comet-spark orbit-dock-comet-spark-2" />
                  <span className="orbit-dock-comet-spark orbit-dock-comet-spark-3" />
                  <span className="orbit-dock-comet-nucleus" />
                </div>
              )}

              <input
                type="range"
                min={0}
                max={hasDuration ? rawDuration : 100}
                step={0.1}
                value={hasDuration ? Math.min(displayTime, rawDuration) : 0}
                onChange={handleSeek}
                disabled={!hasDuration || isSynth}
                aria-label="Seek playback position"
                aria-valuetext={hasDuration ? `${Math.round(smoothPct)}% complete, ${formatClock(displayTime)} of ${formatClock(rawDuration)}` : 'Live stream'}
                className="orbit-dock-scrub-input"
                style={{
                  position: 'relative',
                  width: '100%',
                  height: 18,
                  margin: 0,
                  opacity: 0,
                  cursor: hasDuration && !isSynth ? 'pointer' : 'default',
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => hasDuration && setShowRemaining((prev) => !prev)}
              disabled={!hasDuration}
              title={hasDuration ? (showRemaining ? 'Show total duration' : 'Show remaining time') : undefined}
              className="orbit-dock-time shrink-0"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: 0,
                background: 'transparent',
                border: 'none',
                fontSize: 10.5,
                fontVariantNumeric: 'tabular-nums',
                color: isLive || (!hasDuration && currentTrack?.source === 'youtube')
                  ? ORANGE
                  : 'rgba(203, 213, 225, 0.8)',
                minWidth: 42,
                textAlign: 'left',
                fontWeight: isLive || (!hasDuration && currentTrack?.source === 'youtube') ? 700 : 400,
                flexShrink: 0,
                cursor: hasDuration ? 'pointer' : 'default',
              }}
            >
              <span>
                {isSynth
                  ? 'LOOP'
                  : isLive || (!hasDuration && currentTrack?.source === 'youtube')
                    ? 'LIVE'
                    : showRemaining
                      ? `-${formatClock(remainingSec)}`
                      : formatClock(hasDuration ? rawDuration : 0)}
              </span>
              {pctLabel && !isLive && !isSynth ? (
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 700,
                    padding: '1px 5px',
                    borderRadius: 9999,
                    background: 'rgba(255, 90, 0, 0.16)',
                    border: '1px solid rgba(255, 90, 0, 0.35)',
                    color: '#FFBA94',
                    lineHeight: 1.25,
                  }}
                >
                  {pctLabel}
                </span>
              ) : null}
            </button>
          </div>
        )}
      </div>

      {/* Right: Volume + Smart Autoplay Pill + Popout */}
      <div
        className="orbit-dock-right flex items-center justify-end gap-2.5 shrink-0"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: isMobile ? 4 : 10,
          flexShrink: 0,
        }}
      >
        <div
          className="orbit-dock-volume flex items-center gap-1.5 shrink-0"
          style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
        >
          <button
            type="button"
            onClick={() => audio.toggleMute?.()}
            title={isMuted || effectiveVolume === 0 ? 'Unmute' : 'Mute'}
            aria-label={isMuted || effectiveVolume === 0 ? 'Unmute' : 'Mute'}
            className="orbit-dock-btn shrink-0"
            style={{
              width: 30,
              height: 30,
              borderRadius: '9999px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              background: 'transparent',
              border: 'none',
              color: isMuted ? ORANGE : 'rgba(226, 232, 240, 0.85)',
              cursor: 'pointer',
            }}
          >
            {isMuted || effectiveVolume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          {!isMobile && (
            <div
              className="orbit-dock-hide-mobile relative flex items-center"
              style={{
                position: 'relative',
                width: 72,
                height: 14,
                display: 'flex',
                alignItems: 'center',
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  height: 4,
                  borderRadius: 9999,
                  background: 'rgba(255, 255, 255, 0.14)',
                  overflow: 'hidden',
                  pointerEvents: 'none',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${effectiveVolume}%`,
                    background: isMuted ? 'rgba(255, 255, 255, 0.25)' : ORANGE,
                    borderRadius: 9999,
                  }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={effectiveVolume}
                onChange={handleVolume}
                aria-label="Volume"
                style={{
                  position: 'relative',
                  width: '100%',
                  height: 14,
                  margin: 0,
                  opacity: 0,
                  cursor: 'pointer',
                }}
              />
            </div>
          )}
        </div>

        {!isMobile && (
          <button
            type="button"
            onClick={handleToggleAutoplay}
            aria-pressed={autoplay}
            title={autoplay ? 'Smart Autoplay Active · follows related tracks' : 'Smart Autoplay Paused'}
            className="orbit-dock-autoplay-btn orbit-dock-hide-mobile shrink-0"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 10px',
              borderRadius: 9999,
              flexShrink: 0,
              fontSize: 11,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              border: autoplay
                ? '1px solid rgba(255, 90, 0, 0.55)'
                : '1px solid rgba(255, 255, 255, 0.12)',
              background: autoplay ? 'rgba(255, 90, 0, 0.14)' : 'rgba(255, 255, 255, 0.04)',
              color: autoplay ? '#FFBA94' : 'rgba(203, 213, 225, 0.72)',
              boxShadow: autoplay ? '0 0 12px rgba(255, 90, 0, 0.2)' : 'none',
            }}
          >
            <Sparkles size={12} color={autoplay ? ORANGE : 'rgba(148, 163, 184, 0.6)'} style={{ flexShrink: 0 }} />
            <span>{autoplay ? 'Smart Autoplay Active' : 'Autoplay Off'}</span>
          </button>
        )}

        <button
          type="button"
          data-eq-toggle="true"
          onClick={() => setEqOpen((prev) => !prev)}
          title="Spatial 7-Band Equalizer"
          aria-label="Toggle Spatial Equalizer"
          aria-pressed={eqOpen}
          className="orbit-dock-btn shrink-0"
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            border: eqOpen ? `1px solid ${ORANGE}` : '1px solid rgba(255, 255, 255, 0.1)',
            background: eqOpen ? 'rgba(255, 90, 0, 0.16)' : 'rgba(255, 255, 255, 0.04)',
            color: eqOpen ? ORANGE : '#E2E8F0',
            cursor: 'pointer',
          }}
        >
          <SlidersHorizontal size={14} />
        </button>

        <button
          type="button"
          onClick={handlePopout}
          title={isPopoutOpen ? 'Close mini player' : 'Pop out mini player'}
          aria-label="Toggle mini player popout"
          aria-pressed={isPopoutOpen}
          className="orbit-dock-btn orbit-dock-popout-btn shrink-0"
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            border: isPopoutOpen
              ? `1px solid ${ORANGE}`
              : '1px solid rgba(255, 255, 255, 0.1)',
            background: isPopoutOpen ? 'rgba(255, 90, 0, 0.16)' : 'rgba(255, 255, 255, 0.04)',
            color: isPopoutOpen ? ORANGE : '#E2E8F0',
            cursor: 'pointer',
          }}
        >
          <PictureInPicture2 size={15} />
        </button>
      </div>
      <MediaOrbitEqPanel
        isOpen={eqOpen}
        onClose={() => setEqOpen(false)}
        anchorStyle={{ top: 'auto', bottom: isMobile ? 140 : 96, right: 20 }}
      />
    </div>
  );
}
