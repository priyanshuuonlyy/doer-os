import { ARES_CONSTANTS } from './aresMarsContract.js';
import { createDisposablesRegistry } from './aresMarsDisposables.js';
import {
  marsHeightJS,
  createAresPhysicsState,
  clearAllKeys,
  jumpToPhase as jumpPhysicsToPhase,
  scrubToProgress as scrubPhysicsToProgress,
  stepPhysics,
  createTelemetrySnapshot,
} from './aresMarsPhysics.js';
import { createAresMarsVisuals } from './aresMarsVisuals.js';

let simInstanceSeq = 0;

function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

export function createAresMarsSimulation({
  canvas,
  ui = {},
  getHandInput,
  onPhaseChange,
  onStateChange,
  onTelemetry,
  autoLoop = true,
} = {}) {
  const container =
    canvas?.parentElement || (typeof document !== 'undefined' ? document.body : null);
  const disposables = createDisposablesRegistry();
  const visuals = createAresMarsVisuals({ canvas, container, disposables });
  disposables.trackDisposable(() => visuals.dispose?.());

  const sound = {
    ctx: null,
    enabled: false,
    masterGain: null,
    plasmaGain: null,
    plasmaFilter: null,
    noiseSource: null,
    engineOsc: null,
    engineFilter: null,
    engineGain: null,
    init() {
      if (this.ctx || typeof window === 'undefined') return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);

      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 260;
      filter.Q.value = 0.9;

      const pGain = ctx.createGain();
      pGain.gain.value = 0.02;
      noise.connect(filter);
      filter.connect(pGain);
      pGain.connect(master);
      noise.start();

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 64;
      const eFilter = ctx.createBiquadFilter();
      eFilter.type = 'lowpass';
      eFilter.frequency.value = 220;
      const eGain = ctx.createGain();
      eGain.gain.value = 0.06;
      osc.connect(eFilter);
      eFilter.connect(eGain);
      eGain.connect(master);
      osc.start();

      this.ctx = ctx;
      this.masterGain = master;
      this.plasmaGain = pGain;
      this.plasmaFilter = filter;
      this.noiseSource = noise;
      this.engineOsc = osc;
      this.engineFilter = eFilter;
      this.engineGain = eGain;
    },
    toggle() {
      this.init();
      if (!this.ctx) return false;
      this.enabled = !this.enabled;
      if (this.enabled && this.ctx.state === 'suspended') this.ctx.resume();
      this.masterGain.gain.setTargetAtTime(
        this.enabled ? 0.34 : 0.0,
        this.ctx.currentTime,
        0.15
      );
      return this.enabled;
    },
    update(heat, dynQ, throttle) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const rush = clamp(heat * 0.85 + Math.min(1, dynQ / 14000) * 0.45, 0.01, 1.0);
      this.plasmaGain.gain.setTargetAtTime(rush * 0.55, now, 0.08);
      this.plasmaFilter.frequency.setTargetAtTime(140 + rush * 760, now, 0.08);
      this.engineOsc.frequency.setTargetAtTime(48 + throttle * 96, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.02 + throttle * 0.16, now, 0.08);
    },
    playProximityBeep(agl) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(agl < 35 ? 920 : 720, now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.13);
    },
    playImpactThud(vn) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(clamp(130 + vn * 0.4, 110, 240), now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.32);
    },
    dispose() {
      this.enabled = false;
      try {
        this.noiseSource?.stop?.();
      } catch {}
      try {
        this.noiseSource?.disconnect?.();
      } catch {}
      try {
        this.engineOsc?.stop?.();
      } catch {}
      try {
        this.engineOsc?.disconnect?.();
      } catch {}
      try {
        this.plasmaFilter?.disconnect?.();
      } catch {}
      try {
        this.plasmaGain?.disconnect?.();
      } catch {}
      try {
        this.engineFilter?.disconnect?.();
      } catch {}
      try {
        this.engineGain?.disconnect?.();
      } catch {}
      try {
        this.masterGain?.disconnect?.();
      } catch {}
      if (this.ctx && this.ctx.state !== 'closed') {
        this.ctx.close().catch(() => {});
      }
      this.ctx = null;
      this.noiseSource = null;
      this.plasmaFilter = null;
      this.plasmaGain = null;
      this.engineOsc = null;
      this.engineFilter = null;
      this.engineGain = null;
      this.masterGain = null;
    },
  };

  disposables.trackDisposable(() => sound.dispose());

  const sim = createAresPhysicsState({ autoLoop });

  function emitStateChange() {
    onStateChange?.({
      paused: sim.paused,
      autoLoop: sim.autoLoop,
      phase: sim.phase,
      camMode: ARES_CONSTANTS.CAM_MODES[sim.camModeIndex],
      audioOn: sound.enabled,
    });
  }

  function applyAlertDom(msg) {
    if (!ui.alertBanner) return;
    ui.alertBanner.textContent = msg;
    ui.alertBanner.classList.add('show');
  }

  function showAlert(msg) {
    const text = String(msg ?? '');
    sim.alertMessage = text;
    sim.alertTimer = ARES_CONSTANTS.ALERT_DURATION_SEC;
    applyAlertDom(text);
  }

  function handlePhaseChange(phaseNum) {
    onPhaseChange?.(phaseNum);
    emitStateChange();
  }

  function jumpToPhase(phaseNum) {
    jumpPhysicsToPhase(sim, phaseNum, {
      onPhaseChange: handlePhaseChange,
      onAlert: applyAlertDom,
    });
    visuals.resetParticles?.();
  }

  function scrubToProgress(pct) {
    const clamped = clamp(pct, 0, 100);
    scrubPhysicsToProgress(sim, clamped, {
      onPhaseChange: handlePhaseChange,
      onAlert: applyAlertDom,
    });
    if (clamped >= 99.5) {
      visuals.resetParticles?.();
    }
  }

  function setScrubbing(val) {
    sim.isScrubbing = Boolean(val);
  }

  function setAutoLoop(val) {
    sim.autoLoop = Boolean(val);
    sim.soloIdleTimer = 0;
    emitStateChange();
    return sim.autoLoop;
  }

  function togglePause() {
    sim.paused = !sim.paused;
    if (ui.btnPause) {
      ui.btnPause.textContent = sim.paused ? '▶ Resume' : '❚❚ Pause';
    }
    emitStateChange();
    return sim.paused;
  }

  function cycleCamera() {
    sim.camModeIndex = (sim.camModeIndex + 1) % ARES_CONSTANTS.CAM_MODES.length;
    showAlert(`CAMERA VIEW // ${ARES_CONSTANTS.CAM_MODES[sim.camModeIndex]}`);
    emitStateChange();
    return ARES_CONSTANTS.CAM_MODES[sim.camModeIndex];
  }

  function toggleAudio() {
    const enabled = sound.toggle();
    emitStateChange();
    return enabled;
  }

  function syncSize() {
    const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const winH = typeof window !== 'undefined' ? window.innerHeight : 720;
    const w = Math.max(1, container?.clientWidth || winW);
    const h = Math.max(1, container?.clientHeight || winH);
    visuals.syncSize(w, h);
  }

  if (typeof ResizeObserver !== 'undefined' && container) {
    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(container);
    disposables.trackResizeObserver(resizeObserver);
  }

  const onKeyDown = (e) => {
    const tag = e.target?.tagName?.toUpperCase?.() || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const code = e.code;
    sim.keys[code] = true;
    if (ARES_CONSTANTS.FLIGHT_KEY_CODES.includes(code)) {
      sim.soloIdleTimer = 0;
    }
    if (code === 'KeyR') {
      jumpToPhase(1);
    } else if (code === 'KeyC') {
      cycleCamera();
    } else if (code === 'KeyP') {
      togglePause();
    } else if (
      sim.phase === 3 &&
      ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE'].includes(code)
    ) {
      sim.manualMode = true;
      sim.phase = 4;
      sim.minContactAgl = Math.max(0, sim.pos.y - marsHeightJS(sim.pos.x, sim.pos.z));
      showAlert('MANUAL FLIGHT AUTHORITY ENGAGED');
      handlePhaseChange(4);
    }
  };

  const onKeyUp = (e) => {
    sim.keys[e.code] = false;
  };

  const onBlur = () => {
    clearAllKeys(sim);
  };

  const onVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      clearAllKeys(sim);
    }
  };

  if (typeof window !== 'undefined') {
    disposables.addEventListener(window, 'resize', syncSize);
    disposables.addEventListener(window, 'keydown', onKeyDown);
    disposables.addEventListener(window, 'keyup', onKeyUp);
    disposables.addEventListener(window, 'blur', onBlur);
    disposables.addEventListener(window, 'pagehide', dispose);
    disposables.addEventListener(window, 'beforeunload', dispose);
  }
  if (typeof document !== 'undefined') {
    disposables.addEventListener(document, 'visibilitychange', onVisibilityChange);
  }

  function updateHudFromSnapshot(snapshot) {
    if (ui.alertBanner) {
      if (snapshot.alertVisible && snapshot.alertMessage) {
        ui.alertBanner.textContent = snapshot.alertMessage;
        ui.alertBanner.classList.add('show');
      } else {
        ui.alertBanner.classList.remove('show');
      }
    }

    if (ui.tAlt) {
      ui.tAlt.textContent =
        snapshot.altitude >= 10000
          ? `${(snapshot.altitude / 1000).toFixed(1)} km`
          : `${(snapshot.altitude / 1000).toFixed(2)} km`;
    }
    if (ui.tAgl) {
      ui.tAgl.textContent =
        snapshot.agl >= 1000
          ? `${(snapshot.agl / 1000).toFixed(2)} km`
          : `${Math.round(snapshot.agl)} m`;
    }
    if (ui.tVel) ui.tVel.textContent = `${Math.round(snapshot.speed)} m/s`;
    if (ui.tMach) ui.tMach.textContent = `M ${snapshot.mach.toFixed(1)}`;
    if (ui.tTemp) {
      ui.tTemp.textContent = `${Math.round(snapshot.hullTemp)} K`;
      ui.tTemp.className = `ares-t-val ${
        snapshot.hullTemp > 1300 ? 'hot' : snapshot.hullTemp > 750 ? 'warm' : ''
      }`;
    }
    if (ui.tGload) ui.tGload.textContent = `${snapshot.gLoad.toFixed(2)} G`;
    if (ui.tDynQ) ui.tDynQ.textContent = `${(snapshot.dynQ / 1000).toFixed(1)} kPa`;
    if (ui.tThr) ui.tThr.textContent = `${Math.round(snapshot.throttle * 100)}%`;

    if (ui.barTemp) {
      ui.barTemp.style.width = `${clamp((snapshot.hullTemp - 240) / 1950, 0, 1) * 100}%`;
    }
    if (ui.barThr) {
      ui.barThr.style.width = `${clamp(snapshot.throttle, 0, 1) * 100}%`;
    }
    if (ui.thermalVignette) {
      ui.thermalVignette.style.opacity = `${clamp(snapshot.heat * 0.92, 0, 0.92)}`;
    }
    if (ui.shieldVignette) {
      ui.shieldVignette.style.opacity = `${clamp(snapshot.shieldFlash * 0.88, 0, 0.88)}`;
    }

    if (ui.proxWarning) {
      if (snapshot.proxState === 'breach') {
        ui.proxWarning.textContent = '✕ HULL BREACH · EMERGENCY CANYON RESET ✕';
        ui.proxWarning.className = 'ares-prox-warning active breach';
      } else if (snapshot.proxState === 'recovery') {
        ui.proxWarning.textContent = `⚡ OBSTACLE AVOIDANCE · AUTO-RECOVERY (${Math.round(snapshot.agl)}m) ⚡`;
        ui.proxWarning.className = 'ares-prox-warning active recovery';
      } else if (snapshot.proxState === 'proximity') {
        ui.proxWarning.textContent = `▲ TERRAIN PROXIMITY · PULL UP (${Math.round(snapshot.agl)}m) ▲`;
        ui.proxWarning.className = 'ares-prox-warning active';
      } else {
        ui.proxWarning.className = 'ares-prox-warning';
      }
    }

    if (ui.phaseDesc) ui.phaseDesc.textContent = snapshot.phaseDescription;
    if (ui.camLabel) ui.camLabel.textContent = `CAM: ${snapshot.camMode}`;
    if (ui.btnPause) {
      ui.btnPause.textContent = snapshot.paused ? '▶ Resume' : '❚❚ Pause';
    }

    ui.phaseBtns?.forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.phase) === snapshot.phase);
    });

    if (ui.modeBadge) {
      ui.modeBadge.textContent = snapshot.modeBadge.text;
      ui.modeBadge.className = snapshot.modeBadge.variant
        ? `ares-mode-badge ${snapshot.modeBadge.variant}`
        : 'ares-mode-badge';
    }

    if (ui.reticleWrap) {
      ui.reticleWrap.classList.toggle('visible', snapshot.phase === 4);
    }
    if (ui.horizonGroup && snapshot.phase === 4) {
      const pitchPx = clamp(snapshot.pitchDeg * 2.2, -55, 55);
      ui.horizonGroup.setAttribute(
        'transform',
        `rotate(${snapshot.rollDeg.toFixed(1)}) translate(0 ${pitchPx.toFixed(1)})`
      );
    }

    if (ui.timelineScrub && !snapshot.isScrubbing) {
      ui.timelineScrub.value = snapshot.scrubPct.toFixed(1);
    }
    if (ui.scrubLabel) {
      ui.scrubLabel.textContent = snapshot.scrubLabel;
    }

    if (ui.controlsHint) {
      ui.controlsHint.textContent =
        `W/S Pitch · A/D Roll · Q/E Yaw · Shift/Ctrl Throttle · Space ${snapshot.spaceMode} · C Camera (${snapshot.camMode}) · R Reset Orbit · Pinch Boost / Fist Brake`;
    }
  }

  let disposed = false;

  const getTelemetrySnapshot = () => createTelemetrySnapshot(sim);
  const getDiagnostics = () => ({
    disposed,
    disposables: disposables.getStats(),
    resetEpoch: sim.resetEpoch,
  });

  const simId = `ares_${Date.now()}_${++simInstanceSeq}`;
  let lifecycleEntry = null;
  if (typeof window !== 'undefined') {
    if (!Array.isArray(window.__ARES_LIFECYCLE_LOG__)) {
      window.__ARES_LIFECYCLE_LOG__ = [];
    }
    lifecycleEntry = {
      id: simId,
      mountedAt: Date.now(),
      disposedAt: null,
      disposedStats: null,
    };
    window.__ARES_LIFECYCLE_LOG__.push(lifecycleEntry);
    window.__ARES_SIM_DIAG__ = {
      id: simId,
      getDiagnostics,
      getTelemetrySnapshot,
    };
  }

  jumpToPhase(1);
  syncSize();

  const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let lastTs = nowMs();

  const animate = (now) => {
    if (disposed) return;
    disposables.requestAnimationFrame(animate);
    const ts = typeof now === 'number' ? now : nowMs();
    const dt = Math.max(0, Math.min((ts - lastTs) / 1000, 0.05));
    lastTs = ts;

    if (!sim.paused) {
      stepPhysics(sim, dt, {
        getHandInput,
        onPhaseChange: handlePhaseChange,
        onAlert: applyAlertDom,
        onImpact: ({ hitLocalPt, normalVec, impactSpeed }) => {
          visuals.emitImpactSparks?.(hitLocalPt, normalVec, impactSpeed);
          sound.playImpactThud(impactSpeed);
        },
        onProximityBeep: (agl) => {
          sound.playProximityBeep(agl);
        },
      });
      sound.update(sim.heat, sim.dynQ, sim.throttle);
    }

    const snapshot = createTelemetrySnapshot(sim);
    updateHudFromSnapshot(snapshot);
    visuals.render(snapshot, dt);
    onTelemetry?.(snapshot);
  };

  disposables.requestAnimationFrame(animate);

  function dispose() {
    if (disposed) return;
    disposed = true;
    disposables.dispose();
    if (lifecycleEntry) {
      lifecycleEntry.disposedAt = Date.now();
      lifecycleEntry.disposedStats = disposables.getStats();
    }
    if (typeof window !== 'undefined' && window.__ARES_SIM_DIAG__?.id === simId) {
      delete window.__ARES_SIM_DIAG__;
    }
  }

  return {
    jumpToPhase,
    scrubToProgress,
    showAlert,
    setScrubbing,
    setAutoLoop,
    togglePause,
    cycleCamera,
    toggleAudio,
    getTelemetrySnapshot,
    getDiagnostics,
    dispose,
  };
}
