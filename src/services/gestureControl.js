const EXTENSION_MARGIN = 0.018;

export const DEFAULT_GESTURE_SETTINGS = {
  dwellClickEnabled: false,
  dwellClickMs: 750,
  handedness: 'auto',
  mirrorX: true,
  naturalScroll: false,
  pinchCloseRatio: 0.27,
  pinchOpenRatio: 0.39,
  scrollSpeed: 1.15,
  sensitivity: 1.0,
  showCameraPreview: true,
  smoothingPreset: 'balanced',
};

export const SMOOTHING_PRESETS = {
  balanced: { beta: 0.028, deadzonePx: 1.4, minCutoff: 1.25 },
  smooth: { beta: 0.015, deadzonePx: 2.0, minCutoff: 0.85 },
  snappy: { beta: 0.055, deadzonePx: 0.8, minCutoff: 2.1 },
};

export function distance2d(first, second) {
  const deltaX = first.x - second.x;
  const deltaY = first.y - second.y;
  return Math.hypot(deltaX, deltaY);
}

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function getPalmSize(landmarks = []) {
  if (!Array.isArray(landmarks) || landmarks.length < 21) {
    return 0.15;
  }

  const wristToMiddleMcp = distance2d(landmarks[0], landmarks[9]);
  const knuckleSpan = distance2d(landmarks[5], landmarks[17]);
  return Math.max(wristToMiddleMcp, knuckleSpan, 0.08);
}

/**
 * Rotation-invariant finger extension check using wrist-radial progression,
 * with upright-Y fallback for minimal synthetic landmarks.
 */
function isFingerExtended(landmarks, tipIndex, pipIndex, mcpIndex, palmSize) {
  const wrist = landmarks[0];
  const tip = landmarks[tipIndex];
  const pip = landmarks[pipIndex];

  if (!wrist || !tip || !pip) {
    return false;
  }

  const wristToPip = distance2d(wrist, pip);
  const wristToTip = distance2d(wrist, tip);

  if (wristToPip >= 0.02) {
    const radialThreshold = Math.max(EXTENSION_MARGIN, palmSize * 0.12);
    const radialExtended = wristToTip > wristToPip + radialThreshold;
    const mcp = mcpIndex != null ? landmarks[mcpIndex] : null;

    if (mcp && distance2d(wrist, mcp) >= 0.02) {
      const mcpToPip = distance2d(mcp, pip);
      const mcpToTip = distance2d(mcp, tip);
      return radialExtended || (mcpToTip > mcpToPip * 1.18 && wristToTip > wristToPip);
    }

    return radialExtended;
  }

  return tip.y < pip.y - EXTENSION_MARGIN;
}

function isThumbExtended(landmarks, palmSize) {
  const thumbTip = landmarks[4];
  const indexMcp = landmarks[5];
  const pinkyMcp = landmarks[17];

  if (!thumbTip || !indexMcp || !pinkyMcp) {
    return false;
  }

  return (
    distance2d(thumbTip, pinkyMcp) > palmSize * 0.9 &&
    distance2d(thumbTip, indexMcp) > palmSize * 0.32
  );
}

