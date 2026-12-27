import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Heart,
  Loader2,
  Mic,
  Pause,
  Play,
  Radio,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  MEDIA_ORBIT_DEFAULT_COVER,
  ORBIT_MOODS,
  decodeHtmlEntities,
  filterOrbitTracks,
  getTrackThumbnail,
} from '../services/mediaOrbitStore.js';

const ORANGE = '#FF5A00';
const ROSE = '#FB7185';

function TrackThumb({ track, isActive, isPlaying }) {
  const [imgSrc, setImgSrc] = useState(() => getTrackThumbnail(track));

  useEffect(() => {
    setImgSrc(getTrackThumbnail(track));
  }, [track]);

  return (
    <div
      className="orbit-sidebar-thumb w-20 aspect-video rounded-lg shrink-0 overflow-hidden relative"
      style={{
        width: 80,
        aspectRatio: '16 / 9',
        borderRadius: 8,
        flexShrink: 0,
        overflow: 'hidden',
        position: 'relative',
        background: 'rgba(18, 22, 34, 0.9)',
        border: isActive ? `1px solid ${ORANGE}` : '1px solid rgba(255, 255, 255, 0.08)',
      }}
    >
      <img
        src={imgSrc}
        alt={track?.title || 'Track artwork'}
        loading="lazy"
        onLoad={(e) => {
          // YouTube serves a 120x90 grey "•••" placeholder for deleted/404 thumbnails
          if (e.currentTarget.naturalWidth > 0 && e.currentTarget.naturalWidth <= 120 && imgSrc !== MEDIA_ORBIT_DEFAULT_COVER) {
            setImgSrc(MEDIA_ORBIT_DEFAULT_COVER);
          }
        }}
        onError={() => {
          if (imgSrc !== MEDIA_ORBIT_DEFAULT_COVER) {
            setImgSrc(MEDIA_ORBIT_DEFAULT_COVER);
          }
        }}
        className="w-full h-full object-cover"
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
      />
      <div
        className={`orbit-sidebar-thumb-overlay ${isActive ? 'is-active' : ''}`}
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: isActive ? 'rgba(10, 12, 18, 0.56)' : 'rgba(10, 12, 18, 0.42)',
          opacity: isActive ? 1 : undefined,
          transition: 'opacity 150ms ease',
        }}
      >
        <span
          className="shrink-0"
          style={{
            width: 26,
            height: 26,
            borderRadius: '9999px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            background: isActive ? ORANGE : 'rgba(255, 255, 255, 0.16)',
            color: '#FFFFFF',
            backdropFilter: 'blur(6px)',
            boxShadow: isActive ? '0 0 12px rgba(255, 90, 0, 0.55)' : 'none',
          }}
        >
          {isActive && isPlaying ? (
            <Pause size={12} fill="currentColor" />
          ) : (
            <Play size={12} fill="currentColor" style={{ transform: 'translateX(0.5px)' }} />
          )}
        </span>
      </div>
    </div>
  );
}

