import { useEffect, useRef, useState } from 'react';
import { createAresMarsSimulation } from '../modules/aresMarsEngine.js';
import {
  createAresHandFlightController,
  getSavedCameraChoice,
  saveCameraChoice,
  listVideoInputDevices,
} from '../modules/aresHandFlight.js';
import { emitCosmicPulse, getCosmicBus } from '../services/cosmicNeuralBus.js';
import '../aresMars.css';

function AresMarsFlightModule({
  gestureControlEnabled = false,
  onToggleGestureControl,
}) {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const simRef = useRef(null);
  const handCtrlRef = useRef(null);
  const videoRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const gestureControlEnabledRef = useRef(gestureControlEnabled);
  gestureControlEnabledRef.current = gestureControlEnabled;

  const thermalVignetteRef = useRef(null);
  const shieldVignetteRef = useRef(null);
  const proxWarningRef = useRef(null);
  const alertBannerRef = useRef(null);
  const reticleWrapRef = useRef(null);
  const horizonGroupRef = useRef(null);
  const modeBadgeRef = useRef(null);
  const phaseDescRef = useRef(null);
  const camLabelRef = useRef(null);
  const tAltRef = useRef(null);
  const tAglRef = useRef(null);
  const tVelRef = useRef(null);
  const tMachRef = useRef(null);
  const tTempRef = useRef(null);
  const tGloadRef = useRef(null);
  const tDynQRef = useRef(null);
  const tThrRef = useRef(null);
  const barTempRef = useRef(null);
  const barThrRef = useRef(null);
  const scrubRef = useRef(null);
  const scrubLabelRef = useRef(null);
  const controlsHintRef = useRef(null);
  const phaseBtnRefs = useRef([]);

  const isTouchDevice =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth < 820);

  const [paused, setPaused] = useState(false);
  const [autoLoop, setAutoLoop] = useState(true);
  const [audioOn, setAudioOn] = useState(false);
  const [gesturesOn, setGesturesOn] = useState(false);
  const [gestureStatus, setGestureStatus] = useState('OFF');
  const [hudAutoHide, setHudAutoHide] = useState(!isTouchDevice);
  const [hudIdle, setHudIdle] = useState(false);
  const [hoveredPanels, setHoveredPanels] = useState({ mission: false, telemetry: false, bottom: false });
  const [camPicker, setCamPicker] = useState(null);
  const idleTimerRef = useRef(null);
  const camPickerResolveRef = useRef(null);

  const emitFlightKey = (code, pressed) => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new KeyboardEvent(pressed ? 'keydown' : 'keyup', { code }));
  };

  useEffect(() => {
    const handCtrl = createAresHandFlightController({
      videoEl: videoRef.current,
      overlayCanvas: overlayCanvasRef.current,
      onState: (active) => {
        setGesturesOn(active);
      },
      onStatus: (label) => {
        setGestureStatus(label);
      },
      onError: (msg) => {
        setGesturesOn(false);
        setGestureStatus('OFF');
        simRef.current?.showAlert(msg);
      },
    });
    handCtrlRef.current = handCtrl;

    return () => {
      handCtrl.dispose();
      handCtrlRef.current = null;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const controller = createAresMarsSimulation({
      canvas,
      autoLoop: true,
      getHandInput: () => {
        const localHand = handCtrlRef.current?.getLatestInput?.();
        if (localHand?.active) return localHand;
        if (gestureControlEnabledRef.current) return getCosmicBus().hand;
        return null;
      },
      onPhaseChange: (phase) => {
        emitCosmicPulse({
          color: phase === 2 ? '255, 106, 43' : phase === 4 ? '91, 227, 176' : '110, 164, 216',
          kind: `ares-phase-${phase}`,
        });
      },
      onStateChange: (state) => {
        if (typeof state?.paused === 'boolean') setPaused(state.paused);
        if (typeof state?.autoLoop === 'boolean') setAutoLoop(state.autoLoop);
        if (typeof state?.audioOn === 'boolean') setAudioOn(state.audioOn);
      },
      ui: {
        thermalVignette: thermalVignetteRef.current,
        shieldVignette: shieldVignetteRef.current,
        proxWarning: proxWarningRef.current,
        alertBanner: alertBannerRef.current,
        reticleWrap: reticleWrapRef.current,
        horizonGroup: horizonGroupRef.current,
        modeBadge: modeBadgeRef.current,
        phaseDesc: phaseDescRef.current,
        camLabel: camLabelRef.current,
        tAlt: tAltRef.current,
        tAgl: tAglRef.current,
        tVel: tVelRef.current,
        tMach: tMachRef.current,
        tTemp: tTempRef.current,
        tGload: tGloadRef.current,
        tDynQ: tDynQRef.current,
        tThr: tThrRef.current,
        barTemp: barTempRef.current,
        barThr: barThrRef.current,
        timelineScrub: scrubRef.current,
        scrubLabel: scrubLabelRef.current,
        controlsHint: controlsHintRef.current,
        phaseBtns: phaseBtnRefs.current.filter(Boolean),
      },
    });

    simRef.current = controller;

    return () => {
      controller.dispose();
      simRef.current = null;
    };
  }, []);

  useEffect(() => {
    const handleWindowPointerUp = () => {
      simRef.current?.setScrubbing(false);
    };
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerUp);
    return () => {
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
    };
  }, []);

  useEffect(() => {
    const anyHovered = hoveredPanels.mission || hoveredPanels.telemetry || hoveredPanels.bottom;
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }

    if (!hudAutoHide || anyHovered) {
      setHudIdle(false);
      return undefined;
    }

    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = null;
      setHudIdle(true);
    }, 1000);

    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };
  }, [hudAutoHide, hoveredPanels]);

  const setPanelHovered = (panelKey, isHovered) => {
    setHoveredPanels((prev) =>
      prev[panelKey] === isHovered ? prev : { ...prev, [panelKey]: isHovered }
    );
  };

  const resolveCameraPicker = (choice) => {
    const resolve = camPickerResolveRef.current;
    camPickerResolveRef.current = null;
    setCamPicker(null);
    resolve?.(choice);
  };

  const openCameraPickerModal = (devices, initialDeviceId = '') =>
    new Promise((resolve) => {
      if (camPickerResolveRef.current) {
        camPickerResolveRef.current(null);
      }
      const initial =
        devices.find((d) => initialDeviceId && d.deviceId === initialDeviceId) || devices[0] || null;
      camPickerResolveRef.current = resolve;
      setCamPicker({
        devices,
        selectedId: initial?.deviceId || '',
      });
    });

  const handleToggleGestures = async () => {
    const ctrl = handCtrlRef.current;
    if (!ctrl) return;
    if (ctrl.isRunning()) {
      ctrl.stop();
      return;
    }

    let pref = getSavedCameraChoice();
    if (!pref?.chosenOnce) {
      let devices = [];
      try {
        devices = await listVideoInputDevices();
      } catch (err) {
        simRef.current?.showAlert(err?.message || 'CAMERA ACCESS UNAVAILABLE');
        return;
      }
      if (devices.length === 0) {
        simRef.current?.showAlert('NO WEBCAM DETECTED — KEYBOARD FLIGHT REMAINS ACTIVE');
        return;
      }
      const chosen = await openCameraPickerModal(devices);
      if (!chosen) return;
      pref = saveCameraChoice(chosen);
    }

    const active = await ctrl.start({ deviceId: pref?.deviceId || '' });
    if (active && gestureControlEnabled) {
      // Avoid double camera conflict if global gesture cursor is active.
      onToggleGestureControl?.();
    }
  };

  const handleSwitchCamera = async () => {
    const ctrl = handCtrlRef.current;
    if (!ctrl) return;
    try {
      const devices = await listVideoInputDevices();
      if (devices.length === 0) {
        simRef.current?.showAlert('NO WEBCAM DETECTED');
        return;
      }
      const saved = getSavedCameraChoice();
      const chosen = await openCameraPickerModal(devices, saved?.deviceId || '');
      if (!chosen) return;
      saveCameraChoice(chosen);
      await ctrl.switchCamera(chosen.deviceId);
      simRef.current?.showAlert(`CAMERA ACTIVE // ${chosen.label.toUpperCase()}`);
    } catch {
      simRef.current?.showAlert('CAMERA SWITCH FAILED — KEEPING CURRENT INPUT');
    }
  };

  return (
    <div
      className="ares-module-root"
      ref={rootRef}
      aria-label="ARES-4 Mars Orbital Entry and Flight Simulator"
    >
      <canvas className="ares-viewport-canvas" ref={canvasRef} />
      <div className="ares-thermal-vignette" ref={thermalVignetteRef} />
      <div className="ares-shield-vignette" ref={shieldVignetteRef} />
      <div className="ares-prox-warning" ref={proxWarningRef} />
      <div className="ares-alert-banner" ref={alertBannerRef} />

      <div className="ares-reticle-wrap" ref={reticleWrapRef}>
        <svg className="ares-reticle-svg" viewBox="-160 -110 320 220" aria-hidden="true">
          <g ref={horizonGroupRef} stroke="rgba(165, 220, 255, 0.58)" strokeWidth="1.2" fill="none">
            <line x1="-88" y1="0" x2="-26" y2="0" />
            <line x1="26" y1="0" x2="88" y2="0" />
            <line x1="-42" y1="-28" x2="-18" y2="-28" strokeDasharray="4 3" />
            <line x1="18" y1="-28" x2="42" y2="-28" strokeDasharray="4 3" />
            <line x1="-42" y1="28" x2="-18" y2="28" strokeDasharray="4 3" />
            <line x1="18" y1="28" x2="42" y2="28" strokeDasharray="4 3" />
          </g>
          <g stroke="rgba(91, 227, 176, 0.88)" strokeWidth="1.6" fill="none">
            <circle cx="0" cy="0" r="6" />
            <line x1="-18" y1="0" x2="-7" y2="0" />
            <line x1="7" y1="0" x2="18" y2="0" />
            <line x1="0" y1="-13" x2="0" y2="-7" />
          </g>
        </svg>
      </div>

      <div className={`ares-hud ${hudAutoHide && hudIdle ? 'hud-idle' : ''}`}>
        <div className="ares-hud-top">
          <div
            className={`ares-mission-card ${hoveredPanels.mission ? 'hud-hovered' : ''}`}
            onBlur={() => setPanelHovered('mission', false)}
            onFocus={() => setPanelHovered('mission', true)}
            onPointerEnter={() => setPanelHovered('mission', true)}
            onPointerLeave={() => setPanelHovered('mission', false)}
          >
            <div className="ares-mission-header">
              <div className="ares-mission-id">
                <span className="ares-nasa-dot" />
                <span>NASA // ARES-4 ORBITER</span>
              </div>
              <span className="ares-mode-badge" ref={modeBadgeRef}>
                ORBITAL AUTO
              </span>
            </div>
            <div className="ares-phase-rail">
              {[
                { id: 1, label: '1 · Orbit' },
                { id: 2, label: '2 · Plasma' },
                { id: 3, label: '3 · Transit' },
                { id: 4, label: '4 · Solo Cam' },
              ].map((p, idx) => (
                <button
                  key={p.id}
                  className={`ares-phase-btn ${p.id === 1 ? 'active' : ''}`}
                  data-phase={p.id}
                  onClick={() => simRef.current?.jumpToPhase(p.id)}
                  ref={(el) => {
                    phaseBtnRefs.current[idx] = el;
                  }}
                  type="button"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="ares-phase-status">
              <span ref={phaseDescRef}>PHASE 1 · HIGH-ORBIT APPROACH &amp; DE-ORBIT BURN</span>
              <span ref={camLabelRef}>CAM: CHASE</span>
            </div>
          </div>

          <div className="ares-hud-top-right">
            <div
              className={`ares-telemetry-card ${hoveredPanels.telemetry ? 'hud-hovered' : ''}`}
              onBlur={() => setPanelHovered('telemetry', false)}
              onFocus={() => setPanelHovered('telemetry', true)}
              onPointerEnter={() => setPanelHovered('telemetry', true)}
              onPointerLeave={() => setPanelHovered('telemetry', false)}
            >
              <div className="ares-t-cell">
                <span className="ares-t-label">Altitude</span>
                <span className="ares-t-val cool" ref={tAltRef}>120.0 km</span>
              </div>
              <div className="ares-t-cell">
                <span className="ares-t-label">AGL Surface</span>
                <span className="ares-t-val" ref={tAglRef}>119.2 km</span>
              </div>
              <div className="ares-t-cell">
                <span className="ares-t-label">Velocity</span>
                <span className="ares-t-val" ref={tVelRef}>3520 m/s</span>
              </div>
              <div className="ares-t-cell">
                <span className="ares-t-label">Mach</span>
                <span className="ares-t-val cool" ref={tMachRef}>M 15.8</span>
              </div>
              <div className="ares-t-cell">
                <span className="ares-t-label">Hull Temp</span>
                <span className="ares-t-val" ref={tTempRef}>255 K</span>
                <div className="ares-t-bar"><span ref={barTempRef} /></div>
              </div>
              <div className="ares-t-cell">
                <span className="ares-t-label">G-Load</span>
                <span className="ares-t-val" ref={tGloadRef}>0.12 G</span>
              </div>
              <div className="ares-t-cell">
                <span className="ares-t-label">Dyn Press q</span>
                <span className="ares-t-val" ref={tDynQRef}>0.0 kPa</span>
              </div>
              <div className="ares-t-cell">
                <span className="ares-t-label">Throttle</span>
                <span className="ares-t-val" ref={tThrRef}>42%</span>
                <div className="ares-t-bar"><span ref={barThrRef} /></div>
              </div>
            </div>

            <div className={`ares-gesture-pip ${gesturesOn ? 'visible' : ''}`}>
              <video
                className="ares-gesture-video"
                muted
                playsInline
                ref={videoRef}
              />
              <canvas
                className="ares-gesture-canvas"
                height="116"
                ref={overlayCanvasRef}
                width="200"
              />
              <button
                aria-label="Switch system camera"
                className="ares-gesture-cam-switch"
                onClick={handleSwitchCamera}
                title="Switch system camera"
                type="button"
              >
                📷
              </button>
              <span className="ares-gesture-status">{gestureStatus}</span>
            </div>
          </div>
        </div>

        <div
          className={`ares-hud-bottom ${hoveredPanels.bottom ? 'hud-hovered' : ''}`}
          onBlur={() => setPanelHovered('bottom', false)}
          onFocus={() => setPanelHovered('bottom', true)}
          onPointerEnter={() => setPanelHovered('bottom', true)}
          onPointerLeave={() => setPanelHovered('bottom', false)}
        >
          <div className="ares-timeline-bar">
            <button
              className="ares-ctrl-btn"
              onClick={() => simRef.current?.jumpToPhase(1)}
              type="button"
            >
              ↺ Replay Orbit (R)
            </button>
            <button
              className={`ares-ctrl-btn ${autoLoop ? 'active' : ''}`}
              onClick={() => {
                const next = simRef.current?.setAutoLoop(!autoLoop);
                setAutoLoop(Boolean(next));
              }}
              type="button"
            >
              {autoLoop ? '⟳ Loop: ON' : '⟳ Loop: OFF'}
            </button>
            <button
              className="ares-ctrl-btn"
              onClick={() => {
                const nextPaused = simRef.current?.togglePause();
                setPaused(Boolean(nextPaused));
              }}
              type="button"
            >
              {paused ? '▶ Resume' : '❚❚ Pause'}
            </button>
            <button
              className="ares-ctrl-btn"
              onClick={() => simRef.current?.cycleCamera()}
              type="button"
            >
              ◎ Cam (C)
            </button>
            <button
              className={`ares-ctrl-btn ${audioOn ? 'active' : ''}`}
              onClick={() => {
                const nextAudio = simRef.current?.toggleAudio();
                setAudioOn(Boolean(nextAudio));
              }}
              type="button"
            >
              {audioOn ? '♪ Audio: On' : '♪ Audio: Off'}
            </button>
            <button
              className={`ares-ctrl-btn ${gesturesOn ? 'gesture-on' : ''}`}
              onClick={handleToggleGestures}
              type="button"
            >
              {gesturesOn ? '✋ Gestures: ON' : '✋ Gestures: OFF'}
            </button>
            <button
              className={`ares-ctrl-btn ${!hudAutoHide ? 'active' : ''}`}
              onClick={() => {
                setHudAutoHide((prev) => {
                  const next = !prev;
                  if (!next) setHudIdle(false);
                  return next;
                });
              }}
              type="button"
            >
              {hudAutoHide ? 'HUD: Auto' : 'HUD: Pinned'}
            </button>
            <a
              className="ares-ctrl-btn"
              href="./ares4-mars-entry.html"
              rel="noopener noreferrer"
              target="_blank"
            >
              ↗ Fullscreen Host
            </a>
            <div className="ares-scrub-wrap">
              <input
                aria-label="Entry timeline scrub"
                defaultValue="0"
                max="100"
                min="0"
                onChange={(e) => simRef.current?.scrubToProgress(parseFloat(e.target.value))}
                onPointerCancel={() => simRef.current?.setScrubbing(false)}
                onPointerDown={() => simRef.current?.setScrubbing(true)}
                onPointerUp={() => simRef.current?.setScrubbing(false)}
                ref={scrubRef}
                step="0.1"
                type="range"
              />
              <span className="ares-scrub-label" ref={scrubLabelRef}>T+00.0s</span>
            </div>
          </div>

          <div className="ares-controls-hint" ref={controlsHintRef}>
            {isTouchDevice
              ? 'Touch Pad: Pitch / Yaw · Hold Boost / Brake · Tap Cam or Gestures'
              : 'W/S Pitch · A/D Roll · Q/E Yaw · Shift/Ctrl Throttle · Space Boost / Airbrake · C Camera · R Reset Orbit · Pinch Boost / Fist Brake'}
          </div>

          {isTouchDevice && (
            <div className="ares-touch-flight-pad" aria-label="Touch flight controls">
              <div className="ares-touch-dpad">
                {[
                  { label: '↑', code: 'KeyW', title: 'Pitch Up' },
                  { label: '←', code: 'KeyA', title: 'Roll Left' },
                  { label: '↓', code: 'KeyS', title: 'Pitch Down' },
                  { label: '→', code: 'KeyD', title: 'Roll Right' },
                ].map((btn) => (
                  <button
                    key={btn.code}
                    aria-label={btn.title}
                    className="ares-touch-btn"
                    onPointerCancel={() => emitFlightKey(btn.code, false)}
                    onPointerDown={(e) => { e.preventDefault(); emitFlightKey(btn.code, true); }}
                    onPointerLeave={() => emitFlightKey(btn.code, false)}
                    onPointerUp={() => emitFlightKey(btn.code, false)}
                    type="button"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
              <div className="ares-touch-throttle">
                <button
                  className="ares-touch-btn ares-touch-btn-boost"
                  onPointerCancel={() => emitFlightKey('ShiftLeft', false)}
                  onPointerDown={(e) => { e.preventDefault(); emitFlightKey('ShiftLeft', true); }}
                  onPointerLeave={() => emitFlightKey('ShiftLeft', false)}
                  onPointerUp={() => emitFlightKey('ShiftLeft', false)}
                  type="button"
                >
                  ⚡ Boost
                </button>
                <button
                  className="ares-touch-btn ares-touch-btn-brake"
                  onPointerCancel={() => emitFlightKey('Space', false)}
                  onPointerDown={(e) => { e.preventDefault(); emitFlightKey('Space', true); }}
                  onPointerLeave={() => emitFlightKey('Space', false)}
                  onPointerUp={() => emitFlightKey('Space', false)}
                  type="button"
                >
                  🛑 Brake
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {camPicker ? (
        <div
          aria-labelledby="aresCamPickerTitle"
          aria-modal="true"
          className="ares-cam-picker-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) resolveCameraPicker(null);
          }}
          role="dialog"
        >
          <div className="ares-cam-picker-card">
            <div className="ares-cam-picker-title" id="aresCamPickerTitle">
              SELECT TRACKING CAMERA
            </div>
            <div className="ares-cam-picker-sub">
              Choose your system camera for MediaPipe hand flight control (asked once and saved automatically).
            </div>
            <div className="ares-cam-picker-list">
              {camPicker.devices.map((dev, idx) => {
                const isSelected = (camPicker.selectedId || camPicker.devices[0]?.deviceId) === dev.deviceId;
                return (
                  <button
                    className={`ares-cam-picker-option ${isSelected ? 'selected' : ''}`}
                    key={dev.deviceId || `cam-${idx}`}
                    onClick={() => setCamPicker((prev) => ({ ...prev, selectedId: dev.deviceId }))}
                    onDoubleClick={() => resolveCameraPicker(dev)}
                    type="button"
                  >
                    <span>{dev.label}</span>
                    <span>{isSelected ? 'SELECTED' : 'SELECT'}</span>
                  </button>
                );
              })}
            </div>
            <div className="ares-cam-picker-actions">
              <button
                className="ares-ctrl-btn"
                onClick={() => resolveCameraPicker(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="ares-ctrl-btn active"
                onClick={() => {
                  const chosen =
                    camPicker.devices.find((d) => d.deviceId === camPicker.selectedId) ||
                    camPicker.devices[0] ||
                    null;
                  resolveCameraPicker(chosen);
                }}
                type="button"
              >
                Use Selected Camera
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default AresMarsFlightModule;
