import { useEffect, useRef } from 'react';
import { getCosmicBus } from '../services/cosmicNeuralBus.js';

const STAR_PALETTE = [
  '255, 255, 255', // crisp ice white
  '255, 255, 255',
  '208, 232, 255', // Spitzer sapphire starlight
  '138, 240, 222', // Comet/Doer cool teal speck
  '255, 214, 165', // warm amber giant
  '255, 166, 138', // crimson dust ember
];

const SECTOR_WARP_TINTS = {
  chat: '124, 243, 215',
  home: '175, 218, 255',
  voice: '255, 184, 140',
  run: '255, 124, 92',
  apps: '255, 202, 136',
  research: '76, 182, 255',
  media: '198, 160, 255',
  pages: '112, 234, 255',
  gesture: '0, 229, 170',
  legal: '110, 156, 255',
  mesh: '180, 128, 255',
  mars: '255, 118, 68',
  zen: '148, 240, 224',
};

function createStars(count) {
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    // Skew depth distribution toward distant pinpoints for realistic cosmos density.
    const rawDepth = Math.random();
    const z = 0.14 + Math.pow(rawDepth, 1.55) * 0.86;
    const isGuide = rawDepth > 0.92;
    const paletteIndex =
      rawDepth > 0.65
        ? Math.floor(Math.random() * STAR_PALETTE.length)
        : Math.floor(Math.random() * 3);

    stars.push({
      x: Math.random(),
      y: Math.random(),
      z,
      radius: isGuide ? 1.25 + z * 1.15 : 0.42 + z * 0.95,
      baseAlpha: isGuide ? 0.62 + Math.random() * 0.32 : 0.24 + z * 0.56,
      twinkleSpeed: 0.45 + Math.random() * 1.45,
      twinklePhase: Math.random() * Math.PI * 2,
      driftAngle: -0.18 + (Math.random() - 0.5) * 0.14,
      color: STAR_PALETTE[paletteIndex],
      isGuide,
    });
  }
  return stars;
}

/**
 * Full-viewport 2D canvas starfield synced with pointer parallax, scroll warp,
 * 680ms radial Hyperspace Star-Streak sector transitions, and 432Hz audio shimmer.
 * Uses mutable refs only so 60/120Hz motion never triggers React re-renders.
 */
