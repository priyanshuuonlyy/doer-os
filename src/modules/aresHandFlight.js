import { createHandLandmarker, getCameraErrorMessage } from '../services/gestureVision.js';
import { updateCosmicHand } from '../services/cosmicNeuralBus.js';

export const CAMERA_PREF_KEY = 'ares4_preferred_camera_v1';

let inMemoryCameraPref = null;

export function getSavedCameraChoice() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(CAMERA_PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.chosenOnce) return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return inMemoryCameraPref;
}

export function saveCameraChoice({ deviceId = '', label = '' } = {}) {
  const pref = {
    deviceId: String(deviceId || ''),
    label: String(label || ''),
    chosenOnce: true,
  };
  inMemoryCameraPref = pref;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CAMERA_PREF_KEY, JSON.stringify(pref));
    }
  } catch {
    // Ignore storage write errors
  }
  return pref;
}

export async function listVideoInputDevices() {
  if (!navigator?.mediaDevices?.enumerateDevices) return [];
  let list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  if (list.length === 0 || list.every((d) => !d.label)) {
    try {
      const probe = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      probe.getTracks().forEach((t) => t.stop());
      list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    } catch (probeErr) {
      if (list.length === 0) throw probeErr;
    }
  }
  return list.map((d, idx) => ({
    deviceId: d.deviceId || '',
    label: d.label || `Camera ${idx + 1}`,
  }));
}

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function applyDeadzone(val, dz) {
  if (Math.abs(val) <= dz) return 0;
  const sign = val > 0 ? 1 : -1;
  return sign * clamp((Math.abs(val) - dz) / Math.max(0.05, 1 - dz), 0, 1);
}

function dist2(a, b) {
  return Math.hypot((a?.x || 0) - (b?.x || 0), (a?.y || 0) - (b?.y || 0));
}

/**
 * 1D One-Euro filter for smooth, low-latency, jitter-free 60 FPS attitude mapping.
 */