export function classifyHandPose(landmarks = []) {
  if (!Array.isArray(landmarks) || landmarks.length < 21) {
    return null;
  }

  const palmSize = getPalmSize(landmarks);
  const indexExtended = isFingerExtended(landmarks, 8, 6, 5, palmSize);
  const middleExtended = isFingerExtended(landmarks, 12, 10, 9, palmSize);
  const ringExtended = isFingerExtended(landmarks, 16, 14, 13, palmSize);
  const pinkyExtended = isFingerExtended(landmarks, 20, 18, 17, palmSize);
  const thumbExtended = isThumbExtended(landmarks, palmSize);

  const extendedFingerCount = [
    indexExtended,
    middleExtended,
    ringExtended,
    pinkyExtended,
  ].filter(Boolean).length;

  const pinchDistance = distance2d(landmarks[4], landmarks[8]);
  const pinchRatio = pinchDistance / palmSize;

  // Index tip stays active for pinch even when curling down toward the thumb.
  const indexNearThumbRange =
    distance2d(landmarks[0], landmarks[8]) > palmSize * 0.85 || indexExtended;
  const nonIndexCurled = !middleExtended && !ringExtended && !pinkyExtended;
  const canPinch = nonIndexCurled && indexNearThumbRange;

  const isScroll = indexExtended && middleExtended && !ringExtended && !pinkyExtended;
  const isThreeFinger = indexExtended && middleExtended && ringExtended && !pinkyExtended;
  const isOpenPalm = extendedFingerCount === 4;
  const isPointer = indexExtended && nonIndexCurled;
  const isFist =
    extendedFingerCount === 0 &&
    pinchRatio >= DEFAULT_GESTURE_SETTINGS.pinchCloseRatio;

  let mode = 'idle';
  if (isOpenPalm) {
    mode = 'palm';
  } else if (isThreeFinger) {
    mode = 'three-finger';
  } else if (isScroll) {
    mode = 'scroll';
  } else if (canPinch && pinchRatio < DEFAULT_GESTURE_SETTINGS.pinchOpenRatio) {
    mode = 'pinch-candidate';
  } else if (isPointer) {
    mode = 'pointer';
  } else if (isFist) {
    mode = 'fist';
  }

  const indexMcp = landmarks[5];
  const middleMcp = landmarks[9];
  const scrollAnchor =
    indexMcp && middleMcp
      ? {
          x: (indexMcp.x + middleMcp.x) * 0.5,
          y: (indexMcp.y + middleMcp.y) * 0.5,
        }
      : middleMcp || landmarks[8];

  return {
    canPinch,
    cursor: landmarks[8],
    extendedFingerCount,
    indexExtended,
    isFist,
    isOpenPalm,
    isPointer,
    isScroll,
    isThreeFinger,
    middleExtended,
    mode,
    palm: landmarks[9],
    palmSize,
    pinchDistance,
    pinchRatio,
    pinkyExtended,
    ringExtended,
    scrollAnchor,
    thumb: landmarks[4],
    thumbExtended,
    wrist: landmarks[0],
  };
}

/**
 * Hysteresis pinch detector. Uses scale-normalized ratio when `palmSize` is supplied,
 * and stays compatible with raw distance thresholds when called with 2 arguments.
 */
export function updatePinchState(previousState, pinchMetric, {
  closeRatio = DEFAULT_GESTURE_SETTINGS.pinchCloseRatio,
  closeThreshold = 0.052,
  openRatio = DEFAULT_GESTURE_SETTINGS.pinchOpenRatio,
  openThreshold = 0.072,
  palmSize = null,
} = {}) {
  if (typeof palmSize === 'number' && palmSize > 0) {
    const ratio = pinchMetric / palmSize;
    return previousState ? ratio < openRatio : ratio < closeRatio;
  }

  if (previousState) {
    return pinchMetric < openThreshold;
  }

  return pinchMetric < closeThreshold;
}

export function getSwipeAction(start, current, elapsedMs, {
  minimumDistance = 0.16,
  maximumDuration = 900,
} = {}) {
  if (!start || !current || elapsedMs > maximumDuration) {
    return null;
  }

  const deltaX = current.x - start.x;
  const deltaY = current.y - start.y;

  if (Math.abs(deltaX) < minimumDistance || Math.abs(deltaX) < Math.abs(deltaY) * 1.3) {
    return null;
  }

  return deltaX < 0 ? 'next-page' : 'previous-page';
}

/**
 * Remaps camera-normalized [0..1] coordinates into viewport pixels with active
 * edge margins so every corner/topbar/dock is reachable without leaving the camera FOV.
 */
