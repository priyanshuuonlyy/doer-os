import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Heart,
  MoreHorizontal,
  PictureInPicture2,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import { useBackgroundAudio } from './BackgroundAudioProvider.jsx';
import MediaOrbitCanvas from './MediaOrbitCanvas.jsx';
import MediaOrbitRing from './MediaOrbitRing.jsx';
import MediaOrbitSidebar from './MediaOrbitSidebar.jsx';
import MediaOrbitEqPanel from './MediaOrbitEqPanel.jsx';
import { MediaOrbitMiniScope, MediaOrbitRibbonBackdrop } from './MediaOrbitHud.jsx';
import { useAudioReactiveFrame } from '../hooks/useAudioReactiveFrame.js';
import { extractAmbientTint, getGenreTintSync } from '../services/ambientColor.js';
import {
  MEDIA_ORBIT_CATALOG,
  decodeHtmlEntities,
  getTrackMetadataLine,
  getTrackThumbnail,
} from '../services/mediaOrbitStore.js';
import {
  CURATED_EMBEDDABLE_TRACKS,
  parseYouTubeUrl,
  searchEmbeddableTracks,
} from '../services/youtubeSearchUtil.js';
import {
  identifySongFromAudio,
  recordAudioSnippet,
} from '../services/songIdentifyService.js';

const FLOW_IDLE_MS = 10000;

const SYNTH_METADATA_FALLBACKS = {
  'synth-interstellar-432': {
    genre: 'Ambient',
    bpm: 64,
    frequencyLabel: '432 Hz Binaural',
  },
  'synth-solar-wind': {
    genre: 'Ambient',
    bpm: 68,
    frequencyLabel: '528 Hz Pulsar',
  },
};

function navigateSector(pageId) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('doer:navigate-page', { detail: { pageId } }));
}

function getSpeechCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

function computeRingSize() {
  if (typeof window === 'undefined') return 232;
  const h = window.innerHeight;
  const w = window.innerWidth;
  if (w < 768) return 188;
  if (h >= 940) return 284;
  if (h >= 820) return 256;
  if (h >= 700) return 224;
  return 192;
}

function resolveDisplayTrack(rawTrack) {
  const base = rawTrack && rawTrack.id ? rawTrack : MEDIA_ORBIT_CATALOG[0];
  const catalogMatch =
    MEDIA_ORBIT_CATALOG.find((item) => item.id === base.id) ||
    CURATED_EMBEDDABLE_TRACKS.find((item) => item.id === base.id) ||
    SYNTH_METADATA_FALLBACKS[base.id] ||
    null;

  return {
    ...catalogMatch,
    ...base,
    title: decodeHtmlEntities(base.title || catalogMatch?.title || 'Untitled Track'),
    artist: decodeHtmlEntities(base.artist || base.channelTitle || catalogMatch?.artist || 'Doer Audio'),
    channelTitle: decodeHtmlEntities(base.channelTitle || base.artist || catalogMatch?.channelTitle || 'Doer Audio'),
    genre: base.genre || catalogMatch?.genre || 'Focus',
    bpm: Number(base.bpm) || Number(catalogMatch?.bpm) || 84,
    frequencyLabel: base.frequencyLabel || catalogMatch?.frequencyLabel || '440 Hz',
    coverUrl: getTrackThumbnail(base),
  };
}

function getSourceBadge(source) {
  const key = `${source || ''}`.toLowerCase();
  if (key === 'youtube') return 'YouTube';
  if (key === 'synth') return 'WebAudio';
  if (key === 'mp3') return 'Audio';
  return 'Orbit';
}

