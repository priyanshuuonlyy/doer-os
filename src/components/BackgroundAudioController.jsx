import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useBackgroundAudio, CURATED_MP3S } from './BackgroundAudioProvider.jsx';
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
  Music,
  History,
  Sparkles,
  X,
  GripVertical,
  Heart,
  Smartphone,
  Check
} from 'lucide-react';

export default function BackgroundAudioController() {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    history,
    recommendations,
    likedIds,
    isLeader,
    syncMessage,
    togglePlay,
    seekTo,
    changeVolume,
    toggleMute,
    playTrack,
    playNext,
    playPrevious,
    toggleLike,
    setSyncMessage
  } = useBackgroundAudio();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('ambient'); // 'ambient' | 'history' | 'recommendations'
  const [showSyncBadge, setShowSyncBadge] = useState(false);
  const [viewport, setViewport] = useState(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1280, height: 800 },
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isMobileViewport = viewport.width < 768;

  // Show a brief sync banner when other tabs sync up
  useEffect(() => {
    if (syncMessage) {
      setShowSyncBadge(true);
      const timer = setTimeout(() => {
        setShowSyncBadge(false);
        setSyncMessage(null);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [syncMessage, setSyncMessage]);

  const formatTime = (secs) => {
    if (isNaN(secs)) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleSeekChange = (e) => {
    seekTo(parseFloat(e.target.value));
  };

  const handleVolumeChange = (e) => {
    changeVolume(parseInt(e.target.value, 10));
  };

  // Convert raw playedAt timestamp to a readable relative time
  const formatTimeAgo = (timestamp) => {
    if (!timestamp) return '';
    const diffMs = Date.now() - timestamp;
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return new Date(timestamp).toLocaleDateString();
  };

  return (
    <>
      {/* ── 1. Mini Sync Notification Banner ── */}
      <AnimatePresence>
        {showSyncBadge && (
          <motion.div
            className="audio-notification"
            initial={{ opacity: 0, y: 30, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          >
            <span className="audio-notification-indicator" />
            <span>{syncMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── 2. Floating Launcher Bubble ── */}
      <div
        className={`audio-launcher ${isOpen ? 'active' : ''} ${isPlaying ? 'playing' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        title="Atmospheric Sound System"
        role="button"
      >
        <div className="mini-visualizer">
          <span className="mini-bar mini-bar-1" />
          <span className="mini-bar mini-bar-2" />
          <span className="mini-bar mini-bar-3" />
          <span className="mini-bar mini-bar-4" />
        </div>
      </div>

      {/* ── 3. Main Glassmorphic Control Deck ── */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            drag={!isMobileViewport}
            dragConstraints={{
              left: -Math.max(0, viewport.width - 420),
              right: 0,
              top: -Math.max(0, viewport.height - 480),
              bottom: 0,
            }}
            dragElastic={0.08}
            dragMomentum={false}
            className={`audio-deck ${isPlaying ? 'playing' : ''}`}
            initial={{ opacity: 0, y: 40, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.92 }}
            transition={{ type: 'spring', damping: 28, stiffness: 220 }}
          >
            {/* Header Drag Handle */}
            <div className="audio-deck-header">
              <div className="audio-deck-title">
                <GripVertical size={14} />
                <Music size={14} />
                <span>Ambient OS Audio</span>
              </div>
              <div className="audio-deck-controls-top">
                {!isLeader && (
                  <span className="tab-sync-indicator" title="Currently syncing state from another tab">
                    Synced Tab
                  </span>
                )}
                <button
                  className="deck-close-btn"
                  onClick={() => setIsOpen(false)}
                  type="button"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Tab Controllers */}
            <div className="audio-deck-tabs">
              <button
                className={`audio-tab-btn ${activeTab === 'ambient' ? 'active' : ''}`}
                onClick={() => setActiveTab('ambient')}
                type="button"
              >
                Ambient Focus
              </button>
              <button
                className={`audio-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
                onClick={() => setActiveTab('history')}
                type="button"
              >
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                  <History size={11} /> History ({history.length})
                </span>
              </button>
              <button
                className={`audio-tab-btn ${activeTab === 'recommendations' ? 'active' : ''}`}
                onClick={() => setActiveTab('recommendations')}
                type="button"
              >
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                  <Sparkles size={11} /> For You
                </span>
              </button>
            </div>

            {/* Scrollable Feed List */}
            <div className="audio-deck-content">
              {/* Tab A: Curated Ambient MP3s */}
              {activeTab === 'ambient' && (
                CURATED_MP3S.map((track) => (
                  <div
                    key={track.id}
                    className={`track-row ${currentTrack?.id === track.id ? 'active' : ''}`}
                    onClick={() => playTrack(track)}
                  >
                    <div className="track-row-art">
                      <img src={track.coverUrl} alt={track.title} />
                    </div>
                    <div className="track-row-info">
                      <div className="track-row-title">{track.title}</div>
                      <div className="track-row-artist">{track.artist}</div>
                    </div>
                    <div className="track-row-meta">
                      <span className="track-genre-badge">{track.genre}</span>
                      <button
                        className="row-action-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleLike(track);
                        }}
                        type="button"
                      >
                        <Heart
                          size={13}
                          fill={likedIds.includes(track.id) ? 'var(--audio-red)' : 'none'}
                          color={likedIds.includes(track.id) ? 'var(--audio-red)' : 'currentColor'}
                        />
                      </button>
                    </div>
                  </div>
                ))
              )}

              {/* Tab B: Play History */}
              {activeTab === 'history' && (
                history.length === 0 ? (
                  <div className="empty-state">
                    <History size={20} style={{ opacity: 0.4, marginBottom: '8px' }} />
                    <p>No recently played songs yet.</p>
                  </div>
                ) : (
                  history.map((track, idx) => (
                    <div
                      key={`${track.id}-${idx}`}
                      className={`track-row ${currentTrack?.id === track.id ? 'active' : ''}`}
                      onClick={() => playTrack(track)}
                    >
                      <div className="track-row-art">
                        {track.coverUrl ? (
                          <img src={track.coverUrl} alt={track.title} />
                        ) : (
                          <Music size={14} />
                        )}
                      </div>
                      <div className="track-row-info">
                        <div className="track-row-title">{track.title}</div>
                        <div className="track-row-artist">
                          {track.artist || 'YouTube Stream'} · <span style={{ opacity: 0.7 }}>{formatTimeAgo(track.playedAt)}</span>
                        </div>
                      </div>
                      <div className="track-row-meta">
                        {track.genre && <span className="track-genre-badge">{track.genre}</span>}
                        <button
                          className="row-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleLike(track);
                          }}
                          type="button"
                        >
                          <Heart
                            size={13}
                            fill={likedIds.includes(track.id) ? 'var(--audio-red)' : 'none'}
                            color={likedIds.includes(track.id) ? 'var(--audio-red)' : 'currentColor'}
                          />
                        </button>
                      </div>
                    </div>
                  ))
                )
              )}

              {/* Tab C: Recommendations Engine */}
              {activeTab === 'recommendations' && (
                recommendations.length === 0 ? (
                  <div className="empty-state">
                    <Sparkles size={20} style={{ opacity: 0.4, marginBottom: '8px' }} />
                    <p>Play some songs to activate the recommendations engine!</p>
                  </div>
                ) : (
                  recommendations.map((track) => (
                    <div
                      key={track.id}
                      className={`track-row ${currentTrack?.id === track.id ? 'active' : ''}`}
                      onClick={() => playTrack(track)}
                    >
                      <div className="track-row-art">
                        <img src={track.coverUrl} alt={track.title} />
                      </div>
                      <div className="track-row-info">
                        <div className="track-row-title">{track.title}</div>
                        <div className="track-row-artist">{track.artist}</div>
                      </div>
                      <div className="track-row-meta">
                        <span className="track-genre-badge" style={{ borderColor: 'var(--audio-accent)', color: 'var(--audio-accent)' }}>
                          ★ For You
                        </span>
                        <button
                          className="row-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleLike(track);
                          }}
                          type="button"
                        >
                          <Heart
                            size={13}
                            fill={likedIds.includes(track.id) ? 'var(--audio-red)' : 'none'}
                            color={likedIds.includes(track.id) ? 'var(--audio-red)' : 'currentColor'}
                          />
                        </button>
                      </div>
                    </div>
                  ))
                )
              )}
            </div>

            {/* Visualizer Beat-Reactive Bars */}
            <div className="visualizer-overlay">
              <span className="visual-bar visual-bar-1" />
              <span className="visual-bar visual-bar-2" />
              <span className="visual-bar visual-bar-3" />
              <span className="visual-bar visual-bar-4" />
              <span className="visual-bar visual-bar-5" />
              <span className="visual-bar visual-bar-6" />
              <span className="visual-bar visual-bar-7" />
              <span className="visual-bar visual-bar-8" />
              <span className="visual-bar visual-bar-9" />
              <span className="visual-bar visual-bar-10" />
              <span className="visual-bar visual-bar-11" />
              <span className="visual-bar visual-bar-12" />
            </div>

            {/* Now Playing Panel & Transport Controls */}
            <div className="now-playing-panel">
              {currentTrack ? (
                <>
                  <div className="now-playing-info">
                    <div className="now-playing-art-wrap">
                      {currentTrack.coverUrl ? (
                        <img src={currentTrack.coverUrl} alt={currentTrack.title} className="now-playing-art" />
                      ) : (
                        <div className="now-playing-art" style={{ background: '#1a1a24', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Music size={20} />
                        </div>
                      )}
                      {isPlaying && <div className="now-playing-glow" />}
                    </div>
                    <div className="now-playing-text">
                      <div className="now-playing-title-scroll" title={currentTrack.title}>
                        {currentTrack.title}
                      </div>
                      <div className="now-playing-artist">
                        {currentTrack.artist || 'YouTube Media Engine'}
                      </div>
                    </div>
                    <div>
                      <button
                        className="control-btn"
                        onClick={() => toggleLike(currentTrack)}
                        type="button"
                        style={{ padding: '8px' }}
                      >
                        <Heart
                          size={16}
                          fill={likedIds.includes(currentTrack.id) ? 'var(--audio-red)' : 'none'}
                          color={likedIds.includes(currentTrack.id) ? 'var(--audio-red)' : 'var(--audio-text-soft)'}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Seeker slider */}
                  <div className="time-seek-container">
                    <input
                      type="range"
                      min={0}
                      max={duration || 100}
                      value={currentTime}
                      onChange={handleSeekChange}
                      className="audio-slider"
                    />
                    <div className="time-row">
                      <span>{formatTime(currentTime)}</span>
                      <span>{formatTime(duration)}</span>
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--audio-text-soft)', padding: '10px 0' }}>
                  No active track selected.
                </div>
              )}

              {/* Transport Toolbar */}
              <div className="audio-controls-panel">
                {/* Volume bar */}
                <div className="extra-controls">
                  <div className="volume-control">
                    <button
                      className="control-btn"
                      onClick={toggleMute}
                      type="button"
                      title={isMuted ? 'Unmute' : 'Mute'}
                    >
                      {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={isMuted ? 0 : volume}
                      onChange={handleVolumeChange}
                      className="audio-slider volume-popover"
                      title={`Volume: ${volume}%`}
                    />
                  </div>
                </div>

                {/* Media play controls */}
                <div className="transport-controls">
                  <button
                    className="control-btn"
                    onClick={playPrevious}
                    type="button"
                    title="Previous Song"
                  >
                    <SkipBack size={16} />
                  </button>
                  <button
                    className="control-btn control-btn-primary"
                    onClick={togglePlay}
                    type="button"
                    title={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" style={{ transform: 'translateX(1px)' }} />}
                  </button>
                  <button
                    className="control-btn"
                    onClick={playNext}
                    type="button"
                    title="Skip Next"
                  >
                    <SkipForward size={16} />
                  </button>
                </div>
              </div>

              {/* Mobile background banner */}
              {currentTrack?.source === 'mp3' ? (
                <div className="mobile-info-pill">
                  <Smartphone size={10} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'middle' }} />
                  <span>Locked background play fully supported! Minimize browser or lock screen.</span>
                </div>
              ) : (
                <div className="mobile-info-pill" style={{ borderColor: 'rgba(255, 94, 126, 0.2)', color: 'var(--audio-text-soft)' }}>
                  <span>YouTube backgrounding is locked by mobile browsers. Switch to Curated Focus MP3s for lock-screen play!</span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
