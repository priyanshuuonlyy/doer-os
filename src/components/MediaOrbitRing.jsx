/**
 * Doer OS - Photorealistic Saturn + Live 3D Keplerian Ring Particles & Comets
 * Combines our true 32-bit RGBA transparent NASA Cassini-style saturn-real.png
 * with dual depth-sorted HTML5 <canvas> layers (rear z<0 behind Saturn, front z>=0 in front):
 *  - 460 Keplerian ice-crystal ring particles orbiting with ω ∝ r^-1.5 (inner orbits faster!)
 *  - Luminous sweeping specular sunlight glint traveling across the rings
 *  - Shepherd moon Prometheus (2.313 R_s, T = 14.7 h) + 3 eccentric comets (Kepler + vis-viva)
 *    with glowing anti-sunward ion (blue-cyan) + dust (amber) tails & eclipse shadow dimming!
 */

import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import {
  SATURN_ORBITERS,
  buildRingIceParticles,
  orbitalPeriodSeconds,
  projectSaturnPoint,
  sampleKeplerOrbit,
} from '../services/saturnOrbitalMechanics.js';
import { MEDIA_ORBIT_DEFAULT_COVER, getTrackThumbnail } from '../services/mediaOrbitStore.js';

const STYLE_TAG_ID = 'doer-real-saturn-kepler-styles';
const SATURN_ASSET_URL = './assets/saturn-real.png';
const SATURN_FRONT_RING_URL = './assets/saturn-front-ring.png';

// Time acceleration: 1 real second = 2,200 orbital seconds (~36 min/s) for calm majestic motion
const SIM_TIME_SCALE = 2200;

const SATURN_CSS = `
@keyframes doerRealSaturnDrift {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-4px); }
}

.doer-real-saturn-btn:hover .doer-real-saturn-overlay,
.doer-real-saturn-btn:focus-visible .doer-real-saturn-overlay {
  opacity: 1 !important;
  transform: scale(1) !important;
}

.doer-real-saturn-btn:focus-visible {
  outline: 2px solid rgba(255, 90, 0, 0.75);
  outline-offset: 6px;
}

@media (prefers-reduced-motion: reduce) {
  .doer-real-saturn-drift {
    animation: none !important;
  }
}
`;

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_TAG_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_TAG_ID;
  style.textContent = SATURN_CSS;
  document.head.appendChild(style);
}

// Sun sits in the upper-left direction (-0.78, -0.52, +0.34); tails ALWAYS point anti-sunward!
const SUN_DIR = { x: -0.78, y: -0.52, z: 0.34 };

