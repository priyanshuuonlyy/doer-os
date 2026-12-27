import { useCallback, useEffect, useRef, useState } from 'react';

import {
  classifyHandPose,
  consumeScrollChain,
  createOneEuroFilter,
  createPoseStabilizer,
  createScrollController,
  DEFAULT_GESTURE_SETTINGS,
  getSwipeAction,
  mapLandmarkToViewport,
  SMOOTHING_PRESETS,
  updatePinchState,
} from '../services/gestureControl.js';
import {
  createHandLandmarker,
  getCameraErrorMessage,
} from '../services/gestureVision.js';
import { emitCosmicPulse, updateCosmicHand } from '../services/cosmicNeuralBus.js';

const CLICK_COOLDOWN_MS = 300;
const CLOSE_HOLD_MS = 780;
const PAUSE_HOLD_MS = 850;
const THREE_FINGER_HOLD_MS = 700;
const CONTROL_COOLDOWN_MS = 950;
const POST_SCROLL_PINCH_GUARD_MS = 220;
const DRAG_START_PX = 16;
const DRAG_MIN_HOLD_MS = 140;
const DWELL_RADIUS_PX = 20;
const INFERENCE_INTERVAL_MS = 24;
const PAUSED_POLL_INTERVAL_MS = 140;

const INTERACTIVE_SELECTOR = [
  'button',
  'a[href]',
  '[role="button"]',
  'input',
  'textarea',
  'select',
  'label',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
  '.orbit-route-card',
  '.overview-quick-card',
  '.px-visual-source-card',
  '.suggestion-chip',
  '.service-card',
  '.widget-card',
  '.cosmic-sky-orb-btn',
  '.cosmic-warp-chip',
  '.cosmic-skydive-pill-btn',
  '.cosmic-capsule-pill',
  '.media-track-card',
  '.zen-control-circle',
  '.zen-widget-toggle-pill',
].join(', ');

function resolveInteractiveTarget(node) {
  if (!(node instanceof Element)) {
    return null;
  }

  return node.closest(INTERACTIVE_SELECTOR) || node;
}

function isScrollableElement(node, axis = 'y') {
  if (!(node instanceof Element) || !node.isConnected) {
    return false;
  }

  if (axis === 'y' && node.clientHeight < 36) {
    return false;
  }
  if (axis === 'x' && node.clientWidth < 48) {
    return false;
  }

  const style = window.getComputedStyle(node);
  const overflowKey = axis === 'x' ? 'overflowX' : 'overflowY';
  const [scrollSizeKey, clientSizeKey] =
    axis === 'x' ? ['scrollWidth', 'clientWidth'] : ['scrollHeight', 'clientHeight'];

  return (
    /(auto|scroll|overlay)/.test(style[overflowKey]) &&
    node[scrollSizeKey] > node[clientSizeKey] + 6
  );
}

function buildScrollChain(startNode, axis = 'y') {
  const chain = [];
  const seen = new Set();
  const pushTarget = (target) => {
    if (!target || seen.has(target)) {
      return;
    }
    seen.add(target);
    chain.push(target);
  };

  let current = startNode instanceof Element ? startNode : null;
  while (current && current !== document.body && current !== document.documentElement) {
    if (isScrollableElement(current, axis)) {
      pushTarget(current);
    }
    current = current.parentElement;
  }

  if (axis === 'y') {
    const mobileScroller = document.querySelector('.mobile-scroll-shell');
    if (mobileScroller && isScrollableElement(mobileScroller, 'y')) {
      pushTarget(mobileScroller);
    }

    const docEl = document.scrollingElement || document.documentElement;
    if (docEl && docEl.scrollHeight > docEl.clientHeight + 2) {
      pushTarget(window);
    } else if (chain.length === 0) {
      pushTarget(window);
    }
  }

  return chain;
}

function scrollElementStep(target, dx, dy) {
  if (!target) {
    return 0;
  }

  if (target === window) {
    const isX = Math.abs(dx) >= Math.abs(dy);
    const before = isX ? window.scrollX : window.scrollY;
    window.scrollBy({ behavior: 'instant', left: dx, top: dy });
    const after = isX ? window.scrollX : window.scrollY;
    return after - before;
  }

  if (!target.isConnected) {
    return 0;
  }

  const isX = Math.abs(dx) >= Math.abs(dy);
  const before = isX ? target.scrollLeft : target.scrollTop;

  if (typeof target.scrollBy === 'function') {
    try {
      target.scrollBy({ behavior: 'instant', left: dx, top: dy });
    } catch {
      target.scrollLeft += dx;
      target.scrollTop += dy;
    }
  } else {
    target.scrollLeft += dx;
    target.scrollTop += dy;
  }

  const after = isX ? target.scrollLeft : target.scrollTop;
  return after - before;
}

function ensureGestureCursor() {
  let cursor = document.getElementById('doer-gesture-cursor');

  if (cursor) {
    return cursor;
  }

  cursor = document.createElement('div');
  cursor.id = 'doer-gesture-cursor';
  cursor.className = 'gesture-cursor gesture-cursor-hidden';
  cursor.innerHTML = `
    <svg class="gesture-cursor-progress" viewBox="0 0 48 48" aria-hidden="true">
      <circle class="gesture-cursor-progress-track" cx="24" cy="24" r="21" />
      <circle class="gesture-cursor-progress-arc" cx="24" cy="24" r="21" />
    </svg>
    <div class="gesture-cursor-ring"></div>
    <div class="gesture-cursor-dot"></div>
    <div class="gesture-cursor-label">Ready</div>
  `;
  document.body.appendChild(cursor);
  return cursor;
}

