/**
 * Doer OS - Music-Reactive Cosmic HUD Overlays for Media Orbit
 * Renders:
 *  1. Flowing harmonic stardust wave ribbons curving behind the centerpiece orbit & title
 *  2. Left & right miniature hairline telemetry oscilloscope boxes with live sine waves
 * Driven exclusively from reactiveRef inside requestAnimationFrame (zero React re-renders).
 */

import React, { useEffect, useRef } from 'react';

function drawMiniScope(canvas, phase, amp, freqA, freqB, tintHex) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 88;
  const h = canvas.clientHeight || 44;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const cy = h * 0.5;
  // Subtle baseline crosshair
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(4, cy);
  ctx.lineTo(w - 4, cy);
  ctx.stroke();

  // Secondary faint ghost harmonic
  ctx.strokeStyle = 'rgba(255, 175, 128, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 4; x <= w - 4; x += 2) {
    const u = (x - 4) / Math.max(1, w - 8);
    const env = Math.sin(Math.PI * u);
    const y = cy + Math.sin(u * Math.PI * 2 * freqB - phase * 1.15) * (h * 0.28 * amp * env);
    if (x === 4) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Primary glowing telemetry orange sine wave
  ctx.save();
  ctx.strokeStyle = tintHex;
  ctx.lineWidth = 1.65;
  ctx.shadowColor = 'rgba(255, 90, 0, 0.78)';
  ctx.shadowBlur = 7;
  ctx.beginPath();
  for (let x = 4; x <= w - 4; x += 2) {
    const u = (x - 4) / Math.max(1, w - 8);
    const env = Math.sin(Math.PI * u);
    const y = cy + Math.sin(u * Math.PI * 2 * freqA + phase * 1.35) * (h * 0.34 * amp * env);
    if (x === 4) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

export function MediaOrbitMiniScope({
  reactiveRef,
  side = 'left',
  label = 'SYNAPSE',
  isPlaying = false,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      rafId = window.requestAnimationFrame(tick);
      const r = reactiveRef?.current;
      const energy = r ? (side === 'left' ? r.bass * 0.65 + r.mid * 0.35 : r.mid * 0.45 + r.treble * 0.55) : 0.14;
      const phase = r ? r.phase : performance.now() * 0.002;
      const amp = Math.min(1, Math.max(0.22, (isPlaying ? 0.32 : 0.18) + energy * (isPlaying ? 0.85 : 0.2)));
      drawMiniScope(
        canvasRef.current,
        side === 'left' ? phase : -phase * 1.15,
        amp,
        side === 'left' ? 1.55 : 2.15,
        side === 'left' ? 2.6 : 3.2,
        '#FF5A00',
      );
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, reactiveRef, side]);

  return (
    <div
      className={`media-orbit-scope media-orbit-scope-${side}`}
      aria-hidden="true"
    >
      <span className="media-orbit-scope-corner tl" />
      <span className="media-orbit-scope-corner tr" />
      <span className="media-orbit-scope-corner bl" />
      <span className="media-orbit-scope-corner br" />
      <canvas ref={canvasRef} className="media-orbit-scope-canvas" />
      <span className="media-orbit-scope-label">{label}</span>
    </div>
  );
}

export function MediaOrbitRibbonBackdrop({ reactiveRef, ambientTint = '#7c3aed', isPlaying = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      rafId = window.requestAnimationFrame(tick);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 720;
      const h = canvas.clientHeight || 420;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const r = reactiveRef?.current || { bass: 0.12, mid: 0.1, treble: 0.08, energy: 0.1, phase: 0 };
      const phase = r.phase * 0.42;
      const ampScale = isPlaying ? 1 + r.bass * 1.1 : 0.45;

      // 1. Subtle concentric gravitational / cosmic wave ripples expanding from Saturn's ring plane
      const cx = w * 0.5;
      const cy = h * 0.52;
      const tiltAngle = -0.2367; // matches saturn-real.png (-13.56 deg)
      const rippleCount = 4;
      const waveRate = isPlaying ? 0.16 : 0.065;
      const waveBase = (performance.now() * 0.001 * waveRate) % 1;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tiltAngle);
      for (let i = 0; i < rippleCount; i += 1) {
        const life = (waveBase + i / rippleCount) % 1; // 0 (ring edge) -> 1 (deep space)
        const rx = Math.min(w * 0.54, w * (0.26 + life * 0.32));
        const ry = rx * (0.245 + life * 0.03);
        const fadeIn = Math.min(1, life * 4.5);
        const fadeOut = Math.pow(1 - life, 1.85);
        const alpha = fadeIn * fadeOut * ((isPlaying ? 0.2 : 0.1) + r.bass * 0.18 + r.beat * 0.12);
        if (alpha <= 0.005) continue;

        ctx.strokeStyle = i % 2 === 0
          ? `rgba(255, 168, 108, ${alpha.toFixed(3)})`
          : `rgba(150, 208, 255, ${(alpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = i % 2 === 0 ? 1.15 : 0.9;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // 2. Draw 3 delicate flowing cosmic stardust wave ribbons arcing across the lower nebula behind the ring & title
      const strands = [
        { color: 'rgba(255, 130, 62, 0.24)', width: 1.2, yBase: h * 0.78, freq: 1.8, shift: 0, amp: 24 * ampScale },
        { color: 'rgba(255, 198, 150, 0.18)', width: 0.9, yBase: h * 0.81, freq: 2.35, shift: 1.3, amp: 18 * ampScale },
        { color: ambientTint.startsWith('#') ? `${ambientTint}42` : 'rgba(139, 92, 246, 0.22)', width: 1.1, yBase: h * 0.74, freq: 1.35, shift: 2.5, amp: 30 * ampScale },
      ];

      for (const s of strands) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const u = x / Math.max(1, w);
          const arch = Math.sin(u * Math.PI) * 0.9;
          const y =
            s.yBase +
            Math.sin(u * Math.PI * s.freq + phase + s.shift) * s.amp * arch -
            Math.sin(u * Math.PI * 2) * (12 * r.mid);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Sparkling micro-dust particles riding along the primary ribbon
        if (s.shift === 0) {
          ctx.fillStyle = `rgba(255, 196, 140, ${(0.28 + r.treble * 0.55).toFixed(3)})`;
          for (let i = 0; i < 28; i += 1) {
            const u = (i + 0.5) / 28;
            const x = u * w + Math.sin(phase * 0.7 + i * 1.9) * 8;
            const arch = Math.sin(u * Math.PI) * 0.9;
            const scatter = Math.sin(i * 4.3 + phase * 1.4) * (10 + r.energy * 18);
            const y = s.yBase + Math.sin(u * Math.PI * s.freq + phase + s.shift) * s.amp * arch + scatter;
            const rad = 0.7 + (i % 3 === 0 ? 0.9 : 0.3) + r.beat * 0.6;
            ctx.beginPath();
            ctx.arc(x, y, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [ambientTint, isPlaying, reactiveRef]);

  return (
    <canvas
      ref={canvasRef}
      className="media-orbit-ribbon-backdrop"
      aria-hidden="true"
    />
  );
}