function drawSceneLayer(ctx, w, h, cx, cy, pxPerRs, simSec, particles, isFront, rollRad, pitchRad, bassBoost, trebleBoost) {
  ctx.clearRect(0, 0, w, h);

  // 1. Keplerian Ice-Crystal Ring Particles (true ω ∝ r^-1.5 differential rotation!)
  const glintAngle = (simSec * 0.00018) % (Math.PI * 2);
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    const theta = p.angle + p.omega * simSec;
    const x = Math.cos(theta) * p.rRs;
    const z = Math.sin(theta) * p.rRs;
    const y = p.yOffset + Math.sin(theta * 3 + simSec * 0.0008 + p.phase) * 0.012 * bassBoost;

    const proj = projectSaturnPoint(x, y, z, cx, cy, pxPerRs, rollRad, pitchRad);
    const belongsHere = isFront ? proj.depth >= 0 : proj.depth < 0;
    if (!belongsHere) continue;

    // Planetary shadow eclipse cone cast toward lower-right rear (opposite upper-left Sun)
    let shadowMul = 1.0;
    if (!isFront && x > 0.08 && z < -0.15) {
      const distFromAxis = Math.abs(x * 0.45 + z * 0.89);
      if (distFromAxis < 1.05) shadowMul = 0.24;
    }

    // Sweeping specular sunlight wave rotating smoothly across the ring plane
    const dAng = Math.cos(theta - glintAngle);
    const glint = dAng > 0.65 ? Math.pow((dAng - 0.65) / 0.35, 2) * 0.55 : 0;

    const alpha = Math.min(1, (p.baseAlpha * (0.72 + trebleBoost * 0.38) + glint) * shadowMul);
    const r = p.size * proj.scale * (1 + glint * 0.55);

    const gVal = Math.round(188 + p.warm * 42);
    const bVal = Math.round(140 + (1 - p.warm) * 70);
    ctx.fillStyle = glint > 0.2
      ? `rgba(255, 244, 224, ${alpha.toFixed(3)})`
      : `rgba(255, ${gVal}, ${bVal}, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(proj.sx, proj.sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Real shepherd moon Prometheus + 3 Eccentric Comets (Kepler + vis-viva!)
  for (let i = 0; i < SATURN_ORBITERS.length; i += 1) {
    const orb = SATURN_ORBITERS[i];
    const pos = sampleKeplerOrbit(orb, simSec);
    const proj = projectSaturnPoint(pos.x, pos.y, pos.z, cx, cy, pxPerRs, rollRad, pitchRad);
    const belongsHere = isFront ? proj.depth >= 0 : proj.depth < 0;

    // Subtle trailing orbital wake arc (~35 deg behind comet) scaled to exact Keplerian period
    if (orb.kind === 'comet') {
      ctx.save();
      ctx.beginPath();
      const periodSec = orbitalPeriodSeconds(orb.aRs);
      const wakeSec = periodSec * 0.1;
      const steps = 20;
      let started = false;
      for (let s = 0; s <= steps; s += 1) {
        const offsetSec = -((steps - s) / steps) * wakeSec;
        const samp = sampleKeplerOrbit(orb, simSec + offsetSec);
        const sp = projectSaturnPoint(samp.x, samp.y, samp.z, cx, cy, pxPerRs, rollRad, pitchRad);
        const segMatches = isFront ? sp.depth >= 0 : sp.depth < 0;
        if (!segMatches) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(sp.sx, sp.sy);
          started = true;
        } else {
          ctx.lineTo(sp.sx, sp.sy);
        }
      }
      ctx.strokeStyle = isFront ? 'rgba(190, 228, 255, 0.24)' : 'rgba(190, 228, 255, 0.10)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
    }

    if (!belongsHere) continue;

    // Shadow dimming if passing behind planet
    const shadowMul = !isFront && pos.x > 0.1 && pos.z < -0.2 && Math.abs(pos.y) < 0.9 ? 0.35 : 1.0;

    if (orb.kind === 'moon') {
      // Shepherd moon Prometheus gliding near the F ring
      ctx.save();
      ctx.fillStyle = `rgba(255, 232, 200, ${(0.9 * shadowMul).toFixed(2)})`;
      ctx.shadowColor = 'rgba(255, 196, 140, 0.7)';
      ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy, 2.3 * proj.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    // Comet glowing anti-sunward Ion tail + curved amber Dust tail!
    // Tail length scales brighter when closer to periapsis (higher vis-viva velocity!)
    const speedFactor = Math.min(1.6, Math.max(0.75, pos.speedKmS / 14));
    const tailLenPx = 56 * speedFactor * proj.scale * (0.9 + bassBoost * 0.28);

    // Ion tail vector points strictly anti-sunward (-SUN_DIR)
    const antiProj = projectSaturnPoint(
      pos.x - SUN_DIR.x * 0.5,
      pos.y - SUN_DIR.y * 0.5,
      pos.z - SUN_DIR.z * 0.5,
      cx,
      cy,
      pxPerRs,
      rollRad,
      pitchRad,
    );
    const dx = antiProj.sx - proj.sx;
    const dy = antiProj.sy - proj.sy;
    const mag = Math.hypot(dx, dy) || 1;
    const ux = dx / mag;
    const uy = dy / mag;

    // Blue-cyan straight ion tail
    const ionGrad = ctx.createLinearGradient(
      proj.sx,
      proj.sy,
      proj.sx + ux * tailLenPx,
      proj.sy + uy * tailLenPx,
    );
    ionGrad.addColorStop(0, `rgba(190, 235, 255, ${(0.85 * shadowMul).toFixed(2)})`);
    ionGrad.addColorStop(0.35, `rgba(110, 196, 255, ${(0.42 * shadowMul).toFixed(2)})`);
    ionGrad.addColorStop(1, 'rgba(110, 196, 255, 0)');
    ctx.save();
    ctx.strokeStyle = ionGrad;
    ctx.lineWidth = 2.0 * proj.scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(proj.sx, proj.sy);
    ctx.lineTo(proj.sx + ux * tailLenPx, proj.sy + uy * tailLenPx);
    ctx.stroke();

    // Slightly swept amber dust tail (curved trail behind velocity direction)
    const dustGrad = ctx.createLinearGradient(
      proj.sx,
      proj.sy,
      proj.sx + (ux * 0.86 - uy * 0.22) * tailLenPx * 0.78,
      proj.sy + (uy * 0.86 + ux * 0.22) * tailLenPx * 0.78,
    );
    dustGrad.addColorStop(0, `rgba(255, 190, 128, ${(0.68 * shadowMul).toFixed(2)})`);
    dustGrad.addColorStop(1, 'rgba(255, 120, 48, 0)');
    ctx.strokeStyle = dustGrad;
    ctx.lineWidth = 3.2 * proj.scale;
    ctx.beginPath();
    ctx.moveTo(proj.sx, proj.sy);
    ctx.quadraticCurveTo(
      proj.sx + ux * tailLenPx * 0.35,
      proj.sy + uy * tailLenPx * 0.35,
      proj.sx + (ux * 0.86 - uy * 0.22) * tailLenPx * 0.78,
      proj.sy + (uy * 0.86 + ux * 0.22) * tailLenPx * 0.78,
    );
    ctx.stroke();

    // Crisp luminous comet coma halo + nucleus
    const comaGrad = ctx.createRadialGradient(proj.sx, proj.sy, 0, proj.sx, proj.sy, 10 * proj.scale);
    comaGrad.addColorStop(0, `rgba(255, 252, 245, ${(0.95 * shadowMul).toFixed(2)})`);
    comaGrad.addColorStop(0.32, `rgba(170, 226, 255, ${(0.55 * shadowMul).toFixed(2)})`);
    comaGrad.addColorStop(1, 'rgba(110, 190, 255, 0)');
    ctx.fillStyle = comaGrad;
    ctx.beginPath();
    ctx.arc(proj.sx, proj.sy, 10 * proj.scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = 'rgba(190, 236, 255, 0.98)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = `rgba(255, 250, 242, ${(1.0 * shadowMul).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(proj.sx, proj.sy, 3.0 * proj.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export default function MediaOrbitRing({
  track,
  isPlaying = false,
  size = 264,
  reactiveRef = null,
  currentTime = 0,
  duration = 0,
  onTogglePlay,
}) {
  const [failed, setFailed] = useState(false);
  const [frontRingFailed, setFrontRingFailed] = useState(false);
  const [coverSrc, setCoverSrc] = useState(() => getTrackThumbnail(track));
  const [coverFailed, setCoverFailed] = useState(false);
  const backCanvasRef = useRef(null);
  const frontCanvasRef = useRef(null);
  const particlesRef = useRef(null);
  const tiltRef = useRef({ pitchOffset: 0, rollOffset: 0, targetPitch: 0, targetRoll: 0 });
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const reactiveSourceRef = useRef(reactiveRef);
  reactiveSourceRef.current = reactiveRef;

  useEffect(() => {
    const next = getTrackThumbnail(track);
    setCoverSrc(next);
    setCoverFailed(!next || next === MEDIA_ORBIT_DEFAULT_COVER && !track?.coverUrl && !track?.thumbnail);
  }, [track]);

  if (!particlesRef.current) {
    particlesRef.current = buildRingIceParticles(460);
  }

  useEffect(() => {
    ensureStyles();
  }, []);

  // Subtle interactive 3D viewing parallax across the stage
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onMove = (e) => {
      const nx = (e.clientX / (window.innerWidth || 1280) - 0.5) * 2;
      const ny = (e.clientY / (window.innerHeight || 720) - 0.5) * 2;
      tiltRef.current.targetRoll = nx * 0.05;
      tiltRef.current.targetPitch = ny * 0.08;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  const safeDur = Number.isFinite(Number(duration)) && Number(duration) > 0 && Number(duration) <= 172800
    ? Number(duration)
    : 0;
  const progressFrac = safeDur > 0 ? Math.min(1, Math.max(0, (Number(currentTime) || 0) / safeDur)) : 0;
  const arcR = 49;
  const arcCircumference = 2 * Math.PI * arcR;
  const arcDashOffset = arcCircumference * (1 - progressFrac);
  const beadAngle = progressFrac * Math.PI * 2 - Math.PI / 2;
  const beadX = 50 + arcR * Math.cos(beadAngle);
  const beadY = 50 + arcR * Math.sin(beadAngle);

  const safeSize = Math.max(120, Number(size) || 264);
  const isCompact = safeSize <= 145;
  // Slightly wider canvas stage so eccentric comets sweep gracefully around Saturn without clipping
  const saturnW = isCompact ? Math.round(safeSize * 1.55) : Math.min(580, Math.round(safeSize * 2.18));
  const saturnH = Math.round(saturnW / (1061 / 448));
  const canvasW = isCompact ? saturnW : Math.round(saturnW * 1.24);
  const canvasH = isCompact ? saturnH : Math.round(saturnH * 1.56);
  const iconSize = Math.max(16, Math.round(safeSize * 0.1));

  // Dual depth-sorted 60fps Keplerian particle & comet loop
  useEffect(() => {
    if (isCompact) return undefined;
    let rafId = 0;
    let simSec = 0;
    let lastTs = performance.now();

    const tick = (now) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      // Read live audio reactivity directly in memory from reactiveRef (ZERO forced getComputedStyle!)
      const rState = reactiveSourceRef.current?.current;
      const bassBoost = rState ? rState.bass : isPlayingRef.current ? 0.3 : 0.08;
      const midBoost = rState ? rState.mid : isPlayingRef.current ? 0.25 : 0.08;
      const trebleBoost = rState ? rState.treble : isPlayingRef.current ? 0.22 : 0.06;
      const beatBoost = rState ? rState.beat : 0.04;

      // Orbit gracefully at all times; couple orbital speed smoothly to live track energy!
      const speedMult = isPlayingRef.current
        ? 0.92 + midBoost * 0.52 + beatBoost * 0.28
        : 0.42;
      simSec += dt * SIM_TIME_SCALE * speedMult;

      // Smooth pointer parallax easing
      const t = tiltRef.current;
      t.rollOffset += (t.targetRoll - t.rollOffset) * 0.05;
      t.pitchOffset += (t.targetPitch - t.pitchOffset) * 0.05;

      const back = backCanvasRef.current;
      const front = frontCanvasRef.current;
      if (!back || !front) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (back.width !== Math.round(canvasW * dpr) || back.height !== Math.round(canvasH * dpr)) {
        back.width = Math.round(canvasW * dpr);
        back.height = Math.round(canvasH * dpr);
        front.width = Math.round(canvasW * dpr);
        front.height = Math.round(canvasH * dpr);
      }

      const bCtx = back.getContext('2d');
      const fCtx = front.getContext('2d');
      if (!bCtx || !fCtx) return;

      bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cx = canvasW / 2;
      // Align 1 R_s, roll, and pitch directly to measured pixel geometry of saturn-real.png
      // (left tip (10,344) -> right tip (1051,93), tip center y=218.5 vs 224, Cassini gap r=447px)
      const cy = canvasH / 2 - saturnH * 0.012;
      const pxPerRs = saturnW * 0.2117;
      const rollRad = -0.2367 + t.rollOffset;
      const pitchRad = 0.248 + t.pitchOffset;

      drawSceneLayer(
        bCtx,
        canvasW,
        canvasH,
        cx,
        cy,
        pxPerRs,
        simSec,
        particlesRef.current,
        false,
        rollRad,
        pitchRad,
        bassBoost,
        trebleBoost,
      );
      drawSceneLayer(
        fCtx,
        canvasW,
        canvasH,
        cx,
        cy,
        pxPerRs,
        simSec,
        particlesRef.current,
        true,
        rollRad,
        pitchRad,
        bassBoost,
        trebleBoost,
      );
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [canvasH, canvasW, isCompact, saturnW]);

  return (
    <div
      className="doer-real-saturn-drift"
      style={{
        position: 'relative',
        width: canvasW,
        height: canvasH,
        maxWidth: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        background: 'transparent',
        userSelect: 'none',
        animation: 'doerRealSaturnDrift 9s ease-in-out infinite',
        willChange: 'transform',
      }}
    >
      {/* Layer 1: Rear Keplerian ring ice particles & comets behind Saturn (z < 0) */}
      {!isCompact && (
        <canvas
          ref={backCanvasRef}
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            zIndex: 1,
          }}
        />
      )}

      {/* Layer 2: True RGBA transparent photorealistic NASA Cassini-style Saturn */}
      <button
        type="button"
        className="doer-real-saturn-btn"
        onClick={onTogglePlay}
        aria-label={isPlaying ? `Pause ${track?.title || 'track'}` : `Play ${track?.title || 'track'}`}
        style={{
          position: 'relative',
          zIndex: 2,
          width: saturnW,
          height: saturnH,
          padding: 0,
          border: 'none',
          background: 'transparent',
          cursor: onTogglePlay ? 'pointer' : 'default',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: 'scale(calc(1 + var(--react-bass, 0.05) * 0.035))',
        }}
      >
        {!failed ? (
          <div style={{ position: 'relative', width: '100%', height: '100%', pointerEvents: 'none' }}>
            {/* Base photorealistic Saturn (rings, wings & planet globe fallback) */}
            <img
              src={SATURN_ASSET_URL}
              alt="Saturn in deep space"
              draggable={false}
              onError={() => setFailed(true)}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                display: 'block',
                zIndex: 1,
                filter:
                  'brightness(calc(0.96 + var(--react-energy, 0.06) * 0.2)) saturate(calc(1.0 + var(--react-mid, 0.06) * 0.14)) drop-shadow(0 0 26px rgba(255, 198, 138, 0.16))',
              }}
            />

            {/* Current playing song album art embedded inside Saturn's exact planetary sphere */}
            {!coverFailed && coverSrc ? (
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '49.78%',
                  width: '40.15%',
                  height: '95.1%',
                  transform: 'translate(-50%, -50%)',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  zIndex: 2,
                  boxShadow:
                    '0 0 22px rgba(255, 196, 138, 0.24), inset 0 0 0 1px rgba(255, 224, 184, 0.22)',
                }}
              >
                <img
                  src={coverSrc}
                  alt=""
                  draggable={false}
                  onLoad={(e) => {
                    if (
                      e.currentTarget.naturalWidth > 0 &&
                      e.currentTarget.naturalWidth <= 120 &&
                      coverSrc !== MEDIA_ORBIT_DEFAULT_COVER
                    ) {
                      setCoverSrc(MEDIA_ORBIT_DEFAULT_COVER);
                    }
                  }}
                  onError={() => {
                    if (coverSrc !== MEDIA_ORBIT_DEFAULT_COVER) {
                      setCoverSrc(MEDIA_ORBIT_DEFAULT_COVER);
                    } else {
                      setCoverFailed(true);
                    }
                  }}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                    opacity: 0.94,
                    transform: coverSrc.includes('/hqdefault.jpg') ? 'scale(1.36)' : 'none',
                    filter: 'brightness(calc(0.94 + var(--react-energy, 0.06) * 0.18)) contrast(1.06)',
                    transition: 'opacity 220ms ease',
                  }}
                />
                {/* Spherical lighting terminator: sunlit upper-left rim + lower-right nightside */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: '50%',
                    background:
                      'radial-gradient(circle at 28% 24%, rgba(255, 232, 198, 0.22) 0%, rgba(0, 0, 0, 0) 44%, rgba(5, 6, 12, 0.42) 76%, rgba(2, 3, 8, 0.78) 100%)',
                    boxShadow: 'inset 8px 6px 18px rgba(255, 220, 174, 0.2)',
                    pointerEvents: 'none',
                  }}
                />
              </div>
            ) : null}

            {/* Luminous Orbital Completion Progress Arc hugging Saturn's sphere rim */}
            {!isCompact && safeDur > 0 ? (
              <svg
                viewBox="0 0 100 100"
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '49.78%',
                  width: '41.4%',
                  height: '98%',
                  transform: 'translate(-50%, -50%)',
                  zIndex: 2.5,
                  pointerEvents: 'none',
                  overflow: 'visible',
                }}
              >
                <defs>
                  <filter id="doerOrbitArcGlow" x="-40%" y="-40%" width="180%" height="180%">
                    <feGaussianBlur stdDeviation="1.4" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <circle
                  cx="50"
                  cy="50"
                  r={arcR}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.14)"
                  strokeWidth="0.9"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={arcR}
                  fill="none"
                  stroke="#FF5A00"
                  strokeWidth="1.45"
                  strokeLinecap="round"
                  strokeDasharray={arcCircumference}
                  strokeDashoffset={arcDashOffset}
                  transform="rotate(-90 50 50)"
                  filter="url(#doerOrbitArcGlow)"
                  style={{ transition: 'stroke-dashoffset 220ms linear' }}
                />
                {progressFrac > 0.002 ? (
                  <circle
                    cx={beadX}
                    cy={beadY}
                    r="2.1"
                    fill="#FFFFFF"
                    stroke="#FF5A00"
                    strokeWidth="0.9"
                    filter="url(#doerOrbitArcGlow)"
                  />
                ) : null}
              </svg>
            ) : null}

            {/* Real Cassini Saturn front ring crossing cleanly IN FRONT of the song cover sphere */}
            {!frontRingFailed && !coverFailed && coverSrc ? (
              <img
                src={SATURN_FRONT_RING_URL}
                alt=""
                aria-hidden="true"
                draggable={false}
                onError={() => setFrontRingFailed(true)}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  display: 'block',
                  zIndex: 3,
                  filter: 'brightness(calc(0.98 + var(--react-energy, 0.06) * 0.2))',
                  pointerEvents: 'none',
                }}
              />
            ) : null}
          </div>
        ) : (
          <div
            style={{
              width: Math.round(safeSize * 0.65),
              height: Math.round(safeSize * 0.65),
              borderRadius: '50%',
              background: 'radial-gradient(circle at 30% 28%, #f5dcb4, #9c7448 60%, #1c130d)',
            }}
          />
        )}

        {/* Minimal floating Play/Pause pill visible on hover or pause */}
        <div
          className="doer-real-saturn-overlay"
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 4,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            opacity: isPlaying ? 0 : 0.82,
            transform: isPlaying ? 'scale(0.9)' : 'scale(1)',
            transition: 'opacity 220ms ease, transform 220ms ease',
          }}
        >
          <div
            style={{
              width: Math.max(34, Math.round(safeSize * 0.16)),
              height: Math.max(34, Math.round(safeSize * 0.16)),
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(6, 8, 16, 0.56)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1px solid rgba(255, 224, 184, 0.42)',
              boxShadow: '0 8px 28px rgba(0,0,0,0.45)',
              color: '#FFFFFF',
            }}
          >
            {isPlaying ? (
              <Pause size={iconSize} fill="#ffffff" />
            ) : (
              <Play size={iconSize} fill="#ffffff" style={{ marginLeft: 2 }} />
            )}
          </div>
        </div>
      </button>

      {/* Layer 3: Front Keplerian ring ice particles, sunlight glint, Prometheus & comets (z >= 0) */}
      {!isCompact && (
        <canvas
          ref={frontCanvasRef}
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            zIndex: 3,
          }}
        />
      )}
    </div>
  );
}
