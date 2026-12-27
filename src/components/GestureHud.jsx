import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Hand,
  Pause,
  Play,
  Sliders,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { DEFAULT_GESTURE_SETTINGS } from '../services/gestureControl.js';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const MODE_LABELS = {
  click: 'Pinch click',
  close: 'Closing surface',
  dragging: 'Dragging',
  fist: 'Hold fist to close',
  idle: 'Hand detected',
  'no-hand': 'Show hand in frame',
  palm: 'Open palm',
  paused: 'Paused · Hold palm',
  'pinch-candidate': 'Pinch ready',
  pinching: 'Pinching',
  pointer: 'Pointing',
  scroll: '2-finger scroll',
  scrolling: '2-finger scroll',
  swipe: 'Swiped page',
  'three-finger': 'Hold 3 fingers · Skydive',
};

export default function GestureHud({
  enabled = false,
  getLandmarks,
  isPaused = false,
  isSuspended = false,
  landmarks = null,
  mediaStream = null,
  onOpenLab,
  onResetSettings,
  onStop,
  onTogglePause,
  onUpdateSetting,
  settings = DEFAULT_GESTURE_SETTINGS,
  status = { state: 'off' },
  subscribeLandmarks,
}) {
  const [showSettings, setShowSettings] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) {
      return;
    }

    if (mediaStream && settings.showCameraPreview) {
      videoEl.srcObject = mediaStream;
      videoEl.play().catch(() => {});
    } else {
      videoEl.srcObject = null;
    }
  }, [mediaStream, settings.showCameraPreview]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return undefined;
    }

    const mirror = settings.mirrorX !== false;
    const drawSkeleton = (activeLandmarks) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!activeLandmarks || activeLandmarks.length < 21) {
        return;
      }

      const toPt = (lm) => ({
        x: (mirror ? 1 - lm.x : lm.x) * canvas.width,
        y: lm.y * canvas.height,
      });

      ctx.lineWidth = 1.6;
      ctx.strokeStyle = isPaused ? 'rgba(255, 193, 7, 0.7)' : 'rgba(0, 229, 170, 0.8)';
      for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
        const a = toPt(activeLandmarks[startIdx]);
        const b = toPt(activeLandmarks[endIdx]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      for (let i = 0; i < activeLandmarks.length; i += 1) {
        const pt = toPt(activeLandmarks[i]);
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isTip ? 3.2 : 2.1, 0, Math.PI * 2);
        ctx.fillStyle =
          i === 8
            ? '#7cf3d7'
            : i === 4
              ? '#ffd39d'
              : 'rgba(180, 225, 255, 0.9)';
        ctx.fill();
      }
    };

    drawSkeleton(getLandmarks?.() ?? landmarks);

    if (typeof subscribeLandmarks === 'function') {
      return subscribeLandmarks(drawSkeleton);
    }

    return undefined;
  }, [getLandmarks, isPaused, landmarks, settings.mirrorX, subscribeLandmarks]);

  if (!enabled && status.state !== 'error') {
    return null;
  }

  const stateLabel = isSuspended
    ? 'Lab camera active'
    : status.state === 'starting'
      ? 'Starting camera…'
      : status.state === 'error'
        ? status.message || 'Camera error'
        : isPaused
          ? 'Paused · Hold palm'
          : MODE_LABELS[status.mode] || 'Hand control live';

  const statusTone =
    status.state === 'error'
      ? 'error'
      : isPaused || isSuspended
        ? 'paused'
        : status.mode && status.mode !== 'no-hand'
          ? 'active'
          : 'ready';

  return (
    <div className="gesture-hud-root" role="region" aria-label="Gesture control status">
      <AnimatePresence>
        {showSettings && (
          <motion.div
            className="gesture-hud-popover"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.18 }}
          >
            <div className="gesture-hud-popover-head">
              <div>
                <span>2027 Spatial Tuning</span>
                <strong>Hand Calibration</strong>
              </div>
              <button
                type="button"
                className="gesture-hud-icon-btn"
                onClick={() => setShowSettings(false)}
                aria-label="Close gesture calibration"
              >
                <X size={14} />
              </button>
            </div>

            <div className="gesture-hud-field">
              <div className="gesture-hud-field-top">
                <span>Cursor speed</span>
                <strong>{settings.sensitivity.toFixed(2)}×</strong>
              </div>
              <input
                type="range"
                min="0.6"
                max="1.8"
                step="0.05"
                value={settings.sensitivity}
                onChange={(e) => onUpdateSetting?.('sensitivity', parseFloat(e.target.value))}
              />
            </div>

            <div className="gesture-hud-field">
              <div className="gesture-hud-field-top">
                <span>Filtering curve</span>
                <strong>{settings.smoothingPreset}</strong>
              </div>
              <div className="gesture-hud-segmented">
                {['snappy', 'balanced', 'smooth'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={settings.smoothingPreset === preset ? 'active' : ''}
                    onClick={() => onUpdateSetting?.('smoothingPreset', preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="gesture-hud-field">
              <div className="gesture-hud-field-top">
                <span>Preferred hand</span>
                <strong>{settings.handedness}</strong>
              </div>
              <div className="gesture-hud-segmented">
                {['auto', 'left', 'right'].map((hand) => (
                  <button
                    key={hand}
                    type="button"
                    className={settings.handedness === hand ? 'active' : ''}
                    onClick={() => onUpdateSetting?.('handedness', hand)}
                  >
                    {hand}
                  </button>
                ))}
              </div>
            </div>

            <div className="gesture-hud-field">
              <div className="gesture-hud-field-top">
                <span>Scroll speed</span>
                <strong>{(settings.scrollSpeed ?? DEFAULT_GESTURE_SETTINGS.scrollSpeed).toFixed(2)}×</strong>
              </div>
              <input
                type="range"
                min="0.6"
                max="2.2"
                step="0.05"
                value={settings.scrollSpeed ?? DEFAULT_GESTURE_SETTINGS.scrollSpeed}
                onChange={(e) => onUpdateSetting?.('scrollSpeed', parseFloat(e.target.value))}
              />
            </div>

            <div className="gesture-hud-toggles">
              <label className="gesture-hud-toggle-row">
                <span>Natural scroll (drag page)</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.naturalScroll)}
                  onChange={(e) => onUpdateSetting?.('naturalScroll', e.target.checked)}
                />
              </label>

              <label className="gesture-hud-toggle-row">
                <span>Hover dwell-to-click (750ms)</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.dwellClickEnabled)}
                  onChange={(e) => onUpdateSetting?.('dwellClickEnabled', e.target.checked)}
                />
              </label>

              <label className="gesture-hud-toggle-row">
                <span>Mirror horizontal camera</span>
                <input
                  type="checkbox"
                  checked={settings.mirrorX !== false}
                  onChange={(e) => onUpdateSetting?.('mirrorX', e.target.checked)}
                />
              </label>

              <label className="gesture-hud-toggle-row">
                <span>Mini skeleton preview</span>
                <input
                  type="checkbox"
                  checked={settings.showCameraPreview !== false}
                  onChange={(e) => onUpdateSetting?.('showCameraPreview', e.target.checked)}
                />
              </label>
            </div>

            <div className="gesture-hud-popover-actions">
              <button
                type="button"
                className="gesture-hud-secondary-btn"
                onClick={onResetSettings}
              >
                Reset defaults
              </button>
              {onOpenLab ? (
                <button
                  type="button"
                  className="gesture-hud-primary-btn"
                  onClick={() => {
                    setShowSettings(false);
                    onOpenLab();
                  }}
                >
                  <Sparkles size={13} />
                  Open Gesture Lab
                </button>
              ) : null}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showGuide && (
          <motion.div
            className="gesture-hud-guide"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
          >
            <div><strong>☝️ 1 Finger</strong><span>Move cursor &amp; hover</span></div>
            <div><strong>🤏 Pinch</strong><span>Click · Hold + move to drag</span></div>
            <div><strong>✌️ 2 Fingers</strong><span>Scroll vertically / rails</span></div>
            <div><strong>🖐️ Palm Swipe</strong><span>Switch pages left / right</span></div>
            <div><strong>🖐️ Palm Hold</strong><span>Pause / Resume tracking</span></div>
            <div><strong>✊ Fist Hold</strong><span>Close modal or panel</span></div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={`gesture-hud-pill gesture-hud-pill-${statusTone}`}>
        {enabled && !isSuspended && settings.showCameraPreview !== false ? (
          <div className="gesture-hud-pip" title="Live hand skeleton">
            <video
              ref={videoRef}
              muted
              playsInline
              autoPlay
              className={settings.mirrorX !== false ? 'mirrored' : ''}
            />
            <canvas ref={canvasRef} width={112} height={74} />
          </div>
        ) : null}

        <div className="gesture-hud-copy">
          <div className="gesture-hud-status-row">
            <span className={`gesture-hud-dot gesture-hud-dot-${statusTone}`} />
            <strong className="gesture-hud-state">{stateLabel}</strong>
          </div>
          {status.lastAction ? (
            <span className="gesture-hud-action">{status.lastAction}</span>
          ) : (
            <span className="gesture-hud-sub">
              {status.hand ? `${status.hand} hand` : 'Zero-drift pinch'}
            </span>
          )}
        </div>

        <div className="gesture-hud-controls">
          {enabled && !isSuspended ? (
            <button
              type="button"
              className="gesture-hud-btn"
              onClick={onTogglePause}
              title={isPaused ? 'Resume hand tracking' : 'Pause hand tracking'}
              aria-label={isPaused ? 'Resume hand tracking' : 'Pause hand tracking'}
            >
              {isPaused ? <Play size={13} /> : <Pause size={13} />}
            </button>
          ) : null}

          <button
            type="button"
            className={`gesture-hud-btn ${showGuide ? 'active' : ''}`}
            onClick={() => {
              setShowGuide((v) => !v);
              setShowSettings(false);
            }}
            title="Gesture cheat sheet"
            aria-label="Gesture cheat sheet"
          >
            <Hand size={13} />
          </button>

          <button
            type="button"
            className={`gesture-hud-btn ${showSettings ? 'active' : ''}`}
            onClick={() => {
              setShowSettings((v) => !v);
              setShowGuide(false);
            }}
            title="Calibrate & tune gestures"
            aria-label="Calibrate & tune gestures"
          >
            <Sliders size={13} />
          </button>

          <button
            type="button"
            className="gesture-hud-btn gesture-hud-btn-stop"
            onClick={onStop}
            title="Stop camera gesture control"
            aria-label="Stop camera gesture control"
          >
            {enabled ? <Square size={12} /> : <Camera size={13} />}
          </button>
        </div>
      </div>
    </div>
  );
}
