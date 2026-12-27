import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const ENVELOPE_RESOLUTION = 128;
const CANVAS_HEIGHT = 112;
const BAR_STEP = 6; // barWidth (3) + gap (3)
const BAR_WIDTH = 3;
const MIN_BARS = 36;
const MAX_BARS = 120;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function hashSeed(input) {
  const str = String(input || 'doer-orbit-default');
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTrackEnvelope(trackId) {
  const seed = hashSeed(trackId);
  const rand = createMulberry32(seed);
  const raw = new Float32Array(ENVELOPE_RESOLUTION);

  // Build musical macro-contour (intro, swells, drop, gentle outro)
  const phaseA = rand() * Math.PI * 2;
  const phaseB = rand() * Math.PI * 2;
  const freqA = 1.6 + rand() * 1.8;
  const freqB = 3.2 + rand() * 3.1;
  const accentPeak = 0.25 + rand() * 0.5;

  for (let i = 0; i < ENVELOPE_RESOLUTION; i += 1) {
    const t = i / (ENVELOPE_RESOLUTION - 1);
    const windowEdge = Math.sin(Math.PI * clamp(t * 0.94 + 0.03, 0, 1));
    const edgeFactor = 0.38 + 0.62 * Math.pow(windowEdge, 0.55);
    const macro =
      0.52 +
      0.24 * Math.sin(t * Math.PI * 2 * freqA + phaseA) +
      0.16 * Math.cos(t * Math.PI * 2 * freqB + phaseB);
    const peakBoost = Math.exp(-Math.pow((t - accentPeak) / 0.16, 2)) * 0.22;
    const micro = 0.3 + rand() * 0.7;

    raw[i] = clamp((macro + peakBoost) * (0.48 + 0.52 * micro) * edgeFactor, 0.14, 0.96);
  }

  // Light 3-tap smoothing for a mastered waveform look
  const smoothed = new Float32Array(ENVELOPE_RESOLUTION);
  for (let i = 0; i < ENVELOPE_RESOLUTION; i += 1) {
    const prev = raw[Math.max(0, i - 1)];
    const curr = raw[i];
    const next = raw[Math.min(ENVELOPE_RESOLUTION - 1, i + 1)];
    smoothed[i] = clamp(prev * 0.22 + curr * 0.56 + next * 0.22, 0.14, 0.95);
  }

  return { envelope: smoothed, seed };
}

function sampleEnvelope(envelope, normalizedX) {
  const scaled = clamp(normalizedX, 0, 1) * (envelope.length - 1);
  const idx = Math.floor(scaled);
  const nextIdx = Math.min(envelope.length - 1, idx + 1);
  const frac = scaled - idx;
  return envelope[idx] * (1 - frac) + envelope[nextIdx] * frac;
}

function parseHexToRgb(color, fallback = { r: 255, g: 90, b: 0 }) {
  if (typeof color !== 'string') return fallback;
  const trimmed = color.trim();
  const shortMatch = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (shortMatch) {
    const hex = shortMatch[1];
    return {
      r: parseInt(hex[0] + hex[0], 16),
      g: parseInt(hex[1] + hex[1], 16),
      b: parseInt(hex[2] + hex[2], 16),
    };
  }
  const fullMatch = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (fullMatch) {
    const hex = fullMatch[1];
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
    };
  }
  return fallback;
}

