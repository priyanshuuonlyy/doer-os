import AppErrorBoundary from './components/AppErrorBoundary.jsx';
import CursorHalo from './components/CursorHalo.jsx';
import DashboardShell from './components/DashboardShell.jsx';
import RocketLoader from './components/RocketLoader.jsx';
import SpaceTutor from './components/SpaceTutor.jsx';
import { useDashboardRuntime } from './hooks/useDashboardRuntime.js';
import OnboardingPortal from './components/OnboardingPortal.jsx';
import AdminHealthPanel from './components/AdminHealthPanel.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GripVertical, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { useUiIntent } from './hooks/useUiIntent.js';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { useCursorParticles } from './hooks/useCursorParticles.js';
import { useGestureCursor } from './hooks/useGestureCursor.js';
import GestureHud from './components/GestureHud.jsx';
import { DEFAULT_GESTURE_SETTINGS } from './services/gestureControl.js';
import './spatial.css';
import MediaOrbitDock from './components/MediaOrbitDock.jsx';
import MediaOrbitRing from './components/MediaOrbitRing.jsx';
import { useBackgroundAudio } from './components/BackgroundAudioProvider.jsx';
import { extractAmbientTint, getGenreTintSync } from './services/ambientColor.js';
import { MEDIA_ORBIT_CATALOG, getTrackThumbnail } from './services/mediaOrbitStore.js';
import CosmosStarfield from './components/CosmosStarfield.jsx';
import { updateCosmicUi } from './services/cosmicNeuralBus.js';
import './backgroundAudio.css';
import './mediaOrbit.css';

const POPOUT_POS_KEY = 'doer-float-pos';