export default function YouTubeOrbitWidget({
  identityHandle = 'doer01',
  hyperFocus = false,
  onToggleHyperFocus,
  gestureControlEnabled = false,
}) {
  const globalAudio = useBackgroundAudio();
  const isPlaying = Boolean(globalAudio.isPlaying);
  const currentTime = Number(globalAudio.currentTime) || 0;
  const duration = Number(globalAudio.duration) || 0;
  const activeSource = globalAudio.activeSource || 'synth';
  const embedError = globalAudio.embedError || null;

  const displayTrack = useMemo(
    () => resolveDisplayTrack(globalAudio.currentTrack),
    [globalAudio.currentTrack],
  );

  // Local fallback if parent does not pass onToggleHyperFocus (e.g. mobile shell)
  const [localHyperFocus, setLocalHyperFocus] = useState(false);
  const isHyperFocusOn = typeof onToggleHyperFocus === 'function' ? Boolean(hyperFocus) : localHyperFocus;
  const handleToggleHyperFocus = useCallback(() => {
    if (typeof onToggleHyperFocus === 'function') {
      onToggleHyperFocus();
      return;
    }
    setLocalHyperFocus((prev) => !prev);
  }, [onToggleHyperFocus]);

  // Dynamic ambient color extraction synced to active cover art
  const [ambientTint, setAmbientTint] = useState(() => getGenreTintSync(displayTrack.genre));
  useEffect(() => {
    let cancelled = false;
    const fallback = getGenreTintSync(displayTrack.genre);
    setAmbientTint(fallback);

    extractAmbientTint(displayTrack.coverUrl, displayTrack.genre)
      .then((tint) => {
        if (!cancelled && tint) {
          setAmbientTint(tint);
        }
      })
      .catch(() => {
        if (!cancelled) setAmbientTint(fallback);
      });

    return () => {
      cancelled = true;
    };
  }, [displayTrack.coverUrl, displayTrack.genre]);

  // Responsive Orbit Ring size to prevent any vertical overflow on 16:9 laptops
  const [ringSize, setRingSize] = useState(computeRingSize);
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => setRingSize(computeRingSize());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Flow Mode Idle Dimming: Hyper Focus ON + Playing + 10s idle
  const [isFlowDimmed, setIsFlowDimmed] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined;
    }

    if (!isHyperFocusOn || !isPlaying) {
      setIsFlowDimmed(false);
      document.documentElement.classList.remove('is-flow-dimmed');
      return undefined;
    }

    let idleTimer = window.setTimeout(() => {
      setIsFlowDimmed(true);
    }, FLOW_IDLE_MS);

    const resetIdle = () => {
      setIsFlowDimmed(false);
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        setIsFlowDimmed(true);
      }, FLOW_IDLE_MS);
    };

    const events = ['pointermove', 'keydown', 'pointerdown', 'wheel', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, resetIdle, { passive: true }));

    return () => {
      window.clearTimeout(idleTimer);
      events.forEach((evt) => window.removeEventListener(evt, resetIdle));
      document.documentElement.classList.remove('is-flow-dimmed');
    };
  }, [isHyperFocusOn, isPlaying]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.documentElement.classList.toggle('is-flow-dimmed', isFlowDimmed);
    return () => {
      document.documentElement.classList.remove('is-flow-dimmed');
    };
  }, [isFlowDimmed]);

  // Topbar overflow menu & Spatial EQ popover
  const [menuOpen, setMenuOpen] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [shareToast, setShareToast] = useState('');
  const menuWrapRef = useRef(null);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutside = (e) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  useEffect(() => () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, []);

  const showToast = useCallback((msg) => {
    setShareToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setShareToast(''), 2200);
  }, []);

  const isYoutubeTrack =
    displayTrack.source === 'youtube' && /^[a-zA-Z0-9_-]{11}$/.test(`${displayTrack.id || ''}`);
  const youtubeUrl = isYoutubeTrack ? `https://www.youtube.com/watch?v=${displayTrack.id}` : '';

  const handleShareTrack = useCallback(async () => {
    setMenuOpen(false);
    const shareTarget = youtubeUrl || (typeof window !== 'undefined' ? window.location.href : '');
    if (!shareTarget) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareTarget);
      }
      showToast('Track link copied to clipboard');
    } catch {
      showToast('Ready to share current track');
    }
  }, [showToast, youtubeUrl]);

  const handleOpenYouTube = useCallback(() => {
    setMenuOpen(false);
    if (!youtubeUrl || typeof window === 'undefined') return;
    window.open(youtubeUrl, '_blank', 'noopener,noreferrer');
  }, [youtubeUrl]);

  const handleTogglePopout = useCallback(() => {
    setMenuOpen(false);
    globalAudio.togglePopout?.();
  }, [globalAudio]);

  // Search, Voice Search & Shazam-style Song Identification state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchMsg, setSearchMsg] = useState('');
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [isIdentifying, setIsIdentifying] = useState(false);
  const [identifySecondsLeft, setIdentifySecondsLeft] = useState(0);
  const searchInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const identifyAbortRef = useRef(null);

  useEffect(() => () => {
    recognitionRef.current?.stop?.();
    identifyAbortRef.current?.abort?.();
  }, []);

  const handlePlayTrack = useCallback(
    (track) => {
      if (!track?.id) return;
      globalAudio.clearEmbedError?.();
      globalAudio.playTrack?.({
        ...track,
        artist: track.artist || track.channelTitle || 'Doer Audio',
        channelTitle: track.channelTitle || track.artist || 'Doer Audio',
        coverUrl: getTrackThumbnail(track),
        source: track.source || 'youtube',
        genre: track.genre || 'Focus',
      });
    },
    [globalAudio],
  );

  const handleSearch = useCallback(
    async (rawQuery) => {
      const trimmed = `${rawQuery ?? searchQuery ?? ''}`.trim();
      if (!trimmed) {
        setSearchMsg('Enter a song, artist, or YouTube URL.');
        return;
      }

      // Direct pasted YouTube URL or 11-char ID
      const parsed = parseYouTubeUrl(trimmed);
      if (parsed.valid && parsed.id) {
        const directTrack = {
          id: parsed.id,
          title: `YouTube Stream · ${parsed.id}`,
          artist: 'Direct YouTube Link',
          channelTitle: 'YouTube',
          coverUrl: `https://i.ytimg.com/vi/${parsed.id}/mqdefault.jpg`,
          thumbnail: `https://i.ytimg.com/vi/${parsed.id}/mqdefault.jpg`,
          source: 'youtube',
          genre: 'Focus',
          bpm: 84,
          frequencyLabel: 'Direct Stream',
        };
        setSearchResults([directTrack]);
        setSearchMsg('Playing pasted YouTube link');
        handlePlayTrack(directTrack);
        return;
      }

      setIsSearching(true);
      setSearchMsg('Searching embeddable orbit tracks…');
      try {
        const result = await searchEmbeddableTracks(trimmed, { mode: 'music', limit: 12 });
        const items = Array.isArray(result?.items) ? result.items : [];
        setSearchResults(items);
        setSearchMsg(
          result?.message ||
            (items.length > 0
              ? `${items.length} tracks for "${trimmed}"`
              : `No embeddable tracks found for "${trimmed}".`),
        );
      } catch (err) {
        setSearchResults([]);
        setSearchMsg(`Search unavailable: ${err?.message || 'Try again'}`);
      } finally {
        setIsSearching(false);
      }
    },
    [handlePlayTrack, searchQuery],
  );

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
    setSearchResults([]);
    setSearchMsg('');
    setIsSearching(false);
  }, []);

  const handleVoiceSearch = useCallback(() => {
    const Recognition = getSpeechCtor();
    if (!Recognition) {
      setSearchMsg('Voice search requires Chrome or Edge.');
      return;
    }

    if (isVoiceActive && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsVoiceActive(false);
      return;
    }

    recognitionRef.current?.stop?.();
    setIsVoiceActive(true);
    setSearchMsg('Listening…');

    let finalTranscript = '';
    const rec = new Recognition();
    rec.lang = 'en-IN';
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (event) => {
      const combined = Array.from(event.results)
        .map((r) => r[0]?.transcript ?? '')
        .join(' ')
        .trim();
      if (combined) setSearchQuery(combined);

      const finalized = Array.from(event.results)
        .filter((r) => r.isFinal)
        .map((r) => r[0]?.transcript ?? '')
        .join(' ')
        .trim();
      if (finalized) finalTranscript = finalized;
    };

    rec.onerror = () => {
      setIsVoiceActive(false);
      setSearchMsg('Voice error — try again.');
    };

    rec.onend = () => {
      recognitionRef.current = null;
      setIsVoiceActive(false);
      if (finalTranscript) {
        void handleSearch(finalTranscript);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      setIsVoiceActive(false);
      setSearchMsg('Could not start voice search.');
    }
  }, [handleSearch, isVoiceActive]);

  // Curated + live related tracks + personalized feed seamlessly locked to the active song
  const handleIdentifySong = useCallback(async () => {
    if (isIdentifying) {
      identifyAbortRef.current?.abort?.();
      setIsIdentifying(false);
      setIdentifySecondsLeft(0);
      setSearchMsg('Audio identification cancelled.');
      return;
    }

    recognitionRef.current?.stop?.();
    setIsVoiceActive(false);

    const abortController = new AbortController();
    identifyAbortRef.current = abortController;
    setIsIdentifying(true);
    setIdentifySecondsLeft(6);
    setSearchMsg('Listening to nearby music… 6s');

    try {
      const clip = await recordAudioSnippet({
        durationMs: 6000,
        signal: abortController.signal,
        onTick: (sec) => {
          setIdentifySecondsLeft(sec);
          setSearchMsg(sec > 0 ? `Listening to nearby music… ${sec}s` : 'Matching audio fingerprint…');
        },
      });
      setSearchMsg('Matching audio fingerprint…');
      const result = await identifySongFromAudio(clip);

      if (result?.ok && result?.track?.id) {
        const via =
          result.provider === 'gemini-audio'
            ? 'Gemini Audio'
            : result.provider === 'shazamio'
              ? 'ShazamIO'
              : 'Audio Match';
        setSearchResults([result.track]);
        setSearchMsg(`Matched (${via}): ${result.match?.title || result.track.title}${result.match?.artist ? ` — ${result.match.artist}` : ''}`);
        handlePlayTrack(result.track);
      } else if (result?.ok && result?.query) {
        setSearchQuery(result.query);
        setSearchMsg(`Matched "${result.query}" — searching YouTube…`);
        await handleSearch(result.query);
      } else {
        setSearchMsg(result?.message || 'No exact match found. Try speaking the song title with the Mic.');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setSearchMsg(err?.message || 'Could not access microphone for song identification.');
      }
    } finally {
      identifyAbortRef.current = null;
      setIsIdentifying(false);
      setIdentifySecondsLeft(0);
    }
  }, [handlePlayTrack, handleSearch, isIdentifying]);

  const forYouTracks = useMemo(() => {
    const related = Array.isArray(globalAudio.relatedTracks)
      ? globalAudio.relatedTracks.filter(
          (item) => item?.id && item.relatedToId === displayTrack.id,
        )
      : [];
    const smart = Array.isArray(globalAudio.smartPlaylist) ? globalAudio.smartPlaylist : [];
    const recs = Array.isArray(globalAudio.recommendations) ? globalAudio.recommendations : [];
    const seen = new Set();
    const merged = [];

    // Keep currently playing song at top if present, then live related songs, then smart mix & catalog
    for (const track of [displayTrack, ...related, ...recs, ...smart, ...MEDIA_ORBIT_CATALOG, ...CURATED_EMBEDDABLE_TRACKS]) {
      if (!track?.id || seen.has(track.id)) continue;
      seen.add(track.id);
      merged.push(track);
      if (merged.length >= 20) break;
    }
    return merged;
  }, [displayTrack, globalAudio.recommendations, globalAudio.relatedTracks, globalAudio.smartPlaylist]);

  const handleSelectMood = useCallback(
    (moodId) => {
      globalAudio.buildAdaptivePlaylist?.({ mood: moodId });
    },
    [globalAudio],
  );

  const currentLiked = Boolean(globalAudio.isLiked?.(displayTrack.id));
  const metadataLine = getTrackMetadataLine(displayTrack);
  const cleanHandle = `${identityHandle || 'doer01'}`.replace(/^@+/, '') || 'doer01';
  const showSeparateArtist =
    Boolean(displayTrack.artist) &&
    !`${displayTrack.title || ''}`.includes('—') &&
    !`${displayTrack.title || ''}`.toLowerCase().includes(`${displayTrack.artist}`.toLowerCase().slice(0, 8));

  // Zero-rerender 60fps audio reactivity driving the ENTIRE main view via CSS vars + ref
  const cockpitRef = useRef(null);
  const reactiveRef = useAudioReactiveFrame({
    targetRef: cockpitRef,
    analyserNode: globalAudio.analyserNode,
    activeSource,
    isPlaying,
    bpm: displayTrack.bpm || 96,
    seedKey: displayTrack.id || displayTrack.title || 'orbit',
  });

  return (
    <div
      ref={cockpitRef}
      className={`media-orbit-cockpit ${isPlaying ? 'is-audio-playing' : ''} ${isFlowDimmed ? 'is-flow-dimmed' : ''}`}
      style={{ '--orbit-ambient-tint': ambientTint }}
    >
      <div className="media-orbit-ambient-glow" aria-hidden="true" />
      <div className="media-orbit-starfield" aria-hidden="true" />

      {shareToast ? (
        <div className="media-orbit-share-toast" role="status" aria-live="polite">
          {shareToast}
        </div>
      ) : null}

      {/* Main Split Grid: Stage (~65%) + Right Rail (~35%) — sits directly beneath Doer OS main top bar */}
      <div className="media-orbit-grid">
        <section className="media-orbit-stage" aria-label="Now Playing Stage">
          {/* Compact stage corner actions (Spatial EQ + overflow menu — no duplicate nav bar) */}
          <div className="media-orbit-stage-tools">
            <button
              type="button"
              data-eq-toggle="true"
              className="media-orbit-eq-pill"
              aria-expanded={eqOpen}
              aria-haspopup="dialog"
              onClick={() => setEqOpen((prev) => !prev)}
              title="Open 7-Band Spatial Audio Equalizer (Atmos-Inspired)"
              aria-label="Open Spatial Audio Equalizer"
            >
              <span className="media-orbit-eq-bars" aria-hidden="true">
                <i style={{ transform: 'scaleY(var(--react-bar-1, 0.45))' }} />
                <i style={{ transform: 'scaleY(var(--react-bar-2, 0.72))' }} />
                <i style={{ transform: 'scaleY(var(--react-bar-3, 0.55))' }} />
                <i style={{ transform: 'scaleY(var(--react-bar-4, 0.85))' }} />
              </span>
              <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.04em' }}>EQ</span>
            </button>

            <MediaOrbitEqPanel isOpen={eqOpen} onClose={() => setEqOpen(false)} />

            <div className="media-orbit-menu-wrap" ref={menuWrapRef}>
              <button
                type="button"
                className="media-orbit-icon-chip"
                aria-label="More Media Orbit actions"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <MoreHorizontal size={15} />
              </button>

              {menuOpen && (
                <div className="media-orbit-overflow-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="media-orbit-overflow-item"
                    onClick={handleShareTrack}
                  >
                    <Share2 size={14} />
                    <span>Share track link</span>
                  </button>

                  {isYoutubeTrack && (
                    <button
                      type="button"
                      role="menuitem"
                      className="media-orbit-overflow-item"
                      onClick={handleOpenYouTube}
                    >
                      <ExternalLink size={14} />
                      <span>Open on YouTube</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    className="media-orbit-overflow-item"
                    onClick={() => {
                      setMenuOpen(false);
                      globalAudio.buildAdaptivePlaylist?.({ mood: globalAudio.playlistMood });
                    }}
                  >
                    <RefreshCw size={14} className={globalAudio.isBuildingPlaylist ? 'animate-spin' : ''} />
                    <span>Refresh Smart Cosmic Mix</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className={`media-orbit-overflow-item ${globalAudio.isPopoutOpen ? 'is-accent' : ''}`}
                    onClick={handleTogglePopout}
                  >
                    <PictureInPicture2 size={14} />
                    <span>{globalAudio.isPopoutOpen ? 'Close Popout Mini-Player' : 'Open Popout Mini-Player'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
          {/* Flowing cosmic stardust ribbon wave behind the ring & title */}
          <MediaOrbitRibbonBackdrop
            reactiveRef={reactiveRef}
            ambientTint={ambientTint}
            isPlaying={isPlaying}
          />

          {/* Top: Floating Glowing Waveform Visualizer with flanking ribbons */}
          <div className="media-orbit-wave-slot">
            <MediaOrbitCanvas
              track={displayTrack}
              isPlaying={isPlaying}
              currentTime={currentTime}
              duration={duration}
              analyserNode={globalAudio.analyserNode}
              onSeek={(sec) => globalAudio.seekTo?.(sec)}
              activeSource={activeSource}
              accentColor="#FF5A00"
            />
          </div>

          {/* Center: Saturn / Gyroscopic Orbit Ring flanked by live HUD mini-oscilloscopes */}
          <div className="media-orbit-ring-slot">
            <MediaOrbitMiniScope
              reactiveRef={reactiveRef}
              side="left"
              label={displayTrack.frequencyLabel || '432 Hz'}
              isPlaying={isPlaying}
            />
            <MediaOrbitRing
              track={displayTrack}
              isPlaying={isPlaying}
              ambientTint={ambientTint}
              size={ringSize}
              reactiveRef={reactiveRef}
              currentTime={currentTime}
              duration={duration}
              onTogglePlay={() => globalAudio.togglePlay?.()}
            />
            <MediaOrbitMiniScope
              reactiveRef={reactiveRef}
              side="right"
              label={`${displayTrack.bpm || 96} BPM`}
              isPlaying={isPlaying}
            />
          </div>

          {/* Subtle dismissible inline playback error toast (only for YouTube tracks) */}
          {embedError && displayTrack.source === 'youtube' ? (
            <div className="media-orbit-embed-toast" role="alert">
              <AlertCircle size={15} style={{ color: '#FF5A00', flexShrink: 0 }} />
              <span className="media-orbit-embed-toast-text" title={embedError}>
                {embedError}
              </span>
              {isYoutubeTrack && (
                <button
                  type="button"
                  className="media-orbit-embed-toast-btn"
                  onClick={handleOpenYouTube}
                >
                  Open on YouTube
                </button>
              )}
              <button
                type="button"
                className="media-orbit-embed-toast-btn"
                aria-label="Dismiss playback notice"
                onClick={() => globalAudio.clearEmbedError?.()}
              >
                <X size={12} />
              </button>
            </div>
          ) : null}

          {/* Bottom: Centered Editorial Track Typography + Subtle Telemetry Subtitle */}
          <div className="media-orbit-meta-slot media-orbit-meta-centered">
            <div className="media-orbit-meta-copy">
              <h1
                className="media-orbit-title"
                title={showSeparateArtist ? `${displayTrack.title} — ${displayTrack.artist}` : displayTrack.title}
              >
                <span className="media-orbit-title-main">{displayTrack.title}</span>
                {showSeparateArtist ? (
                  <>
                    <span className="media-orbit-title-sep">—</span>
                    <span className="media-orbit-title-artist">{displayTrack.artist}</span>
                  </>
                ) : null}
                <button
                  type="button"
                  className={`media-orbit-inline-heart ${currentLiked ? 'is-liked' : ''}`}
                  onClick={() => globalAudio.toggleLike?.(displayTrack)}
                  aria-label={currentLiked ? 'Remove from liked tracks' : 'Like current track'}
                  aria-pressed={currentLiked}
                >
                  <Heart size={15} fill={currentLiked ? 'currentColor' : 'none'} />
                </button>
              </h1>

              <p className="media-orbit-subtitle">
                {metadataLine || `${displayTrack.genre} • ${displayTrack.bpm} BPM • ${displayTrack.frequencyLabel}`}
                {' • '}
                <span>{isPlaying ? 'AI Synaptic Flow' : getSourceBadge(displayTrack.source)}</span>
              </p>
            </div>
          </div>
        </section>

        {/* 3. Right Rail Frosted Glass Library & Queue Sidebar */}
        <div className="media-orbit-rail">
          <MediaOrbitSidebar
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            searchResults={searchResults}
            isSearching={isSearching}
            searchMsg={searchMsg}
            onSearch={handleSearch}
            onClearSearch={handleClearSearch}
            onVoiceSearch={handleVoiceSearch}
            isVoiceActive={isVoiceActive}
            onIdentifySong={handleIdentifySong}
            isIdentifying={isIdentifying}
            identifySecondsLeft={identifySecondsLeft}
            searchInputRef={searchInputRef}
            forYouTracks={forYouTracks}
            likedTracks={globalAudio.likedTracks || []}
            currentTrack={displayTrack}
            isPlaying={isPlaying}
            onPlayTrack={handlePlayTrack}
            onToggleLike={(track) => globalAudio.toggleLike?.(track)}
            smartMixEnabled={Boolean(globalAudio.smartMixEnabled)}
            onToggleSmartMix={() => globalAudio.toggleSmartMix?.()}
            playlistMood={globalAudio.playlistMood || 'deep-research'}
            onSelectMood={handleSelectMood}
            isBuildingPlaylist={Boolean(globalAudio.isBuildingPlaylist)}
            isLiked={globalAudio.isLiked}
          />
        </div>
      </div>
    </div>
  );
}