function OrbitSidebarTrackRow({
  track,
  isCurrent,
  isPlaying,
  isRelatedToCurrent = false,
  liked,
  onSelect,
  onToggleLike,
}) {
  const [hovered, setHovered] = useState(false);
  const title = decodeHtmlEntities(track?.title || 'Untitled Track');
  const artist = decodeHtmlEntities(track?.artist || track?.channelTitle || 'Doer Audio');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect?.();
        }
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`orbit-sidebar-row flex items-center gap-3 p-2 rounded-xl border transition-all cursor-pointer ${
        isCurrent
          ? 'bg-white/10 border-[#FF5A00]/50'
          : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20'
      }`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: 8,
        borderRadius: 12,
        cursor: 'pointer',
        minWidth: 0,
        background: isCurrent
          ? 'rgba(255, 90, 0, 0.12)'
          : hovered
            ? 'rgba(255, 255, 255, 0.08)'
            : 'rgba(255, 255, 255, 0.035)',
        border: isCurrent
          ? '1px solid rgba(255, 90, 0, 0.45)'
          : hovered
            ? '1px solid rgba(255, 255, 255, 0.18)'
            : '1px solid rgba(255, 255, 255, 0.07)',
        transition: 'background 160ms ease, border-color 160ms ease',
      }}
    >
      <TrackThumb track={track} isActive={isCurrent} isPlaying={isPlaying} />

      <div
        className="min-w-0 flex-1"
        style={{
          minWidth: 0,
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          overflow: 'hidden',
        }}
      >
        <div
          className="truncate text-sm font-medium"
          title={title}
          style={{
            fontSize: 13,
            fontWeight: 600,
            lineHeight: 1.25,
            color: isCurrent ? ORANGE : '#F8FAFC',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {title}
        </div>
        <div
          className="truncate text-xs"
          title={artist}
          style={{
            fontSize: 11.5,
            lineHeight: 1.25,
            color: 'rgba(203, 213, 225, 0.72)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {artist}
        </div>
        {(track?.genre || isRelatedToCurrent) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
            {track?.genre && (
              <span
                className="shrink-0"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '1px 7px',
                  borderRadius: 9999,
                  fontSize: 10,
                  fontWeight: 600,
                  letterSpacing: '0.02em',
                  flexShrink: 0,
                  background: isCurrent ? 'rgba(255, 90, 0, 0.18)' : 'rgba(255, 255, 255, 0.07)',
                  border: isCurrent
                    ? '1px solid rgba(255, 90, 0, 0.35)'
                    : '1px solid rgba(255, 255, 255, 0.1)',
                  color: isCurrent ? '#FFBA94' : 'rgba(226, 232, 240, 0.78)',
                }}
              >
                {track.genre}
              </span>
            )}
            {isRelatedToCurrent && !isCurrent && (
              <span
                className="shrink-0"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '1px 6px',
                  borderRadius: 9999,
                  fontSize: 9.5,
                  fontWeight: 600,
                  flexShrink: 0,
                  background: 'rgba(255, 90, 0, 0.12)',
                  border: '1px solid rgba(255, 90, 0, 0.3)',
                  color: '#FFBA94',
                }}
              >
                Related
              </span>
            )}
          </div>
        )}
      </div>

      <div
        className="orbit-sidebar-row-actions flex items-center gap-1 shrink-0"
        style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}
      >
        <button
          type="button"
          title={liked ? 'Remove from liked' : 'Like track'}
          aria-label={liked ? `Unlike ${title}` : `Like ${title}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleLike?.(track);
          }}
          className="orbit-sidebar-icon-btn shrink-0"
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            border: liked
              ? '1px solid rgba(251, 113, 133, 0.4)'
              : '1px solid rgba(255, 255, 255, 0.08)',
            background: liked ? 'rgba(251, 113, 133, 0.14)' : 'rgba(255, 255, 255, 0.04)',
            color: liked ? ROSE : 'rgba(226, 232, 240, 0.78)',
            cursor: 'pointer',
          }}
        >
          <Heart size={14} fill={liked ? ROSE : 'none'} />
        </button>
      </div>
    </div>
  );
}

export default function MediaOrbitSidebar({
  searchQuery = '',
  setSearchQuery,
  searchResults = [],
  isSearching = false,
  searchMsg = '',
  onSearch,
  onClearSearch,
  onVoiceSearch,
  isVoiceActive = false,
  onIdentifySong,
  isIdentifying = false,
  identifySecondsLeft = 0,
  searchInputRef,
  forYouTracks = [],
  likedTracks = [],
  currentTrack = null,
  isPlaying = false,
  onPlayTrack,
  onToggleLike,
  smartMixEnabled = true,
  onToggleSmartMix,
  playlistMood = 'deep-research',
  onSelectMood,
  isBuildingPlaylist = false,
  isLiked,
  className = '',
}) {
  const [activeTab, setActiveTab] = useState('forYou'); // 'forYou' | 'liked'
  const [viewingSearch, setViewingSearch] = useState(false);
  const localInputRef = useRef(null);
  const resolvedInputRef = searchInputRef || localInputRef;

  const hasSearchResults = Array.isArray(searchResults) && searchResults.length > 0;

  useEffect(() => {
    if (isSearching || hasSearchResults) {
      setViewingSearch(true);
    }
  }, [isSearching, hasSearchResults]);

  useEffect(() => {
    if (!searchQuery?.trim() && !hasSearchResults && !isSearching) {
      setViewingSearch(false);
    }
  }, [searchQuery, hasSearchResults, isSearching]);

  // Global Cmd+K / Ctrl+K focus shortcut
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === 'k') {
        const el = resolvedInputRef.current;
        if (el) {
          e.preventDefault();
          el.focus();
          el.select?.();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [resolvedInputRef]);

  const checkIsLiked = (track) => {
    if (!track) return false;
    if (typeof isLiked === 'function') {
      return Boolean(isLiked(track.id));
    }
    return Array.isArray(likedTracks) && likedTracks.some((t) => t?.id === track.id);
  };

  const filteredForYou = useMemo(
    () => (viewingSearch ? forYouTracks : filterOrbitTracks(forYouTracks, searchQuery)),
    [forYouTracks, searchQuery, viewingSearch],
  );

  const visibleTracks = useMemo(() => {
    if (viewingSearch) return searchResults;
    if (activeTab === 'liked') return likedTracks;
    return filteredForYou;
  }, [activeTab, filteredForYou, likedTracks, searchResults, viewingSearch]);

  const relatedCount = useMemo(
    () =>
      filteredForYou.filter(
        (t) => t?.isRelated && t.relatedToId === currentTrack?.id && t.id !== currentTrack?.id,
      ).length,
    [currentTrack?.id, filteredForYou],
  );

  const tabs = [
    { id: 'forYou', label: 'For You', count: Array.isArray(forYouTracks) ? forYouTracks.length : 0 },
    { id: 'liked', label: 'Liked', count: Array.isArray(likedTracks) ? likedTracks.length : 0 },
  ];

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = `${searchQuery ?? ''}`.trim();
    if (!trimmed) return;
    setViewingSearch(true);
    onSearch?.(trimmed);
  };

  const handleClear = () => {
    setViewingSearch(false);
    if (typeof onClearSearch === 'function') {
      onClearSearch();
    } else {
      setSearchQuery?.('');
    }
  };

  return (
    <aside
      className={`orbit-sidebar h-full flex flex-col min-h-0 min-w-0 overflow-hidden backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        minWidth: 0,
        overflow: 'hidden',
        background: 'rgba(6, 8, 16, 0.20)',
        backdropFilter: 'blur(14px) saturate(135%)',
        WebkitBackdropFilter: 'blur(14px) saturate(135%)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: 20,
        padding: 14,
        gap: 12,
      }}
      aria-label="Media Orbit Library and Related Suggestions"
    >
      {/* 1. Compact Cmd+K Search Input */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0, minWidth: 0 }}>
        <form
          onSubmit={handleSubmit}
          className="orbit-sidebar-search flex items-center gap-2 rounded-xl bg-white/5 border border-white/10 px-2.5 py-2"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            minWidth: 0,
            padding: '7px 10px',
            borderRadius: 12,
            background: 'rgba(255, 255, 255, 0.05)',
            border: isVoiceActive
              ? `1px solid ${ORANGE}`
              : '1px solid rgba(255, 255, 255, 0.1)',
            boxShadow: isVoiceActive ? '0 0 14px rgba(255, 90, 0, 0.25)' : 'none',
          }}
        >
          {isSearching ? (
            <Loader2
              size={15}
              className="shrink-0 animate-spin"
              style={{ flexShrink: 0, color: ORANGE }}
            />
          ) : (
            <Search
              size={15}
              className="shrink-0"
              style={{ flexShrink: 0, color: 'rgba(148, 163, 184, 0.85)' }}
            />
          )}

          <input
            ref={resolvedInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery?.(e.target.value)}
            placeholder="Search songs, artists, albums..."
            aria-label="Search songs, artists, albums"
            className="min-w-0 flex-1 bg-transparent outline-none text-sm text-white placeholder-slate-400"
            style={{
              minWidth: 0,
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#F8FAFC',
              fontSize: 12.5,
              padding: '2px 0',
            }}
          />

          {searchQuery ? (
            <button
              type="button"
              onClick={handleClear}
              title="Clear search"
              aria-label="Clear search"
              className="shrink-0"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 22,
                height: 22,
                borderRadius: 6,
                border: 'none',
                background: 'rgba(255, 255, 255, 0.08)',
                color: '#E2E8F0',
                flexShrink: 0,
                cursor: 'pointer',
              }}
            >
              <X size={12} />
            </button>
          ) : (
            <kbd
              className="shrink-0"
              style={{
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: '0.02em',
                padding: '2px 6px',
                borderRadius: 6,
                flexShrink: 0,
                color: 'rgba(203, 213, 225, 0.72)',
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                fontFamily: 'inherit',
              }}
            >
              ⌘K
            </kbd>
          )}

          {typeof onVoiceSearch === 'function' && (
            <button
              type="button"
              onClick={onVoiceSearch}
              title={isVoiceActive ? 'Listening...' : 'Voice search'}
              aria-label="Voice search"
              className="shrink-0"
              style={{
                width: 26,
                height: 26,
                borderRadius: 8,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                border: isVoiceActive
                  ? `1px solid ${ORANGE}`
                  : '1px solid rgba(255, 255, 255, 0.1)',
                background: isVoiceActive ? ORANGE : 'rgba(255, 255, 255, 0.05)',
                color: '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              <Mic size={13} />
            </button>
          )}

          {typeof onIdentifySong === 'function' && (
            <button
              type="button"
              onClick={onIdentifySong}
              title={isIdentifying ? 'Stop listening' : 'Identify playing song (Shazam-style)'}
              aria-label={isIdentifying ? 'Stop song identification' : 'Identify playing song'}
              aria-pressed={isIdentifying}
              className="shrink-0"
              style={{
                height: 26,
                minWidth: 26,
                padding: isIdentifying ? '0 7px' : 0,
                borderRadius: 8,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                flexShrink: 0,
                border: isIdentifying
                  ? `1px solid ${ORANGE}`
                  : '1px solid rgba(255, 130, 62, 0.32)',
                background: isIdentifying ? ORANGE : 'rgba(255, 90, 0, 0.14)',
                color: '#FFFFFF',
                boxShadow: isIdentifying ? '0 0 14px rgba(255, 90, 0, 0.6)' : 'none',
                fontSize: 10,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Radio size={13} className={isIdentifying ? 'animate-pulse' : ''} />
              {isIdentifying && identifySecondsLeft > 0 ? <span>{identifySecondsLeft}s</span> : null}
            </button>
          )}
        </form>

        {(searchMsg || viewingSearch) && (
          <div
            className="flex items-center justify-between gap-2"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '0 2px',
              minWidth: 0,
            }}
          >
            <span
              className="min-w-0 flex-1 truncate"
              style={{
                minWidth: 0,
                flex: 1,
                fontSize: 11,
                color: isVoiceActive ? ORANGE : 'rgba(148, 163, 184, 0.85)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {searchMsg || `${searchResults.length} search results`}
            </span>
            {viewingSearch && (
              <button
                type="button"
                onClick={handleClear}
                className="shrink-0"
                style={{
                  flexShrink: 0,
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  fontSize: 11,
                  fontWeight: 600,
                  color: ORANGE,
                  cursor: 'pointer',
                }}
              >
                Back to list
              </button>
            )}
          </div>
        )}
      </div>

      {/* 2. Tab Strip */}
      <div
        role="tablist"
        aria-label="Library tabs"
        className="orbit-sidebar-tabs flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10 shrink-0"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: 4,
          borderRadius: 12,
          flexShrink: 0,
          background: 'rgba(255, 255, 255, 0.04)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        {tabs.map((tab) => {
          const isActive = !viewingSearch && activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setViewingSearch(false);
                setActiveTab(tab.id);
              }}
              className="orbit-sidebar-tab min-w-0 flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all"
              style={{
                minWidth: 0,
                flex: 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                padding: '6px 8px',
                borderRadius: 9,
                fontSize: 11.5,
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                border: isActive
                  ? '1px solid rgba(255, 90, 0, 0.65)'
                  : '1px solid transparent',
                background: isActive ? ORANGE : 'transparent',
                color: isActive ? '#FFFFFF' : 'rgba(203, 213, 225, 0.78)',
                boxShadow: isActive ? '0 0 14px rgba(255, 90, 0, 0.35)' : 'none',
                transition: 'all 150ms ease',
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{tab.label}</span>
              <span
                className="shrink-0"
                style={{
                  flexShrink: 0,
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '0 5px',
                  borderRadius: 9999,
                  background: isActive ? 'rgba(0, 0, 0, 0.24)' : 'rgba(255, 255, 255, 0.08)',
                  color: isActive ? '#FFFFFF' : 'rgba(226, 232, 240, 0.72)',
                }}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. Smart Cosmic Mix Toggle + Mood Chip Strip (For You active) */}
      {!viewingSearch && activeTab === 'forYou' && (
        <div
          className="orbit-sidebar-smart-mix flex flex-col gap-2 shrink-0"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            flexShrink: 0,
            minWidth: 0,
          }}
        >
          <div
            className="flex items-center gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 10px',
              borderRadius: 12,
              minWidth: 0,
              background: smartMixEnabled
                ? 'rgba(255, 90, 0, 0.08)'
                : 'rgba(255, 255, 255, 0.035)',
              border: smartMixEnabled
                ? '1px solid rgba(255, 90, 0, 0.28)'
                : '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <Sparkles
              size={14}
              className="shrink-0"
              style={{
                flexShrink: 0,
                color: smartMixEnabled ? ORANGE : 'rgba(148, 163, 184, 0.75)',
              }}
            />
            <div className="min-w-0 flex-1" style={{ minWidth: 0, flex: 1 }}>
              <div
                className="truncate text-xs font-semibold text-white"
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: '#F8FAFC',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                Smart Cosmic Mix
              </div>
              {isBuildingPlaylist && (
                <div style={{ fontSize: 10, color: ORANGE, lineHeight: 1.2 }}>
                  Tuning adaptive orbit…
                </div>
              )}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(smartMixEnabled)}
              aria-label="Toggle Smart Cosmic Mix"
              onClick={() => onToggleSmartMix?.()}
              className="shrink-0"
              style={{
                position: 'relative',
                width: 38,
                height: 20,
                borderRadius: 9999,
                padding: 2,
                border: smartMixEnabled
                  ? `1px solid ${ORANGE}`
                  : '1px solid rgba(255, 255, 255, 0.16)',
                background: smartMixEnabled ? ORANGE : 'rgba(255, 255, 255, 0.1)',
                flexShrink: 0,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                transition: 'background 160ms ease, border-color 160ms ease',
              }}
            >
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: '9999px',
                  background: '#FFFFFF',
                  transform: smartMixEnabled ? 'translateX(18px)' : 'translateX(0px)',
                  transition: 'transform 160ms ease',
                  boxShadow: '0 1px 4px rgba(0, 0, 0, 0.35)',
                }}
              />
            </button>
          </div>

          <div
            className="orbit-sidebar-moods flex items-center gap-1.5 overflow-x-auto pb-1"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              overflowX: 'auto',
              paddingBottom: 2,
              minWidth: 0,
              scrollbarWidth: 'none',
            }}
          >
            {ORBIT_MOODS.map((mood) => {
              const active = playlistMood === mood.id;
              return (
                <button
                  key={mood.id}
                  type="button"
                  onClick={() => onSelectMood?.(mood.id)}
                  disabled={isBuildingPlaylist && active}
                  className="shrink-0"
                  style={{
                    flexShrink: 0,
                    padding: '4px 10px',
                    borderRadius: 9999,
                    fontSize: 11,
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    border: active
                      ? `1px solid ${ORANGE}`
                      : '1px solid rgba(255, 255, 255, 0.12)',
                    background: active ? 'rgba(255, 90, 0, 0.18)' : 'rgba(255, 255, 255, 0.04)',
                    color: active ? '#FFBA94' : 'rgba(226, 232, 240, 0.78)',
                    transition: 'all 150ms ease',
                  }}
                >
                  {mood.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Seamless Related Suggestions Indicator */}
      {!viewingSearch && activeTab === 'forYou' && relatedCount > 0 && (
        <div
          className="flex items-center justify-between gap-2 shrink-0"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexShrink: 0,
            padding: '0 2px',
          }}
        >
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 600,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: '#FFBA94',
            }}
          >
            Synced · {relatedCount} Related to Orbit
          </span>
        </div>
      )}

      {/* 4. Scrollable Track List */}
      <div
        className="orbit-sidebar-list flex-1 min-h-0 overflow-y-auto flex flex-col gap-2"
        style={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          paddingRight: 2,
        }}
      >
        {viewingSearch && isSearching ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '28px 16px',
              color: 'rgba(203, 213, 225, 0.78)',
              fontSize: 12.5,
            }}
          >
            <Loader2 size={20} className="animate-spin" style={{ color: ORANGE }} />
            <span>Scanning orbit frequency…</span>
          </div>
        ) : visibleTracks.length === 0 ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              gap: 8,
              padding: '28px 16px',
              borderRadius: 14,
              background: 'rgba(255, 255, 255, 0.025)',
              border: '1px dashed rgba(255, 255, 255, 0.1)',
              color: 'rgba(148, 163, 184, 0.88)',
            }}
          >
            {activeTab === 'liked' && !viewingSearch ? (
              <>
                <Heart size={20} style={{ color: 'rgba(251, 113, 133, 0.55)' }} />
                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#E2E8F0' }}>
                  No liked tracks yet
                </div>
                <div style={{ fontSize: 11.5 }}>
                  Tap the heart on any track to keep it in orbit.
                </div>
              </>
            ) : (
              <>
                <Search size={20} style={{ color: 'rgba(148, 163, 184, 0.55)' }} />
                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#E2E8F0' }}>
                  No matching tracks
                </div>
                <div style={{ fontSize: 11.5 }}>
                  Try a different title, artist, or press Enter to search YouTube.
                </div>
              </>
            )}
          </div>
        ) : (
          visibleTracks.map((track, idx) => {
            const isCurrent = Boolean(currentTrack?.id && track?.id === currentTrack.id);
            const isRelatedToCurrent = Boolean(
              track?.isRelated && track.relatedToId === currentTrack?.id,
            );
            return (
              <OrbitSidebarTrackRow
                key={`${activeTab}-${track?.id || 'track'}-${idx}`}
                track={track}
                isCurrent={isCurrent}
                isPlaying={isPlaying}
                isRelatedToCurrent={isRelatedToCurrent}
                liked={checkIsLiked(track)}
                onSelect={() => onPlayTrack?.(track)}
                onToggleLike={onToggleLike}
              />
            );
          })
        )}
      </div>
    </aside>
  );
}