function readPopoutPos() {
  if (typeof window === 'undefined') return { x: 24, y: 84 };
  try {
    const raw = window.localStorage.getItem(POPOUT_POS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Number.isFinite(parsed?.x) && Number.isFinite(parsed?.y)) {
        return { x: parsed.x, y: parsed.y };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return { x: 24, y: 84 };
}

function MediaOrbitPopout({ onNavigateMedia }) {
  const audio = useBackgroundAudio();
  const isOpen = Boolean(audio?.isPopoutOpen);
  const track = audio?.currentTrack || MEDIA_ORBIT_CATALOG[0];
  const isPlaying = Boolean(audio?.isPlaying);
  const coverUrl = getTrackThumbnail(track);
  const genre = track?.genre || 'Focus';

  const [pos, setPos] = useState(readPopoutPos);
  const [dragging, setDragging] = useState(false);
  const [tint, setTint] = useState(() => getGenreTintSync(genre));
  const cardRef = useRef(null);
  const dragOffsetRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    const fallback = getGenreTintSync(genre);
    setTint(fallback);
    extractAmbientTint(coverUrl, genre)
      .then((next) => {
        if (!cancelled && next) setTint(next);
      })
      .catch(() => {
        if (!cancelled) setTint(fallback);
      });
    return () => {
      cancelled = true;
    };
  }, [coverUrl, genre, isOpen]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return undefined;
    const clampPos = () => {
      const w = cardRef.current?.offsetWidth || 244;
      const h = cardRef.current?.offsetHeight || 260;
      setPos((prev) => {
        const nextX = Math.max(12, Math.min(Math.max(12, window.innerWidth - w - 12), prev.x));
        const nextY = Math.max(12, Math.min(Math.max(12, window.innerHeight - h - 12), prev.y));
        return nextX === prev.x && nextY === prev.y ? prev : { x: nextX, y: nextY };
      });
    };
    clampPos();
    window.addEventListener('resize', clampPos);
    return () => window.removeEventListener('resize', clampPos);
  }, [isOpen]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(POPOUT_POS_KEY, JSON.stringify(pos));
    } catch {
      // Ignore storage errors
    }
  }, [pos]);

  useEffect(() => {
    if (!dragging || typeof window === 'undefined') return undefined;
    const onMove = (e) => {
      const w = cardRef.current?.offsetWidth || 244;
      const h = cardRef.current?.offsetHeight || 260;
      const x = Math.max(12, Math.min(Math.max(12, window.innerWidth - w - 12), e.clientX - dragOffsetRef.current.x));
      const y = Math.max(12, Math.min(Math.max(12, window.innerHeight - h - 12), e.clientY - dragOffsetRef.current.y));
      setPos({ x, y });
    };
    const onUp = () => setDragging(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragging]);

  if (!isOpen) return null;

  const handleDragStart = (e) => {
    const rect = cardRef.current?.getBoundingClientRect();
    dragOffsetRef.current = {
      x: e.clientX - (rect?.left ?? 0),
      y: e.clientY - (rect?.top ?? 0),
    };
    setDragging(true);
    e.preventDefault();
  };

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-label="Media Orbit Mini Player"
      className={`media-orbit-popout ${dragging ? 'is-dragging' : ''}`}
      style={{ left: pos.x, top: pos.y }}
    >
      <div className="media-orbit-popout-head">
        <div className="media-orbit-popout-drag" onPointerDown={handleDragStart}>
          <GripVertical size={13} />
          <span>Orbit Mini</span>
        </div>
        <button
          type="button"
          className="media-orbit-popout-close"
          aria-label="Close mini player"
          onClick={() => audio?.setIsPopoutOpen?.(false)}
        >
          <X size={12} />
        </button>
      </div>

      <MediaOrbitRing
        track={track}
        isPlaying={isPlaying}
        ambientTint={tint}
        size={120}
        onTogglePlay={() => audio?.togglePlay?.()}
      />

      <button
        type="button"
        className="media-orbit-popout-meta"
        onClick={onNavigateMedia}
        title="Open Media Orbit"
      >
        <span className="media-orbit-popout-title">{track?.title || 'Cosmic Audio Deck'}</span>
        <span className="media-orbit-popout-artist">
          {track?.artist || track?.channelTitle || 'Doer Audio'}
        </span>
      </button>

      <div className="media-orbit-popout-controls">
        <button
          type="button"
          className="media-orbit-popout-btn"
          aria-label="Previous track"
          onClick={() => audio?.playPrevious?.()}
        >
          <SkipBack size={14} />
        </button>
        <button
          type="button"
          className="media-orbit-popout-btn is-primary"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          onClick={() => audio?.togglePlay?.()}
        >
          {isPlaying ? (
            <Pause size={16} fill="currentColor" />
          ) : (
            <Play size={16} fill="currentColor" style={{ transform: 'translateX(1px)' }} />
          )}
        </button>
        <button
          type="button"
          className="media-orbit-popout-btn"
          aria-label="Next track"
          onClick={() => audio?.playNext?.()}
        >
          <SkipForward size={14} />
        </button>
      </div>
    </div>
  );
}

const GESTURE_SETTINGS_KEY = 'doer_gesture_settings';

const SECTOR_TELEMETRY_LABELS = {
  chat: 'CORE · CHAT',
  home: 'SECTOR 1 · HOME',
  voice: 'SECTOR 2 · VOICE',
  run: 'SECTOR 3 · RUN',
  apps: 'SECTOR 4 · APPS',
  research: 'SECTOR 5 · RESEARCH',
  media: 'SECTOR 6 · MEDIA',
  pages: 'SECTOR 7 · PAGES',
  gesture: 'SECTOR 8 · GESTURE LAB',
  legal: 'SECTOR 9 · LEGAL',
  mesh: 'SECTOR 10 · CREATOR MESH',
  mars: 'SECTOR 11 · ARES-4 MARS',
  zen: 'SANCTUARY · ZEN SPACE',
};