function getElementReadableLabel(el) {
  if (!(el instanceof Element)) {
    return '';
  }

  const label =
    el.getAttribute('aria-label') ||
    el.getAttribute('title') ||
    el.textContent?.trim() ||
    el.getAttribute('placeholder') ||
    el.tagName?.toLowerCase();

  return `${label || ''}`.replace(/\s+/g, ' ').trim().slice(0, 26);
}

function createPointerInit(x, y, extra = {}) {
  return {
    bubbles: true,
    button: 0,
    buttons: 0,
    cancelable: true,
    clientX: x,
    clientY: y,
    isPrimary: true,
    pointerId: 1,
    pointerType: 'mouse',
    ...extra,
  };
}

function dispatchPointerDown(target, x, y) {
  if (!target) {
    return;
  }
  target.dispatchEvent(new PointerEvent('pointerdown', createPointerInit(x, y, { buttons: 1 })));
  target.dispatchEvent(
    new MouseEvent('mousedown', {
      bubbles: true,
      button: 0,
      buttons: 1,
      cancelable: true,
      clientX: x,
      clientY: y,
      view: window,
    }),
  );
}

function dispatchPointerUp(target, x, y) {
  if (!target) {
    return;
  }
  target.dispatchEvent(new PointerEvent('pointerup', createPointerInit(x, y, { buttons: 0 })));
  target.dispatchEvent(
    new MouseEvent('mouseup', {
      bubbles: true,
      button: 0,
      buttons: 0,
      cancelable: true,
      clientX: x,
      clientY: y,
      view: window,
    }),
  );
}

function activateTargetClick(target, x, y) {
  if (!target) {
    return;
  }

  const tag = target.tagName?.toUpperCase?.() || '';

  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    target.focus?.({ preventScroll: true });
    if (tag === 'INPUT' && ['checkbox', 'radio', 'file', 'submit', 'button', 'range', 'color'].includes(target.type)) {
      target.click?.();
    } else if (tag === 'SELECT') {
      target.click?.();
    }
    return;
  }

  if (typeof target.click === 'function') {
    target.click();
    target.focus?.({ preventScroll: true });
    return;
  }

  target.dispatchEvent(
    new MouseEvent('click', {
      bubbles: true,
      button: 0,
      cancelable: true,
      clientX: x,
      clientY: y,
      view: window,
    }),
  );
}

/**
 * 2027-grade single-hand spatial cursor engine:
 * - One Euro filtering + active camera-margin viewport mapping
 * - Rotation-invariant + palm-scale-normalized pose classification
 * - Zero-drift pinch click + pinch-hold drag + optional dwell-click
 * - 2D scroll with container lock & momentum coasting
 * - Open-palm swipe (page switch) + open-palm hold (pause/resume) + fist hold (close)
 * - Automatic camera suspension when Gesture Lab takes over the webcam
 */