export class OneEuroFilter1D {
  constructor({ minCutoff = 1.35, beta = 0.045, dCutoff = 1.0 } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  static alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * Math.max(0.01, cutoff));
    return 1 / (1 + tau / Math.max(0.001, dt));
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  filter(value, timestampMs) {
    if (this.xPrev === null || this.tPrev === null) {
      this.xPrev = value;
      this.tPrev = timestampMs;
      return value;
    }
    const dt = Math.max(0.004, Math.min(0.1, (timestampMs - this.tPrev) / 1000));
    const dx = (value - this.xPrev) / dt;
    const aD = OneEuroFilter1D.alpha(this.dCutoff, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;
    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const aX = OneEuroFilter1D.alpha(cutoff, dt);
    const xHat = aX * value + (1 - aX) * this.xPrev;
    this.xPrev = xHat;
    this.dxPrev = dxHat;
    this.tPrev = timestampMs;
    return xHat;
  }
}

export function createFlightGestureState() {
  return {
    pitchFilter: new OneEuroFilter1D({ minCutoff: 1.35, beta: 0.045, dCutoff: 1.0 }),
    rollFilter: new OneEuroFilter1D({ minCutoff: 1.35, beta: 0.045, dCutoff: 1.0 }),
    yawFilter: new OneEuroFilter1D({ minCutoff: 1.35, beta: 0.045, dCutoff: 1.0 }),
    boostActive: false,
    fistFrames: 0,
    airbrakeActive: false,
  };
}

function isFingerExtended(landmarks, tipIdx, pipIdx, mcpIdx, palmSize) {
  const wrist = landmarks[0];
  const tip = landmarks[tipIdx];
  const pip = landmarks[pipIdx];
  if (!wrist || !tip || !pip) return false;
  const wristToPip = dist2(wrist, pip);
  const wristToTip = dist2(wrist, tip);
  if (wristToPip >= 0.02) {
    const radialThresh = Math.max(0.018, palmSize * 0.12);
    const radialExtended = wristToTip > wristToPip + radialThresh;
    const mcp = landmarks[mcpIdx];
    if (mcp && dist2(wrist, mcp) >= 0.02) {
      return radialExtended || (dist2(mcp, tip) > dist2(mcp, pip) * 1.18 && wristToTip > wristToPip);
    }
    return radialExtended;
  }
  return tip.y < pip.y - 0.018;
}

/**
 * Extracts One-Euro-filtered Pitch/Roll/Yaw and hysteresis-gated Boost/Airbrake
 * flight controls from 21 MediaPipe hand landmarks.
 */
export function extractFlightGestureControls(landmarks, state, timestampMs = performance.now()) {
  if (!Array.isArray(landmarks) || landmarks.length < 21) {
    return null;
  }

  const wrist = landmarks[0];
  const indexMcp = landmarks[5];
  const middleMcp = landmarks[9];
  const pinkyMcp = landmarks[17];

  const palmSize = Math.max(dist2(wrist, middleMcp), dist2(indexMcp, pinkyMcp), 0.08);

  const indexExt = isFingerExtended(landmarks, 8, 6, 5, palmSize);
  const middleExt = isFingerExtended(landmarks, 12, 10, 9, palmSize);
  const ringExt = isFingerExtended(landmarks, 16, 14, 13, palmSize);
  const pinkyExt = isFingerExtended(landmarks, 20, 18, 17, palmSize);
  const extendedCount = [indexExt, middleExt, ringExt, pinkyExt].filter(Boolean).length;

  // Palm pitch combines vertical screen elevation and wrist-to-knuckle pitch tilt.
  const palmElev = (0.50 - middleMcp.y) * 2.2;
  const tiltY = clamp(((wrist.y - middleMcp.y) / palmSize - 0.72) * 1.4, -0.5, 0.5);
  const rawPitch = clamp(palmElev * 0.78 + tiltY * 0.45, -1, 1);
  const dzPitch = applyDeadzone(rawPitch, 0.09);

  // Palm roll from mirrored index-MCP to pinky-MCP knuckle line.
  const mirrorDx = (1 - pinkyMcp.x) - (1 - indexMcp.x);
  const dy = pinkyMcp.y - indexMcp.y;
  const rawAngle = Math.atan2(dy, Math.abs(mirrorDx) > 0.02 ? mirrorDx : 0.02 * (mirrorDx >= 0 ? 1 : -1));
  const clampedAngle = clamp(rawAngle / 0.85, -1, 1);
  const dzRoll = applyDeadzone(clampedAngle, 0.12);

  // Horizontal hand position in mirrored camera space maps to rudder yaw.
  const mirrorPalmX = 1 - middleMcp.x;
  const rawYaw = clamp((0.50 - mirrorPalmX) * 2.2, -1, 1);
  const dzYaw = applyDeadzone(rawYaw, 0.14);

  const pitch = clamp(state.pitchFilter.filter(dzPitch, timestampMs), -1, 1);
  const roll = clamp(state.rollFilter.filter(dzRoll, timestampMs), -1, 1);
  const yaw = clamp(state.yawFilter.filter(dzYaw, timestampMs), -1, 1);

  // Pinch hysteresis for BoostThrusterBurn
  const pinchRatio = dist2(landmarks[4], landmarks[8]) / palmSize;
  const nonIndexCurled = !middleExt && !ringExt && !pinkyExt;
  if (state.boostActive) {
    state.boostActive = pinchRatio < 0.42;
  } else {
    state.boostActive = pinchRatio < 0.30 && (nonIndexCurled || pinchRatio < 0.24);
  }
  const boost = state.boostActive;

  // Closed fist with 2-frame debounce for airbrake / retro deceleration
  const fistNow = extendedCount === 0 && !boost;
  state.fistFrames = fistNow ? Math.min(4, state.fistFrames + 1) : Math.max(0, state.fistFrames - 1);
  state.airbrakeActive = state.fistFrames >= 2;
  const airbrake = state.airbrakeActive;

  const gestureLabel = boost
    ? 'BOOST BURN'
    : airbrake
      ? 'AIRBRAKE'
      : Math.abs(roll) > 0.15 || Math.abs(pitch) > 0.15 || Math.abs(yaw) > 0.15
        ? 'FLIGHT ACTIVE'
        : 'LEVEL HOLD';

  return {
    active: true,
    pitch,
    roll,
    yaw,
    boost,
    airbrake,
    pinching: boost,
    pinchRatio,
    normX: -yaw,
    normY: -pitch,
    gestureLabel,
    landmarks,
    updatedAt: Date.now(),
  };
}

/**
 * Draws the 21-point mirrored hand skeleton onto the PiP feedback canvas.
 */
export function drawHandSkeleton(ctx, landmarks, width, height, { boost = false, airbrake = false } = {}) {
  if (!ctx || !width || !height) return;
  ctx.clearRect(0, 0, width, height);
  if (!Array.isArray(landmarks) || landmarks.length < 21) return;

  const strokeColor = boost ? '#ff9c3b' : airbrake ? '#ff5b42' : '#5be3b0';
  const nodeColor = boost ? '#fff0c2' : airbrake ? '#ffd2ca' : '#cfe8ff';

  ctx.lineWidth = 1.8;
  ctx.strokeStyle = strokeColor;
  ctx.beginPath();
  for (let i = 0; i < HAND_CONNECTIONS.length; i++) {
    const [aIdx, bIdx] = HAND_CONNECTIONS[i];
    const a = landmarks[aIdx];
    const b = landmarks[bIdx];
    if (!a || !b) continue;
    ctx.moveTo((1 - a.x) * width, a.y * height);
    ctx.lineTo((1 - b.x) * width, b.y * height);
  }
  ctx.stroke();

  ctx.fillStyle = nodeColor;
  for (let i = 0; i < landmarks.length; i++) {
    const lm = landmarks[i];
    if (!lm) continue;
    const r = i === 4 || i === 8 ? 3.2 : 2.1;
    ctx.beginPath();
    ctx.arc((1 - lm.x) * width, lm.y * height, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Lifecycle controller wrapping webcam capture + MediaPipe HandLandmarker inference (~30Hz)
 * + One-Euro filtering for zero-jank 60 FPS flight control.
 */
export function createAresHandFlightController({
  videoEl,
  overlayCanvas,
  onState,
  onStatus,
  onError,
} = {}) {
  let landmarker = null;
  let stream = null;
  let running = false;
  let starting = false;
  let rafId = 0;
  let lastInferMs = 0;
  let latestInput = { active: false, updatedAt: 0 };
  const gestureState = createFlightGestureState();

  const stop = () => {
    running = false;
    starting = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
    }
    if (overlayCanvas) {
      const ctx = overlayCanvas.getContext('2d');
      ctx?.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    }
    gestureState.pitchFilter.reset();
    gestureState.rollFilter.reset();
    gestureState.yawFilter.reset();
    gestureState.boostActive = false;
    gestureState.airbrakeActive = false;
    gestureState.fistFrames = 0;
    latestInput = { active: false, updatedAt: 0 };
    updateCosmicHand({ active: false, mode: 'no-hand', pinching: false, landmarks: null });
    onState?.(false);
    onStatus?.('OFF');
  };

  const loop = () => {
    if (!running) return;
    rafId = requestAnimationFrame(loop);

    const now = performance.now();
    if (!landmarker || !videoEl || videoEl.readyState < 2) return;
    if (now - lastInferMs < 30) return;
    lastInferMs = now;

    try {
      const res = landmarker.detectForVideo(videoEl, now);
      const landmarks = res?.landmarks?.[0] || null;
      const ctx = overlayCanvas?.getContext?.('2d');
      if (overlayCanvas && ctx) {
        if (overlayCanvas.width !== 200) overlayCanvas.width = 200;
        if (overlayCanvas.height !== 116) overlayCanvas.height = 116;
      }

      if (landmarks) {
        const controls = extractFlightGestureControls(landmarks, gestureState, now);
        latestInput = controls;
        if (ctx) {
          drawHandSkeleton(ctx, landmarks, overlayCanvas.width, overlayCanvas.height, {
            boost: controls.boost,
            airbrake: controls.airbrake,
          });
        }
        updateCosmicHand({
          active: true,
          normX: controls.normX,
          normY: controls.normY,
          pinching: controls.boost,
          mode: controls.boost ? 'pinch-boost' : controls.airbrake ? 'fist-brake' : 'flight',
          landmarks,
        });
        onStatus?.(controls.gestureLabel);
      } else {
        latestInput = { active: false, updatedAt: Date.now() };
        if (ctx) ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
        updateCosmicHand({ active: false, mode: 'no-hand', pinching: false, landmarks: null });
        onStatus?.('NO HAND');
      }
    } catch {
      // Skip transient frame inference hiccups without killing camera session.
    }
  };

  const openCameraStream = async (deviceId = '') => {
    const constraints = deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 320 }, height: { ideal: 240 } }
      : { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } };
    try {
      return await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
    } catch (err) {
      if (deviceId && (err?.name === 'OverconstrainedError' || err?.name === 'NotFoundError')) {
        return navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
          audio: false,
        });
      }
      throw err;
    }
  };

  const start = async ({ deviceId = '' } = {}) => {
    if (running || starting) return running;
    starting = true;
    onStatus?.('INIT CAM...');
    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        throw Object.assign(new Error('Camera API unavailable in this browser.'), {
          name: 'NotFoundError',
        });
      }

      const [mediaStream, detector] = await Promise.all([
        openCameraStream(deviceId),
        landmarker ? Promise.resolve(landmarker) : createHandLandmarker({ numHands: 1 }),
      ]);

      if (!starting) {
        mediaStream.getTracks().forEach((t) => t.stop());
        return false;
      }

      stream = mediaStream;
      landmarker = detector;

      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});
      }

      running = true;
      starting = false;
      onState?.(true);
      onStatus?.('READY');
      rafId = requestAnimationFrame(loop);
      return true;
    } catch (error) {
      stop();
      const message = getCameraErrorMessage(error);
      onError?.(message);
      return false;
    }
  };

  const switchCamera = async (deviceId = '') => {
    if (!navigator?.mediaDevices?.getUserMedia) return false;
    try {
      const nextStream = await openCameraStream(deviceId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      stream = nextStream;
      if (videoEl) {
        videoEl.srcObject = nextStream;
        await videoEl.play().catch(() => {});
      }
      return true;
    } catch (error) {
      onError?.(getCameraErrorMessage(error));
      return false;
    }
  };

  return {
    start,
    stop,
    switchCamera,
    toggle: async (opts = {}) => (running ? (stop(), false) : start(opts)),
    isRunning: () => running,
    getLatestInput: () => latestInput,
    dispose: () => {
      stop();
      if (landmarker?.close) {
        try {
          landmarker.close();
        } catch {
          // Ignore close errors.
        }
      }
      landmarker = null;
    },
  };
}