function rgba({ r, g, b }, alpha) {
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function mixWithWhite({ r, g, b }, ratio) {
  return {
    r: Math.round(r + (255 - r) * ratio),
    g: Math.round(g + (255 - g) * ratio),
    b: Math.round(b + (255 - b) * ratio),
  };
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function drawRoundedBar(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  if (height <= 0 || width <= 0) return;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  ctx.fill();
}

export default function MediaOrbitCanvas({
  track,
  isPlaying = false,
  currentTime = 0,
  duration = 0,
  analyserNode = null,
  onSeek,
  activeSource = 'synth',
  accentColor = '#FF5A00',
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const sizeRef = useRef({ width: 0, height: CANVAS_HEIGHT, dpr: 1 });
  const barsRef = useRef(new Float32Array(0));
  const fftBufferRef = useRef(null);
  const lastFrameRef = useRef(0);
  const phaseRef = useRef(0);
  const displayProgressRef = useRef(0);

  const pointerRef = useRef({
    hovering: false,
    dragging: false,
    ratio: 0,
    dragRatio: 0,
  });

  const [showRemaining, setShowRemaining] = useState(false);
  const [hoverUi, setHoverUi] = useState({
    visible: false,
    ratio: 0,
    px: 0,
    width: 1,
    dragging: false,
  });

  const trackKey = track?.id || track?.title || 'doer-orbit-default';
  const { envelope, seed } = useMemo(() => buildTrackEnvelope(trackKey), [trackKey]);
  const accentRgb = useMemo(() => parseHexToRgb(accentColor), [accentColor]);
  const accentHotRgb = useMemo(() => mixWithWhite(accentRgb, 0.34), [accentRgb]);

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safeCurrentTime = Number.isFinite(currentTime) && currentTime > 0 ? currentTime : 0;
  const isSeekable = safeDuration > 0 && typeof onSeek === 'function';

  // Keep dynamic playback state in a ref so the 60fps loop never resets on time ticks
  const stateRef = useRef({
    track,
    envelope,
    seed,
    isPlaying,
    currentTime: safeCurrentTime,
    duration: safeDuration,
    analyserNode,
    activeSource,
    accentColor,
    accentRgb,
    accentHotRgb,
  });

  stateRef.current = {
    track,
    envelope,
    seed,
    isPlaying,
    currentTime: safeCurrentTime,
    duration: safeDuration,
    analyserNode,
    activeSource,
    accentColor,
    accentRgb,
    accentHotRgb,
  };

  const renderFrame = useCallback((now) => {
    rafRef.current = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = sizeRef.current;
    if (width <= 2 || height <= 2) return;

    const s = stateRef.current;
    const last = lastFrameRef.current || now;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    lastFrameRef.current = now;

    const bpm = clamp(Number(s.track?.bpm) || 110, 50, 200);
    if (s.isPlaying) {
      phaseRef.current += dt * (bpm / 60) * Math.PI * 2;
    }

    const barCount = clamp(Math.floor((width + 3) / BAR_STEP), MIN_BARS, MAX_BARS);
    if (barsRef.current.length !== barCount) {
      const nextBars = new Float32Array(barCount);
      for (let i = 0; i < barCount; i += 1) {
        const u = barCount > 1 ? i / (barCount - 1) : 0.5;
        nextBars[i] = sampleEnvelope(s.envelope, u) * 0.52;
      }
      barsRef.current = nextBars;
    }

    // Attempt live FFT read when WebAudio analyser is active and source isn't YouTube
    let fftData = null;
    let fftPeak = 0;
    if (
      s.isPlaying &&
      s.activeSource !== 'youtube' &&
      s.analyserNode &&
      typeof s.analyserNode.getByteFrequencyData === 'function' &&
      s.analyserNode.frequencyBinCount > 0
    ) {
      try {
        const binCount = s.analyserNode.frequencyBinCount;
        if (!fftBufferRef.current || fftBufferRef.current.length !== binCount) {
          fftBufferRef.current = new Uint8Array(binCount);
        }
        s.analyserNode.getByteFrequencyData(fftBufferRef.current);
        fftData = fftBufferRef.current;
        for (let k = 0; k < binCount; k += 1) {
          if (fftData[k] > fftPeak) fftPeak = fftData[k];
        }
      } catch {
        fftData = null;
      }
    }

    const targetProgress = pointerRef.current.dragging
      ? pointerRef.current.dragRatio
      : s.duration > 0
      ? clamp(s.currentTime / s.duration, 0, 1)
      : 0;

    // Smoothly interpolate visual playhead toward target
    const progressLerp = pointerRef.current.dragging ? 1 : 1 - Math.exp(-16 * dt);
    displayProgressRef.current += (targetProgress - displayProgressRef.current) * progressLerp;
    if (Math.abs(targetProgress - displayProgressRef.current) < 0.0005) {
      displayProgressRef.current = targetProgress;
    }

    const bars = barsRef.current;
    const attackRate = s.isPlaying ? 1 - Math.exp(-18 * dt) : 1 - Math.exp(-7 * dt);
    const seedPhase = (s.seed % 997) * 0.013;
    const playheadRatio = displayProgressRef.current;
    let maxBarDelta = 0;

    for (let i = 0; i < barCount; i += 1) {
      const u = barCount > 1 ? i / (barCount - 1) : 0.5;
      const env = sampleEnvelope(s.envelope, u);
      let target;

      if (s.isPlaying) {
          if (s.isPlaying && s.activeSource !== 'youtube' && fftData && fftPeak > 2) {
          // Symmetric spectrum mapping biased toward musical low/mid-high frequencies
          const distFromCenter = Math.abs(u - 0.5) * 2;
          const usableBins = Math.max(8, Math.floor(fftData.length * 0.72));
          const binIdx = clamp(
            Math.floor(Math.pow(distFromCenter * 0.65 + u * 0.35, 1.3) * (usableBins - 1)),
            0,
            usableBins - 1
          );
          const normFft = fftData[binIdx] / 255;
          // Blend gentle musical shimmer when low-frequency synth pads leave upper bins quiet
          const synthShimmer = 0.32 + 0.38 * (0.5 + 0.5 * Math.sin(phaseRef.current * 1.3 - u * 10.5 + seedPhase));
          const envWeight = 0.55 + 0.45 * Math.sin(Math.PI * clamp(u, 0.02, 0.98));
          target = clamp((Math.max(synthShimmer, 0.42) * env + normFft * 0.52) * envWeight + normFft * 0.15, 0.18, 0.98);
        } else {
          // Smooth harmonic oscillation synced to track BPM
          const p = phaseRef.current;
          const beatPulse = Math.pow(0.5 + 0.5 * Math.sin(p), 3) * 0.2;
          const waveA = 0.5 + 0.5 * Math.sin(p * 1.0 - u * 9.5 + seedPhase);
          const waveB = 0.5 + 0.5 * Math.cos(p * 0.5 + u * 15.2 - seedPhase * 1.7);
          const waveC = 0.5 + 0.5 * Math.sin(p * 2.0 + u * 23.0 + seedPhase * 0.6);
          const nearPlayhead = Math.exp(-Math.pow((u - playheadRatio) / 0.11, 2)) * 0.14;
          const energy = 0.42 + waveA * 0.26 + waveB * 0.16 + waveC * 0.08 + beatPulse * 0.38;
          target = clamp(env * energy + nearPlayhead * (0.5 + 0.5 * waveA), 0.16, 0.98);
        }
      } else {
        // Resting deterministic envelope height when paused
        target = env * 0.52;
      }

      const prev = bars[i];
      const next = prev + (target - prev) * attackRate;
      bars[i] = next;
      const diff = Math.abs(target - next);
      if (diff > maxBarDelta) maxBarDelta = diff;
    }

    // Clear and render scene
    ctx.clearRect(0, 0, width, height);

    const padX = 6;
    const drawWidth = Math.max(10, width - padX * 2);
    const centerY = height * 0.5;
    const upperMax = height * 0.41;
    const lowerMax = height * 0.34;
    const totalGapWidth = (barCount - 1) * ((drawWidth - barCount * BAR_WIDTH) / Math.max(1, barCount - 1));
    const effectiveGap = barCount > 1 ? Math.max(2, totalGapWidth / (barCount - 1)) : 0;
    const barW = barCount > 1
      ? Math.max(1.8, (drawWidth - effectiveGap * (barCount - 1)) / barCount)
      : BAR_WIDTH;

    const playheadX = padX + playheadRatio * drawWidth;
    const hoverActive = pointerRef.current.hovering || pointerRef.current.dragging;
    const hoverX = padX + pointerRef.current.ratio * drawWidth;

    // Subtle atmospheric radial glow behind playhead (softly inset so edges never clip sharply)
    const glowR = Math.min(140, width * 0.34);
    const glowX = clamp(s.duration > 0 ? playheadX : width * 0.5, glowR * 0.7, width - glowR * 0.7);
    const glowGrad = ctx.createRadialGradient(
      glowX,
      centerY,
      2,
      glowX,
      centerY,
      glowR
    );
    glowGrad.addColorStop(0, rgba(s.accentRgb, s.isPlaying ? 0.24 : 0.09));
    glowGrad.addColorStop(0.55, rgba(s.accentRgb, s.isPlaying ? 0.07 : 0.02));
    glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(Math.max(0, glowX - glowR), 0, Math.min(width, glowR * 2), height);

    // Flanking translucent luminous sine-wave ribbons extending out from waveform edges
    const ribbonLen = Math.min(110, width * 0.16);
    const drawFlankRibbon = (startX, dir, phaseOffset) => {
      const strands = [
        { alpha: s.isPlaying ? 0.65 : 0.32, lw: 1.4, freq: 2.2, amp: s.isPlaying ? 18 : 9 },
        { alpha: s.isPlaying ? 0.36 : 0.16, lw: 0.9, freq: 3.1, amp: s.isPlaying ? 12 : 6 },
      ];
      for (const st of strands) {
        ctx.save();
        ctx.strokeStyle = rgba(s.accentHotRgb, st.alpha);
        ctx.lineWidth = st.lw;
        ctx.shadowColor = rgba(s.accentRgb, 0.72);
        ctx.shadowBlur = s.isPlaying ? 9 : 4;
        ctx.beginPath();
        for (let step = 0; step <= 26; step += 1) {
          const u = step / 26;
          const x = startX + dir * u * ribbonLen;
          const taper = Math.sin(u * Math.PI) * (1 - u * 0.35);
          const wave = Math.sin(u * Math.PI * st.freq - phaseRef.current * 0.8 + phaseOffset);
          const y = centerY + wave * st.amp * taper;
          if (step === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }
    };
    drawFlankRibbon(padX, 1, 0);
    drawFlankRibbon(width - padX, -1, 1.8);

    // Crisp hairline technical crosshair corner ticks (matching reference)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 224, 198, 0.28)';
    ctx.lineWidth = 1;
    const tLen = 8;
    ctx.beginPath();
    ctx.moveTo(padX, 14); ctx.lineTo(padX + tLen, 14);
    ctx.moveTo(padX, 14); ctx.lineTo(padX, 14 + tLen);
    ctx.moveTo(width - padX, 14); ctx.lineTo(width - padX - tLen, 14);
    ctx.moveTo(width - padX, 14); ctx.lineTo(width - padX, 14 + tLen);
    ctx.moveTo(padX, height - 14); ctx.lineTo(padX + tLen, height - 14);
    ctx.moveTo(padX, height - 14); ctx.lineTo(padX, height - 14 - tLen);
    ctx.moveTo(width - padX, height - 14); ctx.lineTo(width - padX - tLen, height - 14);
    ctx.moveTo(width - padX, height - 14); ctx.lineTo(width - padX, height - 14 - tLen);
    ctx.stroke();
    ctx.restore();

    // Center telemetry baseline with subtle 25% / 50% / 75% section ticks
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(padX, centerY - 0.5, drawWidth, 1);
    ctx.fillStyle = 'rgba(255, 224, 198, 0.24)';
    for (const frac of [0.25, 0.5, 0.75]) {
      const tx = padX + drawWidth * frac;
      ctx.fillRect(tx - 0.5, height - 18, 1, 5);
    }

    // Upper & lower gradients for played bars
    const playedTopGrad = ctx.createLinearGradient(0, centerY - upperMax, 0, centerY);
    playedTopGrad.addColorStop(0, rgba(s.accentHotRgb, 1));
    playedTopGrad.addColorStop(0.45, rgba(s.accentRgb, 0.96));
    playedTopGrad.addColorStop(1, rgba(s.accentRgb, 0.72));

    const playedBottomGrad = ctx.createLinearGradient(0, centerY, 0, centerY + lowerMax);
    playedBottomGrad.addColorStop(0, rgba(s.accentRgb, 0.62));
    playedBottomGrad.addColorStop(1, rgba(s.accentRgb, 0.16));

    // Preview region between playhead and hover cursor
    const previewMinX = hoverActive ? Math.min(playheadX, hoverX) : -1;
    const previewMaxX = hoverActive ? Math.max(playheadX, hoverX) : -1;

    // Draw bars
    for (let i = 0; i < barCount; i += 1) {
      const x = padX + i * (barW + effectiveGap);
      const barCenterX = x + barW * 0.5;
      const amp = bars[i];
      const topH = Math.max(3, amp * upperMax);
      const botH = Math.max(2, amp * lowerMax);
      const isPlayed = barCenterX <= playheadX;
      const inHoverPreview =
        hoverActive && barCenterX > previewMinX && barCenterX <= previewMaxX;

      if (isPlayed) {
        const dist = Math.abs(barCenterX - playheadX);
        if (s.isPlaying && dist < 44) {
          ctx.shadowColor = rgba(s.accentRgb, 0.75);
          ctx.shadowBlur = 10;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.fillStyle = playedTopGrad;
        drawRoundedBar(ctx, x, centerY - 1.5 - topH, barW, topH, barW * 0.5);

        ctx.shadowBlur = 0;
        ctx.fillStyle = playedBottomGrad;
        drawRoundedBar(ctx, x, centerY + 1.5, barW, botH, barW * 0.5);
      } else if (inHoverPreview) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = rgba(s.accentHotRgb, 0.42);
        drawRoundedBar(ctx, x, centerY - 1.5 - topH, barW, topH, barW * 0.5);
        ctx.fillStyle = rgba(s.accentRgb, 0.22);
        drawRoundedBar(ctx, x, centerY + 1.5, barW, botH, barW * 0.5);
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        drawRoundedBar(ctx, x, centerY - 1.5 - topH, barW, topH, barW * 0.5);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
        drawRoundedBar(ctx, x, centerY + 1.5, barW, botH, barW * 0.5);
      }
    }

    ctx.shadowBlur = 0;

    // Hover preview hairline
    if (hoverActive && !pointerRef.current.dragging) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hoverX, 8);
      ctx.lineTo(hoverX, height - 8);
      ctx.stroke();
      ctx.restore();
    }

    // Crisp glowing vertical playhead line
    const lineGrad = ctx.createLinearGradient(0, 6, 0, height - 6);
    lineGrad.addColorStop(0, rgba(s.accentHotRgb, 0.25));
    lineGrad.addColorStop(0.25, rgba(s.accentHotRgb, 0.98));
    lineGrad.addColorStop(0.5, '#ffffff');
    lineGrad.addColorStop(0.75, rgba(s.accentRgb, 0.95));
    lineGrad.addColorStop(1, rgba(s.accentRgb, 0.18));

    ctx.save();
    ctx.shadowColor = rgba(s.accentRgb, s.isPlaying ? 0.9 : 0.6);
    ctx.shadowBlur = s.isPlaying ? 12 : 7;
    ctx.fillStyle = lineGrad;
    ctx.fillRect(playheadX - 1, 6, 2, height - 12);

    // Center telemetry diamond/bead node on playhead
    ctx.beginPath();
    ctx.arc(playheadX, centerY, s.isPlaying ? 3.8 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = s.accentColor;
    ctx.stroke();
    ctx.restore();

    const needsMoreFrames =
      s.isPlaying ||
      hoverActive ||
      maxBarDelta > 0.0025 ||
      Math.abs(targetProgress - displayProgressRef.current) > 0.0005;

    if (needsMoreFrames) {
      rafRef.current = window.requestAnimationFrame(renderFrame);
    }
  }, []);

  const scheduleFrame = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(renderFrame);
  }, [renderFrame]);

  // ResizeObserver + DPR scaling
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    const applySize = (rectWidth) => {
      const nextWidth = Math.max(120, Math.floor(rectWidth || container.clientWidth || 320));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sizeRef.current = { width: nextWidth, height: CANVAS_HEIGHT, dpr };
      canvas.width = Math.round(nextWidth * dpr);
      canvas.height = Math.round(CANVAS_HEIGHT * dpr);
      canvas.style.width = `${nextWidth}px`;
      canvas.style.height = `${CANVAS_HEIGHT}px`;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      scheduleFrame();
    };

    applySize(container.clientWidth);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (entry) {
          applySize(entry.contentRect.width);
        }
      });
      observer.observe(container);
    } else {
      const onResize = () => applySize(container.clientWidth);
      window.addEventListener('resize', onResize);
      return () => {
        window.removeEventListener('resize', onResize);
        if (rafRef.current) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = 0;
        }
      };
    }

    return () => {
      if (observer) observer.disconnect();
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [scheduleFrame]);

  // Wake animation loop whenever playback, track, progress, or analyser props update
  useEffect(() => {
    scheduleFrame();
  }, [isPlaying, safeCurrentTime, safeDuration, analyserNode, activeSource, trackKey, accentColor, scheduleFrame]);

  const computePointerMetrics = useCallback((event) => {
    const el = containerRef.current;
    if (!el) return { ratio: 0, px: 0, width: 1 };
    const rect = el.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const padX = 6;
    const drawWidth = Math.max(1, width - padX * 2);
    const rawX = event.clientX - rect.left;
    const ratio = clamp((rawX - padX) / drawWidth, 0, 1);
    const px = clamp(rawX, 0, width);
    return { ratio, px, width };
  }, []);

  const handlePointerMove = useCallback(
    (event) => {
      const metrics = computePointerMetrics(event);
      pointerRef.current.hovering = true;
      pointerRef.current.ratio = metrics.ratio;
      if (pointerRef.current.dragging) {
        pointerRef.current.dragRatio = metrics.ratio;
      }
      setHoverUi({
        visible: true,
        ratio: metrics.ratio,
        px: metrics.px,
        width: metrics.width,
        dragging: pointerRef.current.dragging,
      });
      scheduleFrame();
    },
    [computePointerMetrics, scheduleFrame]
  );

  const handlePointerDown = useCallback(
    (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      if (!isSeekable) return;
      const metrics = computePointerMetrics(event);
      pointerRef.current.dragging = true;
      pointerRef.current.hovering = true;
      pointerRef.current.ratio = metrics.ratio;
      pointerRef.current.dragRatio = metrics.ratio;
      if (typeof event.currentTarget.setPointerCapture === 'function') {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // ignore capture failure on synthetic events
        }
      }
      setHoverUi({
        visible: true,
        ratio: metrics.ratio,
        px: metrics.px,
        width: metrics.width,
        dragging: true,
      });
      scheduleFrame();
    },
    [computePointerMetrics, isSeekable, scheduleFrame]
  );

  const finishDrag = useCallback(
    (event, commitSeek) => {
      if (!pointerRef.current.dragging) return;
      const metrics = computePointerMetrics(event);
      const targetRatio = metrics.ratio;
      pointerRef.current.dragging = false;
      pointerRef.current.dragRatio = targetRatio;
      pointerRef.current.ratio = targetRatio;
      if (typeof event.currentTarget.releasePointerCapture === 'function') {
        try {
          event.currentTarget.releasePointerCapture(event.pointerId);
        } catch {
          // ignore release failure
        }
      }
      setHoverUi((prev) => ({
        ...prev,
        dragging: false,
        ratio: targetRatio,
        px: metrics.px,
        width: metrics.width,
      }));
      if (commitSeek && safeDuration > 0 && typeof onSeek === 'function') {
        onSeek(targetRatio * safeDuration);
      }
      scheduleFrame();
    },
    [computePointerMetrics, onSeek, safeDuration, scheduleFrame]
  );

  const handlePointerLeave = useCallback(() => {
    if (pointerRef.current.dragging) return;
    pointerRef.current.hovering = false;
    setHoverUi((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    scheduleFrame();
  }, [scheduleFrame]);

  const handleKeyDown = useCallback(
    (event) => {
      if (!isSeekable) return;
      const step = event.shiftKey ? 10 : 5;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onSeek(clamp(safeCurrentTime + step, 0, safeDuration));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onSeek(clamp(safeCurrentTime - step, 0, safeDuration));
      } else if (event.key === 'Home') {
        event.preventDefault();
        onSeek(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        onSeek(safeDuration);
      }
    },
    [isSeekable, onSeek, safeCurrentTime, safeDuration]
  );

  const displayedCurrent = hoverUi.dragging && safeDuration > 0
    ? hoverUi.ratio * safeDuration
    : safeCurrentTime;

  const hoverTimeLabel = safeDuration > 0
    ? formatTime(hoverUi.ratio * safeDuration)
    : `${Math.round(hoverUi.ratio * 100)}%`;

  // Clamp tooltip inside container edges so it never overflows left or right
  const tooltipLeft = clamp(hoverUi.px, 28, Math.max(28, hoverUi.width - 28));

  const modeLabel = isPlaying
    ? analyserNode && activeSource !== 'youtube'
      ? 'LIVE FFT'
      : `${clamp(Number(track?.bpm) || 110, 50, 200)} BPM`
    : 'STANDBY';

  return (
    <div
      style={{
        width: '100%',
        padding: '0 6px',
        boxSizing: 'border-box',
        userSelect: 'none',
      }}
    >
      <div
        ref={containerRef}
        role="slider"
        tabIndex={isSeekable ? 0 : -1}
        aria-label="Audio waveform scrubber"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration)}
        aria-valuenow={Math.round(displayedCurrent)}
        aria-valuetext={`${formatTime(displayedCurrent)} of ${safeDuration > 0 ? formatTime(safeDuration) : 'unknown duration'}`}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerUp={(e) => finishDrag(e, true)}
        onPointerCancel={(e) => finishDrag(e, false)}
        onPointerLeave={handlePointerLeave}
        onKeyDown={handleKeyDown}
        style={{
          position: 'relative',
          width: '100%',
          height: CANVAS_HEIGHT,
          cursor: isSeekable ? (hoverUi.dragging ? 'grabbing' : 'pointer') : 'default',
          touchAction: 'none',
          outline: 'none',
          borderRadius: 10,
        }}
      >
        <canvas
          ref={canvasRef}
          style={{
            display: 'block',
            width: '100%',
            height: CANVAS_HEIGHT,
            pointerEvents: 'none',
          }}
        />

        {hoverUi.visible && (
          <div
            style={{
              position: 'absolute',
              top: 2,
              left: tooltipLeft,
              transform: 'translateX(-50%)',
              padding: '2px 7px',
              borderRadius: 999,
              background: 'rgba(10, 12, 20, 0.88)',
              border: `1px solid ${rgba(accentRgb, hoverUi.dragging ? 0.85 : 0.45)}`,
              boxShadow: `0 4px 12px rgba(0,0,0,0.45), 0 0 10px ${rgba(accentRgb, 0.25)}`,
              color: hoverUi.dragging ? '#ffffff' : 'rgba(255,255,255,0.9)',
              fontSize: 10,
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '0.03em',
              lineHeight: '14px',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {hoverTimeLabel}
          </div>
        )}
      </div>

      {/* Reference-matched crisp centered timestamp + % badge right underneath the playhead */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          marginTop: 2,
          whiteSpace: 'nowrap',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          fontVariantNumeric: 'tabular-nums',
          fontSize: 11.5,
          lineHeight: '14px',
          letterSpacing: '0.06em',
          color: 'rgba(241, 245, 249, 0.82)',
        }}
      >
        <button
          type="button"
          onClick={() => safeDuration > 0 && setShowRemaining((prev) => !prev)}
          disabled={safeDuration <= 0}
          title={safeDuration > 0 ? (showRemaining ? 'Show total duration' : 'Show remaining time') : undefined}
          style={{
            background: 'transparent',
            border: 'none',
            padding: 0,
            color: 'inherit',
            font: 'inherit',
            letterSpacing: 'inherit',
            cursor: safeDuration > 0 ? 'pointer' : 'default',
          }}
        >
          {formatTime(displayedCurrent)} /{' '}
          {safeDuration > 0
            ? showRemaining
              ? `-${formatTime(Math.max(0, safeDuration - displayedCurrent))}`
              : formatTime(safeDuration)
            : 'LIVE'}
        </button>
        {safeDuration > 0 ? (
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 9999,
              background: 'rgba(255, 90, 0, 0.16)',
              border: '1px solid rgba(255, 90, 0, 0.38)',
              color: '#FFBA94',
              letterSpacing: '0.02em',
            }}
          >
            {Math.round(clamp((displayedCurrent / safeDuration) * 100, 0, 100))}%
          </span>
        ) : null}
      </div>
    </div>
  );
}