export function mapLandmarkToViewport(
  point,
  viewportWidth,
  viewportHeight,
  {
    marginBottom = 0.17,
    marginTop = 0.1,
    marginX = 0.13,
    mirrorX = true,
    sensitivity = 1.0,
  } = {},
) {
  const safeWidth = Math.max(1, viewportWidth);
  const safeHeight = Math.max(1, viewportHeight);
  const rawX = mirrorX ? 1 - point.x : point.x;
  const rawY = point.y;

  const spanX = Math.max(0.25, 1 - marginX * 2);
  const spanY = Math.max(0.25, 1 - marginTop - marginBottom);

  let normX = (rawX - marginX) / spanX;
  let normY = (rawY - marginTop) / spanY;

  if (sensitivity !== 1.0) {
    normX = 0.5 + (normX - 0.5) * sensitivity;
    normY = 0.5 + (normY - 0.5) * sensitivity;
  }

  return {
    x: clamp(normX * safeWidth, 4, safeWidth - 4),
    y: clamp(normY * safeHeight, 4, safeHeight - 4),
  };
}

function lowPassAlpha(cutoffHz, dtSec) {
  const tau = 1 / (2 * Math.PI * Math.max(0.01, cutoffHz));
  return 1 / (1 + tau / Math.max(0.001, dtSec));
}

/**
 * 2D One Euro Filter with resting deadzone: silky-stable on small buttons,
 * instant zero-lag response on fast sweeps across the viewport.
 */
export function createOneEuroFilter({
  beta = SMOOTHING_PRESETS.balanced.beta,
  dCutoff = 1.0,
  deadzonePx = SMOOTHING_PRESETS.balanced.deadzonePx,
  minCutoff = SMOOTHING_PRESETS.balanced.minCutoff,
} = {}) {
  let prevX = null;
  let prevY = null;
  let prevDx = 0;
  let prevDy = 0;
  let prevTimeMs = null;

  const config = { beta, dCutoff, deadzonePx, minCutoff };

  return {
    configure(next = {}) {
      if (typeof next.minCutoff === 'number') config.minCutoff = next.minCutoff;
      if (typeof next.beta === 'number') config.beta = next.beta;
      if (typeof next.dCutoff === 'number') config.dCutoff = next.dCutoff;
      if (typeof next.deadzonePx === 'number') config.deadzonePx = next.deadzonePx;
    },

    reset(x = null, y = null) {
      prevX = x;
      prevY = y;
      prevDx = 0;
      prevDy = 0;
      prevTimeMs = null;
    },

    filter(x, y, timestampMs) {
      if (prevX === null || prevY === null || prevTimeMs === null) {
        prevX = x;
        prevY = y;
        prevTimeMs = timestampMs;
        return { x, y };
      }

      const dtSec = clamp((timestampMs - prevTimeMs) / 1000, 0.004, 0.2);
      prevTimeMs = timestampMs;

      const rawDx = (x - prevX) / dtSec;
      const rawDy = (y - prevY) / dtSec;
      const dAlpha = lowPassAlpha(config.dCutoff, dtSec);
      const dx = prevDx + (rawDx - prevDx) * dAlpha;
      const dy = prevDy + (rawDy - prevDy) * dAlpha;
      prevDx = dx;
      prevDy = dy;

      const speed = Math.hypot(dx, dy);
      const cutoff = config.minCutoff + config.beta * speed;
      const alpha = lowPassAlpha(cutoff, dtSec);

      const nextX = prevX + (x - prevX) * alpha;
      const nextY = prevY + (y - prevY) * alpha;

      if (Math.hypot(nextX - prevX, nextY - prevY) < config.deadzonePx) {
        return { x: prevX, y: prevY };
      }

      prevX = nextX;
      prevY = nextY;
      return { x: nextX, y: nextY };
    },
  };
}

/**
 * Multi-frame hysteresis stabilizer for macro poses so single-frame MediaPipe
 * flicker never drops a scroll, fist hold, or open-palm swipe.
 */