function readStoredGestureSettings() {
  if (typeof window === 'undefined') {
    return DEFAULT_GESTURE_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(GESTURE_SETTINGS_KEY);
    if (!raw) return DEFAULT_GESTURE_SETTINGS;
    return { ...DEFAULT_GESTURE_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_GESTURE_SETTINGS;
  }
}

function App({ googleAuthEnabled = false }) {
  const spaceModeEnabled = true;  // Space background always on
  const [currentSearch, setCurrentSearch] = useState('');
  const uiIntent = useUiIntent();
  const [gestureCursorEnabled, setGestureCursorEnabled] = useState(false);
  const [gestureControlStatus, setGestureControlStatus] = useState({ state: 'off' });
  const [gestureSettings, setGestureSettings] = useState(readStoredGestureSettings);
  const [zenAmbientPaused, setZenAmbientPaused] = useState(false);
  const [warpTelemetry, setWarpTelemetry] = useState(null);
  const [routeHash, setRouteHash] = useState(
    () => (typeof window !== 'undefined' ? window.location.hash : ''),
  );
  const [routePath, setRoutePath] = useState(
    () => (typeof window !== 'undefined' ? window.location.pathname : '/'),
  );
  const {
    activeService,
    activeServiceId,
    approveTaskPlan,
    assistantLearning,
    authState,
    assistantHub,
    cancelTaskPlan,
    clearAssistantChat,
    closeService,
    connectSource,
    dashboard,
    dismissWidget,
    executeAssistantCommand,
    forceReady,
    getSummary,
    isReady,
    loginWithGoogle,
    loadingState,
    openService,
    clearWebWidget,
    removeVaultEntry,
    resetLocalState,
    ownerClaim,
    saveVaultEntry,
    searchSources,
    serviceVault,
    setWebWidget,
    signOut,
    sourceHub,
    syncSources,
    updateAssistantLearningPreferences,
    webWidgets,
    identity,
    onEstablishIdentity,
    onUpdateIdentity,
    checkIdentityAvailability,
    creatorsList,
    sharedResearches,
    isMeshSyncing,
    onSyncMeshNetwork,
    onShareResearch,
    isFocusTimerActive,
    focusTimeRemaining,
    focusTimerDuration,
    onStartFocusTimer,
    onPauseFocusTimer,
    onResetFocusTimer,
    submitMessageFeedback,
  } = useDashboardRuntime();

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  
  // Layer 1 Physics (Fast, responsive, follows cursor directly)
  const sunX = useSpring(pointerX, { damping: 40, stiffness: 60, mass: 1 });
  const sunY = useSpring(pointerY, { damping: 40, stiffness: 60, mass: 1 });

  // Layer 2 Physics (Heavy, slow, inverse tracking to create immense depth)
  const nebulaX = useSpring(pointerX, { damping: 100, stiffness: 10, mass: 10 });
  const nebulaY = useSpring(pointerY, { damping: 100, stiffness: 10, mass: 10 });

  // Layer 3 Physics (Ultra floaty, subtle drift)
  const dustX = useSpring(pointerX, { damping: 150, stiffness: 5, mass: 20 });
  const dustY = useSpring(pointerY, { damping: 150, stiffness: 5, mass: 20 });
  const galacticX = useTransform(dustX, (v) => v * -0.05);
  const galacticY = useTransform(dustY, (v) => v * -0.05);
  const nebulaOrbBX = useTransform(nebulaX, (v) => v * -0.3);
  const nebulaOrbBY = useTransform(nebulaY, (v) => v * -0.3);
  const dustOrbCX = useTransform(dustX, (v) => v * 0.1);
  const dustOrbCY = useTransform(dustY, (v) => v * 0.1);

  useEffect(() => {
    function handlePointerMove(e) {
      // Calculate origin-based vectors
      const x = (e.clientX - window.innerWidth / 2);
      const y = (e.clientY - window.innerHeight / 2);
      pointerX.set(x);
      pointerY.set(y);
    }
    window.addEventListener('pointermove', handlePointerMove);
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [pointerX, pointerY]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    let prevSector = (window.location.hash || '').replace(/^#\/?/, '').trim().toLowerCase() || null;
    let warpTimeoutId = 0;

    const handleHashChange = () => setRouteHash(window.location.hash);
    const handlePopState = () => {
      setRoutePath(window.location.pathname);
      setRouteHash(window.location.hash);
    };
    const handlePageChange = (event) => {
      const nextId = (event?.detail?.pageId || '').trim().toLowerCase();
      if (nextId) {
        setRouteHash(`#/${nextId}`);
        if (prevSector && prevSector !== nextId) {
          window.clearTimeout(warpTimeoutId);
          if (nextId !== 'zen') {
            setWarpTelemetry({
              from: SECTOR_TELEMETRY_LABELS[prevSector] || prevSector.toUpperCase(),
              to: SECTOR_TELEMETRY_LABELS[nextId] || nextId.toUpperCase(),
            });
            warpTimeoutId = window.setTimeout(() => {
              setWarpTelemetry(null);
            }, 820);
          } else {
            setWarpTelemetry(null);
          }
        }
        prevSector = nextId;
      } else {
        setRouteHash(window.location.hash);
      }
    };
    const handleZenAmbientToggle = (event) => {
      if (typeof event?.detail?.paused === 'boolean') {
        setZenAmbientPaused(event.detail.paused);
      } else {
        setZenAmbientPaused((prev) => !prev);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('doer:page-change', handlePageChange);
    window.addEventListener('doer:zen-ambient-toggle', handleZenAmbientToggle);
    return () => {
      window.clearTimeout(warpTimeoutId);
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('doer:page-change', handlePageChange);
      window.removeEventListener('doer:zen-ambient-toggle', handleZenAmbientToggle);
    };
  }, []);

  // Cursor particle trail — always active
  useCursorParticles({ enabled: true });

  const activeSectorId =
    routeHash.replace(/^#\/?/, '').split(/[?/]/)[0].trim().toLowerCase() || 'chat';
  const isMediaRoute = activeSectorId === 'media';
  const isZenRoute = routeHash.includes('/zen');

  useEffect(() => {
    updateCosmicUi({ sector: activeSectorId });
  }, [activeSectorId]);

  // Camera hand controls stay inactive until explicitly enabled from Home, topbar, or Gesture Lab.
  const disableGestureControl = useCallback((message) => {
    setGestureCursorEnabled(false);
    setGestureControlStatus(message ? { message, state: 'error' } : { state: 'off' });
  }, []);

  const enableGestureControl = useCallback(() => {
    setGestureCursorEnabled(true);
    setGestureControlStatus({ state: 'starting' });
  }, []);

  const toggleGestureControl = useCallback(() => {
    setGestureCursorEnabled((isEnabled) => {
      const nextEnabled = !isEnabled;
      setGestureControlStatus({ state: nextEnabled ? 'starting' : 'off' });
      return nextEnabled;
    });
  }, []);

  const updateGestureSetting = useCallback((key, value) => {
    setGestureSettings((prev) => {
      const next = { ...prev, [key]: value };
      try {
        window.localStorage.setItem(GESTURE_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const resetGestureSettings = useCallback(() => {
    setGestureSettings(DEFAULT_GESTURE_SETTINGS);
    try {
      window.localStorage.setItem(
        GESTURE_SETTINGS_KEY,
        JSON.stringify(DEFAULT_GESTURE_SETTINGS),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    function handleUnlockActivate() {
      enableGestureControl();
    }
    function handleToggleGestureEvent(event) {
      if (typeof event?.detail?.enabled === 'boolean') {
        if (event.detail.enabled) {
          enableGestureControl();
        } else {
          disableGestureControl();
        }
      } else {
        toggleGestureControl();
      }
    }
    window.addEventListener('doer:gesture-cursor-active', handleUnlockActivate);
    window.addEventListener('doer:toggle-gesture', handleToggleGestureEvent);
    return () => {
      window.removeEventListener('doer:gesture-cursor-active', handleUnlockActivate);
      window.removeEventListener('doer:toggle-gesture', handleToggleGestureEvent);
    };
  }, [disableGestureControl, enableGestureControl, toggleGestureControl]);

  const handleGestureAction = useCallback((action, meta = {}) => {
    window.dispatchEvent(
      new CustomEvent('doer:gesture-action', { detail: { action, ...meta } }),
    );
  }, []);

  const gestureRuntime = useGestureCursor({
    enabled: gestureCursorEnabled,
    onAction: handleGestureAction,
    onDisable: disableGestureControl,
    onStatusChange: setGestureControlStatus,
    settings: gestureSettings,
  });

      const isAdminHealthRoute =
        routePath === '/admin-health' ||
        routeHash.replace(/^#\/?/, '').trim().toLowerCase() === 'admin-health';
      const showOnboarding = !isAdminHealthRoute && (!authState.isAuthenticated || !identity);

      return (
        <div className={`app-shell spatial-container bg-cinematic ${isZenRoute ? 'app-shell-zen' : ''} ${isMediaRoute && !showOnboarding && !isAdminHealthRoute ? 'app-shell-media' : ''} ${zenAmbientPaused ? 'cosmos-motion-paused' : ''}`.trim()}>
            {/* ── Viewport-locked NASA Galactic Center & 3D starfield layers ── */}
            <div className="space-backdrop-fixed" aria-hidden="true">
              <motion.div
                className={`cosmos-galactic-photo ${isZenRoute ? 'cosmos-galactic-photo-zen' : ''}`.trim()}
                style={{ x: galacticX, y: galacticY }}
              >
                <img
                  alt=""
                  className="cosmos-galactic-img"
                  decoding="async"
                  loading="eager"
                  src="./assets/nasa-galactic-cosmos.jpg"
                />
              </motion.div>
              <div className="cosmos-vignette-glaze" />
              <div className="cosmic-grid" />
              <div className="starfield starfield-far" />
              <div className="starfield starfield-near" />
              <CosmosStarfield paused={zenAmbientPaused} zenActive={isZenRoute} />
              <div
                className={`cosmos-sector-horizon cosmos-horizon-${activeSectorId}`.trim()}
              />

              {/* ── Parallax nebula orbs ── */}
              <motion.div
                className="ambient-orb ambient-orb-a"
                style={{ x: sunX, y: sunY }}
              />
              <motion.div
                className="ambient-orb ambient-orb-b"
                style={{ x: nebulaOrbBX, y: nebulaOrbBY }}
              />
              <motion.div
                className="ambient-orb ambient-orb-c"
                style={{ x: dustOrbCX, y: dustOrbCY }}
              />
            </div>

            {/* ── Cursor solar halo (portaled to body so it follows cursor everywhere including page bottom) ── */}
            <CursorHalo />

            {warpTelemetry && !showOnboarding ? (
              <div aria-live="polite" className="cosmos-warp-telemetry">
                <span>TRANSITIONING:</span>
                <strong>
                  {warpTelemetry.from} → {warpTelemetry.to}
                </strong>
              </div>
            ) : null}
      
            {/* Persistent Media Orbit dock & popout live inside the authenticated shell below. */}
      
            {isAdminHealthRoute ? (
              <AdminHealthPanel
                onBack={() => {
                  if (typeof window !== 'undefined') {
                    if (window.location.pathname === '/admin-health') {
                      window.history.pushState({}, '', '/');
                      setRoutePath('/');
                    }
                    window.location.hash = '#/chat';
                    setRouteHash('#/chat');
                  }
                }}
              />
            ) : showOnboarding ? (
              <OnboardingPortal
                authState={authState}
                onGoogleLogin={loginWithGoogle}
                onEstablishIdentity={onEstablishIdentity}
                checkIdentityAvailability={checkIdentityAvailability}
              />
            ) : (
              <>
                <AppErrorBoundary onReset={resetLocalState}>
                  <DashboardShell
                    activeService={activeService}
                    activeServiceId={activeServiceId}
                    assistantLearning={assistantLearning}
                    authState={authState}
                    assistantHub={assistantHub}
                    dashboard={dashboard}
                    currentSearch={currentSearch}
                    uiIntent={uiIntent}
                    gestureControlEnabled={gestureCursorEnabled}
                    gestureControlStatus={gestureControlStatus}
                    googleAuthEnabled={googleAuthEnabled}
                    isReady={isReady}
                    onBroadcastSearch={(query) => setCurrentSearch(query)}
                    onApproveTaskPlan={approveTaskPlan}
                    onCancelTaskPlan={cancelTaskPlan}
                    onClearAssistantChat={clearAssistantChat}
                    onCloseService={closeService}
                    onConnectSource={connectSource}
                    onDismissWidget={dismissWidget}
                    onExecuteAssistantCommand={executeAssistantCommand}
                    onGetSummary={getSummary}
                    onGoogleLogin={loginWithGoogle}
                    onGoogleLogout={signOut}
                    onEnableGestureControl={enableGestureControl}
                    onToggleGestureControl={toggleGestureControl}
                    onOpenService={openService}
                    onClearWebWidget={clearWebWidget}
                    onRemoveVaultEntry={removeVaultEntry}
                    onSaveVaultEntry={saveVaultEntry}
                    onSearchSources={searchSources}
                    onSetWebWidget={setWebWidget}
                    onSyncSources={syncSources}
                    ownerClaim={ownerClaim}
                    serviceVault={serviceVault}
                    sourceHub={sourceHub}
                    onUpdateAssistantLearningPreferences={updateAssistantLearningPreferences}
                    webWidgets={webWidgets}
                    onUpdateIdentity={onUpdateIdentity}
                    identity={identity}
                    creatorsList={creatorsList}
                    sharedResearches={sharedResearches}
                    isMeshSyncing={isMeshSyncing}
                    onSyncMeshNetwork={onSyncMeshNetwork}
                    onShareResearch={onShareResearch}
                    isFocusTimerActive={isFocusTimerActive}
                    focusTimeRemaining={focusTimeRemaining}
                    focusTimerDuration={focusTimerDuration}
                    onStartFocusTimer={onStartFocusTimer}
                    onPauseFocusTimer={onPauseFocusTimer}
                    onResetFocusTimer={onResetFocusTimer}
                    onSubmitMessageFeedback={submitMessageFeedback}
                  />
                </AppErrorBoundary>
                
                <MediaOrbitDock
                  activePageId={activeSectorId}
                  onNavigateMedia={() =>
                    window.dispatchEvent(
                      new CustomEvent('doer:navigate-page', { detail: { pageId: 'media' } }),
                    )
                  }
                />
                <MediaOrbitPopout
                  onNavigateMedia={() =>
                    window.dispatchEvent(
                      new CustomEvent('doer:navigate-page', { detail: { pageId: 'media' } }),
                    )
                  }
                />

                <SpaceTutor isReady={isReady} />
                <GestureHud
                  enabled={gestureCursorEnabled}
                  getLandmarks={gestureRuntime.getLandmarks}
                  isPaused={gestureRuntime.isPaused}
                  isSuspended={gestureRuntime.isSuspended}
                  mediaStream={gestureRuntime.mediaStream}
                  subscribeLandmarks={gestureRuntime.subscribeLandmarks}
                  onOpenLab={() =>
                    window.dispatchEvent(
                      new CustomEvent('doer:navigate-page', { detail: { pageId: 'gesture' } }),
                    )
                  }
                  onResetSettings={resetGestureSettings}
                  onStop={() =>
                    gestureCursorEnabled ? disableGestureControl() : enableGestureControl()
                  }
                  onTogglePause={gestureRuntime.togglePause}
                  onUpdateSetting={updateGestureSetting}
                  settings={gestureSettings}
                  status={gestureControlStatus}
                />
              </>
            )}
      
            <RocketLoader
              durationMs={loadingState.durationMs}
              onBypass={forceReady}
              onReset={resetLocalState}
              profile={loadingState.profile}
              progress={loadingState.progress}
              status={loadingState.label}
              visible={!isReady && !showOnboarding && !isAdminHealthRoute}
            />
          </div>
      );
}

export default App;