function CosmosStarfield({ paused = false, zenActive = false, starCount = 270 }) {
  const canvasRef = useRef(null);
  const pausedRef = useRef(paused);
  const zenRef = useRef(zenActive);

  pausedRef.current = paused;
  zenRef.current = zenActive;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') {
      return undefined;
    }

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      return undefined;
    }

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReducedMotion = Boolean(motionQuery?.matches);

    const handleMotionChange = (event) => {
      prefersReducedMotion = event.matches;
    };
    motionQuery?.addEventListener?.('change', handleMotionChange);

    const stars = createStars(starCount);
    const state = {
      width: window.innerWidth || 1280,
      height: window.innerHeight || 720,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      targetX: 0,
      targetY: 0,
      currentX: 0,
      currentY: 0,
      scrollBoost: 0,
      lastScrollY: window.scrollY || 0,
      simTime: 0,
      lastFrameTs: 0,
      lastPageId: (window.location.hash || '').replace(/^#\/?/, '').trim().toLowerCase() || null,
      warpRemaining: 0,
      warpDuration: 0.72,
      warpTint: '76, 182, 255',
      skydiveBlend: 0,
    };

    const syncCanvasSize = () => {
      state.width = window.innerWidth || 1280;
      state.height = window.innerHeight || 720;
      state.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(state.width * state.dpr);
      canvas.height = Math.round(state.height * state.dpr);
      canvas.style.width = `${state.width}px`;
      canvas.style.height = `${state.height}px`;
    };

    syncCanvasSize();

    const handlePointerMove = (event) => {
      const halfW = state.width * 0.5 || 1;
      const halfH = state.height * 0.5 || 1;
      state.targetX = (event.clientX - halfW) / halfW;
      state.targetY = (event.clientY - halfH) / halfH;
    };

    const handleScroll = () => {
      const currentY = window.scrollY || 0;
      const delta = currentY - state.lastScrollY;
      state.lastScrollY = currentY;
      state.scrollBoost = Math.max(-18, Math.min(18, state.scrollBoost + delta * 0.08));
    };

    const handleWheel = (event) => {
      state.scrollBoost = Math.max(
        -18,
        Math.min(18, state.scrollBoost + (event.deltaY || 0) * 0.015),
      );
    };

    const handlePageChange = (event) => {
      const nextId = (event?.detail?.pageId || '').trim().toLowerCase();
      if (!nextId) return;
      if (!state.lastPageId) {
        state.lastPageId = nextId;
        return;
      }
      if (nextId !== state.lastPageId) {
        state.lastPageId = nextId;
        if (!prefersReducedMotion) {
          state.warpDuration = 0.72;
          state.warpRemaining = 0.72;
          state.warpTint = SECTOR_WARP_TINTS[nextId] || '124, 243, 215';
        }
      }
    };

    const renderFrame = (timestamp) => {
      if (!state.lastFrameTs) {
        state.lastFrameTs = timestamp;
      }
      const rawDt = Math.min((timestamp - state.lastFrameTs) / 1000, 0.06);
      state.lastFrameTs = timestamp;

      const isMotionFrozen =
        document.hidden || prefersReducedMotion || pausedRef.current;

      if (!isMotionFrozen) {
        state.simTime += rawDt;
      }

      let warpIntensity = 0;
      if (state.warpRemaining > 0 && !prefersReducedMotion && !document.hidden) {
        state.warpRemaining = Math.max(0, state.warpRemaining - rawDt);
        const progress = 1 - state.warpRemaining / state.warpDuration;
        warpIntensity = Math.sin(Math.pow(progress, 0.62) * Math.PI);
      }

      // Pointer parallax eases gently even when star drift is paused; hand steers when active.
      const bus = getCosmicBus();
      const nowMs = Date.now();
      const handLive = Boolean(bus.hand.active && nowMs - bus.hand.updatedAt < 600);
      const voiceLive = Boolean(bus.voice.active || bus.voice.phase !== 'idle');
      const skydiveTarget = bus.voice.skydiveOpen ? 1 : 0;
      state.skydiveBlend += (skydiveTarget - state.skydiveBlend) * (1 - Math.exp(-rawDt * 3.8));

      const targetSteerX = handLive ? bus.hand.normX * 1.15 : state.targetX;
      const targetSteerY = handLive ? bus.hand.normY * 1.15 : state.targetY;
      const ease = 1 - Math.exp(-rawDt * (handLive ? 7.5 : 4.5));
      state.currentX += (targetSteerX - state.currentX) * ease;
      state.currentY += (targetSteerY - state.currentY) * ease;
      state.scrollBoost *= Math.exp(-rawDt * 5.2);

      const { width, height, dpr, simTime, currentX, currentY, scrollBoost, warpTint, skydiveBlend } = state;
      const driftScale = isMotionFrozen ? 0 : 1;
      const zenBoost = zenRef.current ? 1.14 : 1.02;
      const audioEnergy = Math.max(window.__doerAudioEnergy || 0, bus.voice.level || 0);
      const centerX = width * 0.5;
      const centerY = height * 0.46;

      const palmHoverBrake = handLive && bus.hand.mode === 'palm' ? 0.25 : 1;
      const phaseBoost =
        bus.voice.phase === 'thinking'
          ? 0.28
          : bus.voice.phase === 'speaking'
            ? 0.36
            : bus.voice.phase === 'listening'
              ? 0.14
              : 0;
      const skydiveSpeed =
        skydiveBlend > 0.02
          ? skydiveBlend * (0.28 + phaseBoost + (bus.voice.level || 0) * 0.45) * palmHoverBrake
          : 0;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const constellationCandidates = handLive ? [] : null;
      const handX = bus.hand.x;
      const handY = bus.hand.y;

      for (let i = 0; i < stars.length; i += 1) {
        const star = stars[i];
        if (!isMotionFrozen) {
          const speed = (0.0042 + star.z * 0.012) * driftScale;
          star.x = (star.x + Math.cos(star.driftAngle) * speed * rawDt + 1) % 1;
          star.y =
            (star.y +
              (Math.sin(star.driftAngle) * speed - scrollBoost * 0.0018 * star.z) *
                rawDt +
              1) %
            1;
        }

        const radialFlight = Math.max(warpIntensity, skydiveSpeed);
        if ((warpIntensity > 0.01 || skydiveSpeed > 0.01) && !isMotionFrozen) {
          const rxNorm = star.x - 0.5;
          const ryNorm = star.y - 0.46;
          const rDist = Math.hypot(rxNorm, ryNorm) || 0.001;
          const push = (0.16 + star.z * 0.52) * radialFlight * rawDt;
          star.x += (rxNorm / rDist) * push;
          star.y += (ryNorm / rDist) * push;
          if (star.x < 0 || star.x > 1 || star.y < 0 || star.y > 1) {
            const angle = Math.random() * Math.PI * 2;
            const innerR = 0.02 + Math.random() * 0.16;
            star.x = 0.5 + Math.cos(angle) * innerR;
            star.y = 0.46 + Math.sin(angle) * innerR;
          }
        }

        const parallaxX = -currentX * (10 + star.z * 34);
        const parallaxY = -currentY * (8 + star.z * 26);

        let sx = star.x * width + parallaxX;
        let sy = star.y * height + parallaxY;

        if (sx < -4) sx += width + 8;
        if (sx > width + 4) sx -= width + 8;
        if (sy < -4) sy += height + 8;
        if (sy > height + 4) sy -= height + 8;

        if (constellationCandidates) {
          const distToHand = Math.hypot(sx - handX, sy - handY);
          if (distToHand <= 170) {
            constellationCandidates.push({ sx, sy, dist: distToHand });
          }
        }

        const twinkle =
          0.74 + 0.26 * Math.sin(simTime * star.twinkleSpeed + star.twinklePhase);
        const alpha = Math.min(0.98, star.baseAlpha * twinkle * zenBoost);

        const streakDrive = Math.max(warpIntensity, skydiveSpeed * 0.9);
        if (streakDrive > 0.02) {
          const dx = sx - centerX;
          const dy = sy - centerY;
          const dist = Math.hypot(dx, dy) || 1;
          const streakLen = (12 + dist * 0.24) * (0.35 + star.z * 0.95) * streakDrive;
          const tailX = sx - (dx / dist) * streakLen;
          const tailY = sy - (dy / dist) * streakLen;
          const activeStreakTint =
            warpIntensity > skydiveSpeed
              ? warpTint
              : bus.hand.pinching
                ? '0, 229, 170'
                : '56, 189, 248';

          const grad = ctx.createLinearGradient(tailX, tailY, sx, sy);
          grad.addColorStop(0, `rgba(${activeStreakTint}, 0)`);
          grad.addColorStop(0.55, `rgba(${activeStreakTint}, ${Math.min(0.85, alpha * 0.65 * streakDrive)})`);
          grad.addColorStop(1, `rgba(${star.color}, ${Math.min(1, alpha * (1 + streakDrive * 0.4))})`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = Math.max(0.85, star.radius * (0.95 + streakDrive * 0.65));
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        }

        if (star.isGuide) {
          const haloRadius = star.radius * (4.6 + audioEnergy * 2.2);
          const haloAlpha = Math.min(1, alpha * (1 + audioEnergy * 0.28));
          const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloRadius);
          halo.addColorStop(0, `rgba(${star.color}, ${haloAlpha})`);
          halo.addColorStop(0.38, `rgba(${star.color}, ${haloAlpha * 0.34})`);
          halo.addColorStop(1, `rgba(${star.color}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(sx, sy, haloRadius, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = `rgba(${star.color}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // ── Live Hand Constellation Web & Gravity Aura ───────────────────────────
      if (constellationCandidates && constellationCandidates.length) {
        constellationCandidates.sort((a, b) => a.dist - b.dist);
        const nearest = constellationCandidates.slice(0, 10);
        const auraRadius = bus.hand.pinching ? 118 : 88;
        const handTint = bus.hand.pinching ? '0, 229, 170' : '124, 243, 215';
        const aura = ctx.createRadialGradient(handX, handY, 0, handX, handY, auraRadius);
        aura.addColorStop(0, `rgba(${handTint}, ${bus.hand.pinching ? 0.26 : 0.14})`);
        aura.addColorStop(1, `rgba(${handTint}, 0)`);
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(handX, handY, auraRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineWidth = 1;
        for (let i = 0; i < nearest.length; i += 1) {
          const pt = nearest[i];
          const linkAlpha = Math.max(0.06, (1 - pt.dist / 170) * (bus.hand.pinching ? 0.58 : 0.36));
          ctx.strokeStyle = `rgba(${handTint}, ${linkAlpha})`;
          ctx.beginPath();
          ctx.moveTo(handX, handY);
          ctx.lineTo(pt.sx, pt.sy);
          ctx.stroke();

          if (i + 1 < nearest.length) {
            const nextPt = nearest[i + 1];
            ctx.strokeStyle = `rgba(56, 189, 248, ${linkAlpha * 0.5})`;
            ctx.beginPath();
            ctx.moveTo(pt.sx, pt.sy);
            ctx.lineTo(nextPt.sx, nextPt.sy);
            ctx.stroke();
          }
        }

        if (bus.voice.skydiveOpen) {
          const ctrlX = (handX + centerX) * 0.5 + (handY - centerY) * 0.12;
          const ctrlY = (handY + centerY) * 0.5 - (handX - centerX) * 0.12;
          const tether = ctx.createLinearGradient(handX, handY, centerX, centerY);
          tether.addColorStop(0, 'rgba(0, 229, 170, 0.52)');
          tether.addColorStop(1, 'rgba(56, 189, 248, 0.36)');
          ctx.strokeStyle = tether;
          ctx.lineWidth = bus.hand.pinching ? 2.1 : 1.3;
          ctx.beginPath();
          ctx.moveTo(handX, handY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, centerX, centerY);
          ctx.stroke();
        }
      }

      // ── Voice Resonance Rings around Cosmic Center ───────────────────────────
      if (voiceLive) {
        const vLevel = Math.max(0.08, bus.voice.level || 0);
        const ringTint =
          bus.voice.phase === 'speaking'
            ? '56, 189, 248'
            : bus.voice.phase === 'thinking'
              ? '129, 140, 248'
              : '0, 229, 170';
        for (let r = 0; r < 3; r += 1) {
          const cycle = (simTime * 0.55 + r * 0.33) % 1;
          const ringRadius = (110 + cycle * 210) * (0.9 + vLevel * 0.45);
          const ringAlpha = (1 - cycle) * (0.14 + vLevel * 0.22);
          ctx.strokeStyle = `rgba(${ringTint}, ${ringAlpha})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(centerX, centerY, ringRadius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // ── Synaptic Interaction Pulses ──────────────────────────────────────────
      if (bus.pulses.length) {
        const pulseNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
        for (let i = bus.pulses.length - 1; i >= 0; i -= 1) {
          const pulse = bus.pulses[i];
          const age = pulseNow - pulse.bornAt;
          if (age > 900) {
            bus.pulses.splice(i, 1);
            continue;
          }
          const t = Math.max(0, age / 900);
          const eased = 1 - Math.pow(1 - t, 3);
          const radius = 14 + eased * 145;
          const pAlpha = (1 - t) * 0.55;
          ctx.strokeStyle = `rgba(${pulse.color}, ${pAlpha})`;
          ctx.lineWidth = 2 * (1 - t) + 0.5;
          ctx.beginPath();
          ctx.arc(pulse.x, pulse.y, radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    window.addEventListener('resize', syncCanvasSize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('doer:page-change', handlePageChange);

    let rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncCanvasSize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('doer:page-change', handlePageChange);
      motionQuery?.removeEventListener?.('change', handleMotionChange);
    };
  }, [starCount]);

  return (
    <canvas
      aria-hidden="true"
      className={`cosmos-starfield-canvas ${zenActive ? 'cosmos-starfield-zen' : ''}`.trim()}
      ref={canvasRef}
    />
  );
}

export default CosmosStarfield;