export function createPoseStabilizer({
  enterFrames = 2,
  exitGraceFrames = 2,
} = {}) {
  let stableMode = 'idle';
  let candidateMode = 'idle';
  let candidateCount = 0;
  let missCount = 0;

  return {
    reset() {
      stableMode = 'idle';
      candidateMode = 'idle';
      candidateCount = 0;
      missCount = 0;
    },

    update(rawMode) {
      if (rawMode === stableMode) {
        candidateMode = rawMode;
        candidateCount = 0;
        missCount = 0;
        return stableMode;
      }

      // Immediate transitions for pointer/pinch so clicks feel zero-latency
      if (
        (rawMode === 'pointer' || rawMode === 'pinch-candidate') &&
        (stableMode === 'idle' || stableMode === 'pointer' || stableMode === 'pinch-candidate')
      ) {
        stableMode = rawMode;
        candidateMode = rawMode;
        candidateCount = 0;
        missCount = 0;
        return stableMode;
      }

      // Allow short 1-2 frame grace before dropping out of scroll/fist/palm
      if (rawMode === 'idle' && (stableMode === 'scroll' || stableMode === 'fist' || stableMode === 'palm')) {
        missCount += 1;
        if (missCount <= exitGraceFrames) {
          return stableMode;
        }
        stableMode = 'idle';
        missCount = 0;
        return stableMode;
      }

      if (candidateMode === rawMode) {
        candidateCount += 1;
      } else {
        candidateMode = rawMode;
        candidateCount = 1;
      }

      if (candidateCount >= enterFrames) {
        stableMode = rawMode;
        candidateCount = 0;
        missCount = 0;
      }

      return stableMode;
    },
  };
}

/**
 * Walks an ordered list of scrollable containers (innermost -> outer -> root)
 * and consumes scroll delta on the first target that still has scroll room,
 * automatically chaining to parent containers when an inner container hits an edge.
 */
export function consumeScrollChain(chain = [], axis, delta, scrollElementFn) {
  if (!Array.isArray(chain) || !chain.length || !delta || typeof scrollElementFn !== 'function') {
    return 0;
  }

  const dx = axis === 'x' ? delta : 0;
  const dy = axis === 'y' ? delta : 0;

  for (let i = 0; i < chain.length; i += 1) {
    const target = chain[i];
    if (!target) {
      continue;
    }
    if (typeof Element !== 'undefined' && target instanceof Element && !target.isConnected) {
      continue;
    }

    try {
      const moved = scrollElementFn(target, dx, dy);
      if (Math.abs(moved) > 0.25) {
        return moved;
      }
    } catch {
      // Skip invalid/cross-origin target safely and continue to ancestor scroller
    }
  }

  return 0;
}

/**
 * Display-refresh-decoupled gesture scroll integrator:
 * - Preserves sub-threshold deltas cleanly without dropping slow motion
 * - Latches dominant axis with hysteresis to stop diagonal flicker
 * - Drains active hand displacement smoothly across 60/120Hz frames
 * - Transitions to frame-rate-independent inertia only on fast flick release
 */