export function useGestureCursor({
  enabled = false,
  onAction,
  onDisable,
  onStatusChange,
  settings = DEFAULT_GESTURE_SETTINGS,
} = {}) {
  const [isReady, setIsReady] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isSuspended, setIsSuspended] = useState(false);
  const [mediaStream, setMediaStream] = useState(null);

  const onActionRef = useRef(onAction);
  const onDisableRef = useRef(onDisable);
  const onStatusChangeRef = useRef(onStatusChange);
  const settingsRef = useRef({ ...DEFAULT_GESTURE_SETTINGS, ...settings });
  const isPausedRef = useRef(false);
  const landmarksRef = useRef(null);
  const landmarkSubscribersRef = useRef(new Set());

  const getLandmarks = useCallback(() => landmarksRef.current, []);

  const subscribeLandmarks = useCallback((listener) => {
    if (typeof listener !== 'function') {
      return () => {};
    }
    landmarkSubscribersRef.current.add(listener);
    return () => {
      landmarkSubscribersRef.current.delete(listener);
    };
  }, []);

  const pushLandmarks = useCallback((nextLandmarks) => {
    landmarksRef.current = nextLandmarks || null;
    for (const listener of landmarkSubscribersRef.current) {
      listener(landmarksRef.current);
    }
  }, []);

  useEffect(() => {
    onActionRef.current = onAction;
  }, [onAction]);

  useEffect(() => {
    onDisableRef.current = onDisable;
  }, [onDisable]);

  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);

  useEffect(() => {
    settingsRef.current = { ...DEFAULT_GESTURE_SETTINGS, ...settings };
  }, [settings]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    function handleSuspend() {
      setIsSuspended(true);
    }
    function handleResume() {
      setIsSuspended(false);
    }

    window.addEventListener('doer:gesture-suspend', handleSuspend);
    window.addEventListener('doer:gesture-resume', handleResume);
    return () => {
      window.removeEventListener('doer:gesture-suspend', handleSuspend);
      window.removeEventListener('doer:gesture-resume', handleResume);
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      setIsPaused(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled || isSuspended) {
      setIsReady(false);
      setMediaStream(null);
      pushLandmarks(null);
      updateCosmicHand({ active: false, pinching: false, mode: 'no-hand', landmarks: null });
      document.body.classList.remove('gesture-scrolling-active');
      return undefined;
    }

    let active = true;
    let renderRafId = null;
    let visionRafId = null;
    let videoFrameId = null;
    let video = null;
    let stream = null;
    let landmarker = null;
    let cursor = null;
    let cursorLabelEl = null;
    let cursorProgressArcEl = null;
    let lastInferenceAt = 0;
    let lastTimestampMs = 0;
    let lastVideoTime = -1;
    let consecutiveErrors = 0;

    let wasPinched = false;
    let isDragging = false;
    let pinchAnchorPoint = null;
    let pinchPressTarget = null;
    let pinchStartedAt = 0;
    let lastClickAt = 0;
    let postScrollPinchGuardUntil = 0;
    let recentPointerSamples = [];

    let hoveredEl = null;
    let scrollChains = { x: null, y: null };
    let lastScrollingBodyFlag = false;

    let swipeStart = null;
    let palmHoldStart = null;
    let fistStartedAt = null;
    let threeFingerStartedAt = null;
    let actionCooldownUntil = 0;
    let lastStatusPushAt = 0;
    let lastStatusKey = '';
    let lastLandmarksPushAt = 0;
    let dwellState = { anchor: null, cooldownUntil: 0, startedAt: 0, target: null };
    let osCursorHidden = false;
    let lastHandMotionAt = 0;

    const filter = createOneEuroFilter(
      SMOOTHING_PRESETS[settingsRef.current.smoothingPreset] ?? SMOOTHING_PRESETS.balanced,
    );
    const scrollFilter = createOneEuroFilter({
      minCutoff: 1.4,
      beta: 0.035,
      deadzonePx: 0.5,
    });
    const stabilizer = createPoseStabilizer({ enterFrames: 2, exitGraceFrames: 4 });
    const scroller = createScrollController({
      baseGain: 1.55,
      deadbandPx: 0.9,
      momentumDecay: 0.935,
      stopThreshold: 0.14,
    });

    const smoothPoint = {
      x: typeof window === 'undefined' ? 0 : window.innerWidth / 2,
      y: typeof window === 'undefined' ? 0 : window.innerHeight / 2,
    };
    const targetPoint = {
      x: smoothPoint.x,
      y: smoothPoint.y,
    };
    let hasLiveCursorSample = false;
    let cursorVisualState = {
      dragging: false,
      hidden: true,
      interactive: false,
      label: 'Show hand',
      paused: false,
      pinching: false,
      progress: 0,
      scrolling: false,
    };
    let lastRenderAt = performance.now();
    let lastAppliedClassKey = '';
    let lastAppliedLabel = '';
    let lastAppliedProgress = -1;

    const PROGRESS_CIRCUMFERENCE = 2 * Math.PI * 21;

    function setScrollingBodyState(isMoving) {
      if (lastScrollingBodyFlag === isMoving) {
        return;
      }
      lastScrollingBodyFlag = isMoving;
      document.body.classList.toggle('gesture-scrolling-active', isMoving);
    }

    function setOsCursorHidden(hidden) {
      if (osCursorHidden === hidden) {
        return;
      }
      osCursorHidden = hidden;
      document.body.classList.toggle('gesture-cursor-hide-os', hidden);
    }

    function clearHoveredTarget() {
      if (hoveredEl) {
        hoveredEl.removeAttribute?.('data-gesture-hover');
        hoveredEl.dispatchEvent?.(new PointerEvent('pointerout', createPointerInit(smoothPoint.x, smoothPoint.y)));
        hoveredEl.dispatchEvent?.(new MouseEvent('mouseout', { bubbles: true, clientX: smoothPoint.x, clientY: smoothPoint.y }));
        hoveredEl.dispatchEvent?.(new PointerEvent('pointerleave', { bubbles: false, clientX: smoothPoint.x, clientY: smoothPoint.y }));
        hoveredEl = null;
      }
    }

    function updateHoveredTarget(nextEl, x, y) {
      if (nextEl === hoveredEl) {
        return;
      }

      if (hoveredEl) {
        hoveredEl.removeAttribute?.('data-gesture-hover');
        hoveredEl.dispatchEvent?.(
          new PointerEvent('pointerout', createPointerInit(x, y, { relatedTarget: nextEl })),
        );
        hoveredEl.dispatchEvent?.(
          new MouseEvent('mouseout', { bubbles: true, clientX: x, clientY: y, relatedTarget: nextEl }),
        );
        hoveredEl.dispatchEvent?.(
          new PointerEvent('pointerleave', { bubbles: false, clientX: x, clientY: y }),
        );
      }

      hoveredEl = nextEl;

      if (hoveredEl) {
        hoveredEl.setAttribute?.('data-gesture-hover', 'true');
        hoveredEl.dispatchEvent?.(new PointerEvent('pointerover', createPointerInit(x, y)));
        hoveredEl.dispatchEvent?.(new MouseEvent('mouseover', { bubbles: true, clientX: x, clientY: y }));
        hoveredEl.dispatchEvent?.(
          new PointerEvent('pointerenter', { bubbles: false, clientX: x, clientY: y }),
        );
      }
    }

    function setStatus(nextStatus, force = false) {
      const now = performance.now();
      const statusKey = `${nextStatus.state || ''}|${nextStatus.mode || ''}|${nextStatus.hand || ''}|${nextStatus.lastAction || ''}|${nextStatus.message || ''}`;
      if (!force && (statusKey === lastStatusKey || now - lastStatusPushAt < 90)) {
        return;
      }
      lastStatusKey = statusKey;
      lastStatusPushAt = now;
      onStatusChangeRef.current?.(nextStatus);
    }

    function updateCursorVisual(x, y, state) {
      if (!cursor) {
        return;
      }

      cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;

      const classKey = `${state.hidden ? 1 : 0}${state.pinching ? 1 : 0}${state.dragging ? 1 : 0}${state.scrolling ? 1 : 0}${state.interactive ? 1 : 0}${state.paused ? 1 : 0}`;
      if (classKey !== lastAppliedClassKey) {
        lastAppliedClassKey = classKey;
        cursor.classList.toggle('gesture-cursor-hidden', state.hidden);
        cursor.classList.toggle('gesture-cursor-pinching', state.pinching);
        cursor.classList.toggle('gesture-cursor-dragging', state.dragging);
        cursor.classList.toggle('gesture-cursor-scrolling', state.scrolling);
        cursor.classList.toggle('gesture-cursor-interactive', state.interactive);
        cursor.classList.toggle('gesture-cursor-paused', state.paused);
      }

      if (cursorLabelEl && lastAppliedLabel !== state.label) {
        lastAppliedLabel = state.label;
        cursorLabelEl.textContent = state.label;
      }

      if (cursorProgressArcEl) {
        const clampedProgress = Math.max(0, Math.min(1, state.progress));
        if (Math.abs(clampedProgress - lastAppliedProgress) > 0.015 || (clampedProgress === 0 && lastAppliedProgress !== 0)) {
          lastAppliedProgress = clampedProgress;
          cursorProgressArcEl.style.strokeDasharray = `${PROGRESS_CIRCUMFERENCE}`;
          cursorProgressArcEl.style.strokeDashoffset = `${PROGRESS_CIRCUMFERENCE * (1 - clampedProgress)}`;
          cursorProgressArcEl.style.opacity = clampedProgress > 0.04 ? '1' : '0';
        }
      }
    }

    function flashClickPulse() {
      emitCosmicPulse({
        x: smoothPoint.x || window.innerWidth * 0.5,
        y: smoothPoint.y || window.innerHeight * 0.46,
        color: '0, 229, 170',
        kind: 'pinch-click',
      });
      if (!cursor) {
        return;
      }
      cursor.classList.remove('gesture-cursor-clicked');
      void cursor.offsetWidth;
      cursor.classList.add('gesture-cursor-clicked');
      window.setTimeout(() => {
        cursor?.classList?.remove('gesture-cursor-clicked');
      }, 260);
    }

    function emitAction(action, meta = {}) {
      const now = performance.now();
      if (now < actionCooldownUntil) {
        return false;
      }

      actionCooldownUntil = now + CONTROL_COOLDOWN_MS;
      emitCosmicPulse({
        x: smoothPoint.x || window.innerWidth * 0.5,
        y: smoothPoint.y || window.innerHeight * 0.46,
        color: action === 'toggle-skydive' ? '56, 189, 248' : '0, 229, 170',
        kind: action,
      });
      onActionRef.current?.(action, meta);
      return true;
    }

    function refreshScrollChain(axis) {
      const existing = scrollChains[axis];
      const hasValid =
        Array.isArray(existing) &&
        existing.some((node) => node === window || (node instanceof Element && node.isConnected));
      if (hasValid) {
        return existing;
      }
      const next = buildScrollChain(document.body, axis);
      scrollChains[axis] = next;
      return next;
    }

    function onTrustedPointerMove(event) {
      if (event.isTrusted) {
        if (performance.now() - lastHandMotionAt > 180) {
          setOsCursorHidden(false);
        }
      }
    }

    function handleLandmarks(rawLandmarks, handednessLabel) {
      const now = performance.now();
      const activeSettings = settingsRef.current;

      const preset =
        SMOOTHING_PRESETS[activeSettings.smoothingPreset] ?? SMOOTHING_PRESETS.balanced;
      filter.configure(preset);

      if (now - lastLandmarksPushAt >= 42) {
        lastLandmarksPushAt = now;
        pushLandmarks(rawLandmarks || null);
      }

      if (!rawLandmarks) {
        stabilizer.reset();
        filter.reset();
        scrollFilter.reset();
        scroller.release(now);
        scrollChains = { x: null, y: null };
        swipeStart = null;
        palmHoldStart = null;
        fistStartedAt = null;
        threeFingerStartedAt = null;
        recentPointerSamples = [];
        hasLiveCursorSample = false;
        updateCosmicHand({ active: false, pinching: false, mode: 'no-hand', landmarks: null });
        dwellState = { anchor: null, cooldownUntil: dwellState.cooldownUntil, startedAt: 0, target: null };
        if (wasPinched) {
          dispatchPointerUp(pinchPressTarget || hoveredEl, smoothPoint.x, smoothPoint.y);
          wasPinched = false;
          isDragging = false;
          pinchAnchorPoint = null;
          pinchPressTarget = null;
        }
        clearHoveredTarget();
        setOsCursorHidden(false);
        cursorVisualState = {
          dragging: false,
          hidden: true,
          interactive: false,
          label: isPausedRef.current ? 'Paused' : 'Show hand',
          paused: isPausedRef.current,
          pinching: false,
          progress: 0,
          scrolling: false,
        };
        setStatus({
          hand: handednessLabel || null,
          lastAction: null,
          mode: isPausedRef.current ? 'paused' : 'no-hand',
          state: isPausedRef.current ? 'paused' : 'tracking',
        });
        return;
      }

      const pose = classifyHandPose(rawLandmarks);
      if (!pose) {
        return;
      }

      const stableMode = stabilizer.update(pose.mode);

      // Handle Paused State: only allow open-palm steady hold (850ms) to resume
      if (isPausedRef.current) {
        threeFingerStartedAt = null;
        updateCosmicHand({ active: false, pinching: false, mode: 'paused', landmarks: null });
        scroller.reset();
        scrollChains = { x: null, y: null };
        if (pose.isOpenPalm) {
          const palmPoint = {
            x: activeSettings.mirrorX ? 1 - pose.palm.x : pose.palm.x,
            y: pose.palm.y,
          };
          if (!palmHoldStart) {
            palmHoldStart = { point: palmPoint, timestamp: now };
          } else {
            const drift = Math.hypot(
              palmPoint.x - palmHoldStart.point.x,
              palmPoint.y - palmHoldStart.point.y,
            );
            if (drift > 0.055) {
              palmHoldStart = { point: palmPoint, timestamp: now };
            } else {
              const progress = (now - palmHoldStart.timestamp) / PAUSE_HOLD_MS;
              cursorVisualState = {
                dragging: false,
                hidden: false,
                interactive: false,
                label: 'Hold palm to resume',
                paused: true,
                pinching: false,
                progress,
                scrolling: false,
              };
              if (progress >= 1 && emitAction('pause-toggle')) {
                isPausedRef.current = false;
                setIsPaused(false);
                palmHoldStart = null;
              }
            }
          }
        } else {
          palmHoldStart = null;
          cursorVisualState = {
            dragging: false,
            hidden: false,
            interactive: false,
            label: 'Paused · Hold palm',
            paused: true,
            pinching: false,
            progress: 0,
            scrolling: false,
          };
        }
        setStatus({
          hand: handednessLabel || null,
          mode: 'paused',
          state: 'paused',
        });
        return;
      }

      const mapped = mapLandmarkToViewport(
        pose.cursor,
        window.innerWidth,
        window.innerHeight,
        {
          mirrorX: activeSettings.mirrorX,
          sensitivity: activeSettings.sensitivity,
        },
      );

      const filtered = filter.filter(mapped.x, mapped.y, now);
      if (!hasLiveCursorSample) {
        smoothPoint.x = filtered.x;
        smoothPoint.y = filtered.y;
        hasLiveCursorSample = true;
      }

      if (Math.hypot(filtered.x - smoothPoint.x, filtered.y - smoothPoint.y) > 2) {
        lastHandMotionAt = now;
      }

      const isScrollGesture = stableMode === 'scroll';
      if (isScrollGesture) {
        postScrollPinchGuardUntil = now + POST_SCROLL_PINCH_GUARD_MS;
      }

      const isPinching =
        !isScrollGesture &&
        now >= postScrollPinchGuardUntil &&
        pose.canPinch &&
        updatePinchState(wasPinched, pose.pinchDistance, {
          closeRatio: activeSettings.pinchCloseRatio,
          openRatio: activeSettings.pinchOpenRatio,
          palmSize: pose.palmSize,
        });

      const isPrePinchApproaching =
        !isScrollGesture &&
        pose.canPinch &&
        pose.pinchRatio < activeSettings.pinchCloseRatio * 1.28 &&
        !wasPinched &&
        !isDragging;

      if (!isPrePinchApproaching && !wasPinched && !isScrollGesture) {
        recentPointerSamples = recentPointerSamples
          .filter((sample) => now - sample.t <= 140)
          .slice(-3);
        recentPointerSamples.push({ x: filtered.x, y: filtered.y, t: now });
      }

      const stableAimSample = isPrePinchApproaching
        ? recentPointerSamples.find((sample) => now - sample.t <= 100) ||
          recentPointerSamples[0] ||
          filtered
        : filtered;
      const aimPoint = { x: stableAimSample.x, y: stableAimSample.y };

      // Zero pinch-drift: anchor cursor when pinching starts unless user moves > DRAG_START_PX to drag
      if (isPinching && !wasPinched) {
        targetPoint.x = aimPoint.x;
        targetPoint.y = aimPoint.y;
        smoothPoint.x = aimPoint.x;
        smoothPoint.y = aimPoint.y;
        pinchAnchorPoint = { x: aimPoint.x, y: aimPoint.y };
        pinchStartedAt = now;
        isDragging = false;
      } else if (isPinching && pinchAnchorPoint) {
        const dragDist = Math.hypot(
          filtered.x - pinchAnchorPoint.x,
          filtered.y - pinchAnchorPoint.y,
        );
        if (!isDragging && dragDist >= DRAG_START_PX && now - pinchStartedAt >= DRAG_MIN_HOLD_MS) {
          isDragging = true;
        }
        if (isDragging) {
          targetPoint.x = filtered.x;
          targetPoint.y = filtered.y;
        } else {
          targetPoint.x = pinchAnchorPoint.x;
          targetPoint.y = pinchAnchorPoint.y;
          smoothPoint.x = pinchAnchorPoint.x;
          smoothPoint.y = pinchAnchorPoint.y;
        }
      } else {
        targetPoint.x = aimPoint.x;
        targetPoint.y = aimPoint.y;
      }

      const x = isPinching && !isDragging && pinchAnchorPoint ? pinchAnchorPoint.x : aimPoint.x;
      const y = isPinching && !isDragging && pinchAnchorPoint ? pinchAnchorPoint.y : aimPoint.y;

      updateCosmicHand({
        active: true,
        x,
        y,
        normX: (x / (window.innerWidth || 1) - 0.5) * 2,
        normY: (y / (window.innerHeight || 1) - 0.5) * 2,
        mode: stableMode,
        pinching: isPinching,
        pinchRatio: pose.pinchRatio,
        landmarks: rawLandmarks,
      });

      const isScrollingOrCoasting = isScrollGesture || scroller.hasMotion();
      let rawTarget = null;
      let interactiveTarget = null;
      let isInteractive = false;
      let isIframe = false;

      if (!isScrollingOrCoasting) {
        rawTarget = document.elementFromPoint(x, y);
        interactiveTarget = resolveInteractiveTarget(rawTarget);
        isInteractive = Boolean(
          rawTarget instanceof Element && rawTarget.closest(INTERACTIVE_SELECTOR),
        );
        isIframe = rawTarget?.tagName === 'IFRAME';
      }

      const isPointerLike =
        (pose.isPointer || isPinching || stableMode === 'pointer' || stableMode === 'pinch-candidate') &&
        !isScrollGesture &&
        !pose.isOpenPalm &&
        !pose.isFist;

      if (isPointerLike && !isScrollGesture) {
        setOsCursorHidden(true);
        if (!isScrollingOrCoasting) {
          updateHoveredTarget(interactiveTarget, x, y);

          const moveTarget = rawTarget || window;
          moveTarget.dispatchEvent(
            new PointerEvent(
              'pointermove',
              createPointerInit(x, y, { buttons: isDragging ? 1 : 0 }),
            ),
          );
          if (isDragging) {
            moveTarget.dispatchEvent(
              new MouseEvent('mousemove', {
                bubbles: true,
                buttons: 1,
                clientX: x,
                clientY: y,
                view: window,
              }),
            );
          }
        }
      } else {
        clearHoveredTarget();
      }

      // ── Pinch Press / Release / Click ───────────────────────────────────────
      if (isPinching && !wasPinched) {
        pinchPressTarget = interactiveTarget || rawTarget;
        dispatchPointerDown(pinchPressTarget, x, y);
      } else if (!isPinching && wasPinched) {
        const releaseTarget = interactiveTarget || rawTarget || pinchPressTarget;
        const rx = isDragging ? x : pinchAnchorPoint?.x ?? x;
        const ry = isDragging ? y : pinchAnchorPoint?.y ?? y;
        dispatchPointerUp(pinchPressTarget || releaseTarget, rx, ry);

        if (!isDragging && (pinchPressTarget || releaseTarget) && now - lastClickAt >= CLICK_COOLDOWN_MS) {
          const clickTarget = pinchPressTarget || releaseTarget;
          activateTargetClick(clickTarget, rx, ry);
          lastClickAt = now;
          flashClickPulse();
          const labelText = getElementReadableLabel(clickTarget);
          setStatus(
            {
              hand: handednessLabel || null,
              lastAction: labelText ? `Clicked: ${labelText}` : 'Clicked',
              mode: 'click',
              state: 'tracking',
            },
            true,
          );
        }

        isDragging = false;
        pinchAnchorPoint = null;
        pinchPressTarget = null;
        recentPointerSamples = [];
      }

      // ── Optional Dwell-to-Click ─────────────────────────────────────────────
      let dwellProgress = 0;
      if (
        activeSettings.dwellClickEnabled &&
        isPointerLike &&
        !isScrollingOrCoasting &&
        !isPinching &&
        isInteractive &&
        interactiveTarget &&
        now >= dwellState.cooldownUntil
      ) {
        if (
          dwellState.target === interactiveTarget &&
          dwellState.anchor &&
          Math.hypot(x - dwellState.anchor.x, y - dwellState.anchor.y) <= DWELL_RADIUS_PX
        ) {
          dwellProgress = (now - dwellState.startedAt) / Math.max(350, activeSettings.dwellClickMs);
          if (dwellProgress >= 1) {
            dispatchPointerDown(interactiveTarget, x, y);
            dispatchPointerUp(interactiveTarget, x, y);
            activateTargetClick(interactiveTarget, x, y);
            flashClickPulse();
            dwellProgress = 0;
            dwellState = {
              anchor: null,
              cooldownUntil: now + 950,
              startedAt: 0,
              target: null,
            };
          }
        } else {
          dwellState = {
            anchor: { x, y },
            cooldownUntil: dwellState.cooldownUntil,
            startedAt: now,
            target: interactiveTarget,
          };
        }
      } else if (!isPointerLike || !isInteractive || isScrollingOrCoasting) {
        dwellState = {
          anchor: null,
          cooldownUntil: dwellState.cooldownUntil,
          startedAt: 0,
          target: null,
        };
      }

      // ── Two-Finger Smooth 60/120fps 2D Scroll (Knuckle-Anchored) ────────────
      if (isScrollGesture) {
        const rawScrollPoint = mapLandmarkToViewport(
          pose.scrollAnchor || pose.palm || pose.cursor,
          window.innerWidth,
          window.innerHeight,
          {
            mirrorX: activeSettings.mirrorX,
            sensitivity: 1.0,
          },
        );
        const scrollPoint = scrollFilter.filter(rawScrollPoint.x, rawScrollPoint.y, now);

        if (!scroller.isActive()) {
          const hitEl = document.elementFromPoint(x, y);
          scrollChains = {
            x: buildScrollChain(hitEl, 'x'),
            y: buildScrollChain(hitEl, 'y'),
          };
          scroller.begin(scrollPoint.x, scrollPoint.y, now);
        } else {
          scroller.pushSample(scrollPoint.x, scrollPoint.y, now, {
            canScrollX: Boolean(scrollChains.x?.length),
            canScrollY: Boolean(scrollChains.y?.length),
            naturalScroll: Boolean(activeSettings.naturalScroll),
            scrollSpeed: activeSettings.scrollSpeed ?? 1.15,
          });
        }
      } else if (scroller.isActive()) {
        scroller.release(now);
        scrollFilter.reset();
      } else {
        scrollFilter.reset();
      }

      // ── Open Palm: Horizontal Swipe (Pages) or Steady Hold (Pause) ──────────
      let holdProgress = dwellProgress;
      let cursorLabel = isIframe
        ? 'External frame'
        : isDragging
          ? 'Dragging'
          : isPinching
            ? 'Pinch'
            : isScrollGesture
              ? 'Scroll'
              : isInteractive
                ? getElementReadableLabel(interactiveTarget) || 'Click'
                : 'Point';

      if (stableMode === 'palm' && !isPinching) {
        const palmPoint = {
          x: activeSettings.mirrorX ? 1 - pose.palm.x : pose.palm.x,
          y: pose.palm.y,
        };

        if (!swipeStart) {
          swipeStart = { point: palmPoint, timestamp: now };
          palmHoldStart = { point: palmPoint, timestamp: now };
        } else {
          const action = getSwipeAction(
            swipeStart.point,
            palmPoint,
            now - swipeStart.timestamp,
          );
          if (action && emitAction(action)) {
            swipeStart = null;
            palmHoldStart = null;
            setStatus(
              {
                hand: handednessLabel || null,
                lastAction: action === 'next-page' ? 'Next page →' : '← Previous page',
                mode: 'swipe',
                state: 'tracking',
              },
              true,
            );
          } else if (palmHoldStart) {
            const drift = Math.hypot(
              palmPoint.x - palmHoldStart.point.x,
              palmPoint.y - palmHoldStart.point.y,
            );
            if (drift > 0.05) {
              palmHoldStart = { point: palmPoint, timestamp: now };
            } else {
              const pauseProg = (now - palmHoldStart.timestamp) / PAUSE_HOLD_MS;
              if (pauseProg > 0.18) {
                holdProgress = Math.max(holdProgress, pauseProg);
                cursorLabel = 'Hold to pause';
              }
              if (pauseProg >= 1 && emitAction('pause-toggle')) {
                isPausedRef.current = true;
                setIsPaused(true);
                palmHoldStart = null;
                swipeStart = null;
              }
            }
          }
        }
      } else {
        swipeStart = null;
        palmHoldStart = null;
      }

      // ── Three-Finger Hold: Toggle Live Skydive + Neural Sky Orb ─────────────
      if (stableMode === 'three-finger' && !isPinching) {
        threeFingerStartedAt ??= now;
        const skydiveProg = (now - threeFingerStartedAt) / THREE_FINGER_HOLD_MS;
        holdProgress = Math.max(holdProgress, skydiveProg);
        cursorLabel = 'Live Skydive';
        if (skydiveProg >= 1 && emitAction('toggle-skydive')) {
          threeFingerStartedAt = null;
          setStatus(
            {
              hand: handednessLabel || null,
              lastAction: 'Live Skydive toggled',
              mode: 'three-finger',
              state: 'tracking',
            },
            true,
          );
        }
      } else {
        threeFingerStartedAt = null;
      }

      // ── Closed Fist Hold: Close Modal / Drawer / Active Surface ─────────────
      if (stableMode === 'fist' && !isPinching) {
        fistStartedAt ??= now;
        const fistProg = (now - fistStartedAt) / CLOSE_HOLD_MS;
        holdProgress = Math.max(holdProgress, fistProg);
        cursorLabel = 'Hold fist to close';
        if (fistProg >= 1 && emitAction('close-surface')) {
          fistStartedAt = null;
          setStatus(
            {
              hand: handednessLabel || null,
              lastAction: 'Closed surface',
              mode: 'close',
              state: 'tracking',
            },
            true,
          );
        }
      } else {
        fistStartedAt = null;
      }

      wasPinched = isPinching;

      cursorVisualState = {
        dragging: isDragging,
        hidden:
          !isPointerLike &&
          !isScrollGesture &&
          stableMode !== 'palm' &&
          stableMode !== 'fist' &&
          stableMode !== 'three-finger',
        interactive: isInteractive && isPointerLike && !isScrollingOrCoasting,
        label: cursorLabel,
        paused: false,
        pinching: isPinching,
        progress: holdProgress,
        scrolling: isScrollGesture,
      };

      setStatus({
        hand: handednessLabel || null,
        mode: isDragging
          ? 'dragging'
          : isPinching
            ? 'pinching'
            : isScrollGesture
              ? 'scrolling'
              : stableMode,
        state: 'tracking',
      });
    }

    async function start() {
      setStatus({ state: 'starting' }, true);
      cursor = ensureGestureCursor();
      cursorLabelEl = cursor.querySelector('.gesture-cursor-label');
      cursorProgressArcEl = cursor.querySelector('.gesture-cursor-progress-arc');
      document.body.classList.add('gesture-cursor-mode');
      window.addEventListener('pointermove', onTrustedPointerMove, { passive: true });

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera access is not available in this browser.');
        }

        const [nextLandmarker, nextStream] = await Promise.all([
          createHandLandmarker({
            minHandDetectionConfidence: 0.62,
            minHandPresenceConfidence: 0.62,
            minTrackingConfidence: 0.6,
            numHands: 1,
          }),
          navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: 'user',
              frameRate: { ideal: 30, max: 30 },
              height: { ideal: 360 },
              width: { ideal: 480 },
            },
          }),
        ]);

        if (!active) {
          nextLandmarker.close?.();
          nextStream.getTracks().forEach((track) => track.stop());
          return;
        }

        landmarker = nextLandmarker;
        stream = nextStream;
        setMediaStream(nextStream);

        video = document.createElement('video');
        video.autoplay = true;
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        await video.play();

        setIsReady(true);
        setStatus({ mode: 'no-hand', state: 'tracking' }, true);

        // Decoupled 60/120Hz render + gesture scroll physics loop (never stalls on camera FPS)
        const renderTick = (frameNow) => {
          if (!active) {
            return;
          }

          const dtMs = Math.min(Math.max(frameNow - lastRenderAt, 4), 48);
          lastRenderAt = frameNow;
          const dtFrames = dtMs / 16.667;

          if (hasLiveCursorSample) {
            const chaseAlpha = cursorVisualState.pinching ? 1 : 1 - Math.pow(0.24, dtFrames);
            smoothPoint.x += (targetPoint.x - smoothPoint.x) * chaseAlpha;
            smoothPoint.y += (targetPoint.y - smoothPoint.y) * chaseAlpha;
          }

          const scrollStep = scroller.step(frameNow);
          setScrollingBodyState(scrollStep.isMoving);

          if (scrollStep.dx !== 0) {
            consumeScrollChain(
              refreshScrollChain('x'),
              'x',
              scrollStep.dx,
              scrollElementStep,
            );
          }
          if (scrollStep.dy !== 0) {
            consumeScrollChain(
              refreshScrollChain('y'),
              'y',
              scrollStep.dy,
              scrollElementStep,
            );
          }

          updateCursorVisual(smoothPoint.x, smoothPoint.y, cursorVisualState);
          renderRafId = window.requestAnimationFrame(renderTick);
        };

        renderRafId = window.requestAnimationFrame(renderTick);

        const processVideoFrame = () => {
          if (!active || !video || !landmarker) {
            return;
          }

          const now = performance.now();
          const minInterval = isPausedRef.current
            ? PAUSED_POLL_INTERVAL_MS
            : INFERENCE_INTERVAL_MS;

          if (
            video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
            video.currentTime !== lastVideoTime &&
            now - lastInferenceAt >= minInterval
          ) {
            try {
              lastTimestampMs = Math.max(lastTimestampMs + 1, Math.round(now));
              const result = landmarker.detectForVideo(video, lastTimestampMs);
              consecutiveErrors = 0;

              const preferredHand = settingsRef.current.handedness;
              let selectedIdx = 0;
              let detectedHand = result.handednesses?.[0]?.[0]?.categoryName || null;

              if (preferredHand !== 'auto' && result.handednesses?.length > 1) {
                const matchIdx = result.handednesses.findIndex(
                  (h) => h?.[0]?.categoryName?.toLowerCase() === preferredHand,
                );
                if (matchIdx >= 0) {
                  selectedIdx = matchIdx;
                  detectedHand = result.handednesses[matchIdx]?.[0]?.categoryName || null;
                }
              }

              handleLandmarks(result.landmarks?.[selectedIdx], detectedHand);
              lastVideoTime = video.currentTime;
              lastInferenceAt = now;
            } catch (frameError) {
              consecutiveErrors += 1;
              if (consecutiveErrors >= 6) {
                const message = getCameraErrorMessage(frameError);
                console.warn('[Doer Gesture] Hand tracking stopped after repeated errors.', frameError);
                setStatus({ message, state: 'error' }, true);
                onDisableRef.current?.(message);
                return;
              }
            }
          }

          scheduleNextVideoFrame();
        };

        const scheduleNextVideoFrame = () => {
          if (!active) {
            return;
          }
          if (typeof video?.requestVideoFrameCallback === 'function') {
            videoFrameId = video.requestVideoFrameCallback(() => {
              processVideoFrame();
            });
          } else {
            visionRafId = window.requestAnimationFrame(processVideoFrame);
          }
        };

        scheduleNextVideoFrame();
      } catch (error) {
        if (!active) {
          return;
        }

        const message = getCameraErrorMessage(error);
        console.warn('[Doer Gesture] Unable to start hand tracking.', error);
        setStatus({ message, state: 'error' }, true);
        onDisableRef.current?.(message);
      }
    }

    start();

    return () => {
      active = false;
      window.removeEventListener('pointermove', onTrustedPointerMove);
      if (renderRafId) {
        window.cancelAnimationFrame(renderRafId);
      }
      if (visionRafId) {
        window.cancelAnimationFrame(visionRafId);
      }
      if (videoFrameId && typeof video?.cancelVideoFrameCallback === 'function') {
        video.cancelVideoFrameCallback(videoFrameId);
      }
      scroller.reset();
      clearHoveredTarget();
      setOsCursorHidden(false);
      setScrollingBodyState(false);
      pushLandmarks(null);
      updateCosmicHand({ active: false, pinching: false, mode: 'no-hand', landmarks: null });
      landmarker?.close?.();
      stream?.getTracks?.().forEach((track) => track.stop());
      video?.pause?.();
      video?.removeAttribute?.('src');
      video?.load?.();
      cursor?.remove?.();
      document.body.classList.remove('gesture-cursor-mode');
      document.body.classList.remove('gesture-cursor-hide-os');
      document.body.classList.remove('gesture-scrolling-active');
      setIsReady(false);
      setMediaStream(null);
    };
  }, [enabled, isSuspended, pushLandmarks]);

  return {
    getLandmarks,
    isPaused,
    isReady,
    isSuspended,
    mediaStream,
    setIsPaused,
    subscribeLandmarks,
    togglePause: () => setIsPaused((prev) => !prev),
  };
}