export function createScrollController({
  baseGain = 1.55,
  deadbandPx = 0.9,
  momentumDecay = 0.935,
  stopThreshold = 0.14,
} = {}) {
  let active = false;
  let anchor = null;
  let axisLock = null;
  let pendingX = 0;
  let pendingY = 0;
  let coastVx = 0;
  let coastVy = 0;
  let remX = 0;
  let remY = 0;
  let lastInputAt = null;
  let lastStepAt = null;

  return {
    isActive() {
      return active;
    },

    getAxisLock() {
      return axisLock;
    },

    hasMotion() {
      return (
        Math.abs(pendingX) >= stopThreshold ||
        Math.abs(pendingY) >= stopThreshold ||
        Math.abs(coastVx) >= stopThreshold ||
        Math.abs(coastVy) >= stopThreshold
      );
    },

    begin(x, y, nowMs = performance.now()) {
      active = true;
      anchor = { x, y };
      axisLock = null;
      pendingX = 0;
      pendingY = 0;
      coastVx = 0;
      coastVy = 0;
      lastInputAt = nowMs;
      lastStepAt = nowMs;
    },

    pushSample(
      x,
      y,
      nowMs = performance.now(),
      {
        canScrollX = true,
        canScrollY = true,
        naturalScroll = false,
        scrollSpeed = 1.15,
      } = {},
    ) {
      if (!active || !anchor) {
        this.begin(x, y, nowMs);
        return;
      }

      const rawDx = x - anchor.x;
      const rawDy = y - anchor.y;
      const dist = Math.hypot(rawDx, rawDy);

      if (dist < deadbandPx) {
        // Decay release momentum estimate if the hand stays steady before lifting
        if (lastInputAt !== null && nowMs - lastInputAt > 65) {
          coastVx *= 0.4;
          coastVy *= 0.4;
        }
        return;
      }

      const dtMs = clamp((lastInputAt !== null ? nowMs - lastInputAt : 33), 8, 90);
      const dtFrames = dtMs / 16.667;
      lastInputAt = nowMs;

      // Subtract deadband proportionally so micro-scrolls start gently with zero step jump
      const scaleOut = Math.max(0, (dist - deadbandPx * 0.5) / dist);
      const effDx = rawDx * scaleOut;
      const effDy = rawDy * scaleOut;
      anchor = { x, y };

      if (!axisLock && Math.hypot(effDx, effDy) >= 2.2) {
        if (canScrollX && (!canScrollY || Math.abs(effDx) > Math.abs(effDy) * 1.45)) {
          axisLock = 'x';
        } else if (canScrollY) {
          axisLock = 'y';
        } else if (canScrollX) {
          axisLock = 'x';
        }
      }

      const speedBoost = 1 + Math.min(0.85, dist / 46);
      const dirSign = naturalScroll ? -1 : 1;
      const mult = baseGain * clamp(scrollSpeed, 0.4, 2.5) * speedBoost * dirSign;

      if (axisLock === 'x') {
        const delta = effDx * mult;
        pendingX += delta;
        pendingY = 0;
        const instantVx = clamp(delta / dtFrames, -65, 65);
        coastVx = coastVx * 0.45 + instantVx * 0.55;
        coastVy = 0;
      } else {
        const delta = effDy * mult;
        pendingY += delta;
        pendingX = 0;
        const instantVy = clamp(delta / dtFrames, -65, 65);
        coastVy = coastVy * 0.45 + instantVy * 0.55;
        coastVx = 0;
      }
    },

    release(nowMs = performance.now()) {
      if (!active) {
        return;
      }
      active = false;
      anchor = null;
      // Clear inertial fling if hand was resting >= 110ms before releasing scroll pose
      if (lastInputAt !== null && nowMs - lastInputAt > 110) {
        coastVx = 0;
        coastVy = 0;
      }
      pendingX = 0;
      pendingY = 0;
    },

    reset() {
      active = false;
      anchor = null;
      axisLock = null;
      pendingX = 0;
      pendingY = 0;
      coastVx = 0;
      coastVy = 0;
      remX = 0;
      remY = 0;
      lastInputAt = null;
      lastStepAt = null;
    },

    step(nowMs = performance.now()) {
      const dtMs = lastStepAt === null ? 16.667 : clamp(nowMs - lastStepAt, 4, 50);
      lastStepAt = nowMs;
      const dtFrames = dtMs / 16.667;

      if (active) {
        const followFraction = 1 - Math.pow(0.32, dtFrames);
        const takeX = pendingX * followFraction;
        const takeY = pendingY * followFraction;
        pendingX -= takeX;
        pendingY -= takeY;
        remX += takeX;
        remY += takeY;
      } else if (Math.abs(coastVx) >= stopThreshold || Math.abs(coastVy) >= stopThreshold) {
        remX += coastVx * dtFrames;
        remY += coastVy * dtFrames;
        const decay = Math.pow(momentumDecay, dtFrames);
        coastVx *= decay;
        coastVy *= decay;
        if (Math.abs(coastVx) < stopThreshold) coastVx = 0;
        if (Math.abs(coastVy) < stopThreshold) coastVy = 0;
      } else {
        remX = 0;
        remY = 0;
      }

      const dx = Math.trunc(remX);
      const dy = Math.trunc(remY);
      remX -= dx;
      remY -= dy;

      return {
        axis: axisLock || (Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x'),
        dx,
        dy,
        isMoving: dx !== 0 || dy !== 0 || this.hasMotion(),
      };
    },
  };
}
