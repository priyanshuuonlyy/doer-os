import { useEffect, useRef } from 'react';

const PARTICLE_COLORS = [
  'rgba(250, 219, 137, 0.9)',  // golden
  'rgba(147, 213, 255, 0.85)', // ice blue
  'rgba(124, 243, 215, 0.85)', // teal
  'rgba(255, 180, 120, 0.8)',  // amber
  'rgba(183, 244, 242, 0.8)',  // uranus cyan
  'rgba(200, 240, 255, 0.7)',  // pale blue
];

function createParticle(x, y, container) {
  if (container.childElementCount >= 16) {
    return;
  }

  const el = document.createElement('div');
  const size = 4 + Math.random() * 8;
  const color = PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)];
  const angle = Math.random() * 360;
  const distance = 12 + Math.random() * 26;
  const duration = 420 + Math.random() * 280;

  el.className = 'cursor-particle';
  el.style.cssText = `
    position: fixed;
    pointer-events: none;
    z-index: 9999;
    border-radius: 50%;
    width: ${size}px;
    height: ${size}px;
    left: 0;
    top: 0;
    background: radial-gradient(circle at 35% 35%, white, ${color});
    box-shadow: 0 0 ${size * 1.5}px ${color};
    transform: translate3d(${x - size / 2}px, ${y - size / 2}px, 0) scale(1);
    opacity: 1;
    will-change: transform, opacity;
    transition: transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1),
                opacity ${duration}ms ease-out;
  `;

  container.appendChild(el);

  requestAnimationFrame(() => {
    const rad = (angle * Math.PI) / 180;
    const tx = x - size / 2 + Math.cos(rad) * distance;
    const ty = y - size / 2 + Math.sin(rad) * distance;
    el.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(0)`;
    el.style.opacity = '0';
  });

  setTimeout(() => {
    if (el.parentNode) el.parentNode.removeChild(el);
  }, duration + 60);
}

export function useCursorParticles({ enabled = true } = {}) {
  const containerRef = useRef(null);
  const lastTimeRef = useRef(0);
  const lastPosRef = useRef({ x: -999, y: -999 });
  const suppressUntilRef = useRef(0);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;

    // Only spawn on fine-pointer devices (not touch)
    const mq = window.matchMedia('(pointer: fine)');
    if (!mq.matches) return undefined;

    // Create a fixed container for particles
    const container = document.createElement('div');
    container.setAttribute('aria-hidden', 'true');
    container.style.cssText = `
      position: fixed; inset: 0; pointer-events: none; z-index: 9998; overflow: hidden;
    `;
    document.body.appendChild(container);
    containerRef.current = container;

    function onScrollActivity() {
      suppressUntilRef.current = performance.now() + 180;
    }

    function onMove(e) {
      const now = performance.now();
      if (
        now < suppressUntilRef.current ||
        document.body.classList.contains('gesture-scrolling-active')
      ) {
        return;
      }

      const dx = e.clientX - lastPosRef.current.x;
      const dy = e.clientY - lastPosRef.current.y;
      const speed = Math.sqrt(dx * dx + dy * dy);

      // Throttle: at least 44ms between spawns, and minimum movement
      if (now - lastTimeRef.current < 44 || speed < 5) return;
      lastTimeRef.current = now;
      lastPosRef.current = { x: e.clientX, y: e.clientY };

      // Spawn 1–2 particles based on speed
      const count = speed > 36 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const jx = e.clientX + (Math.random() - 0.5) * 8;
        const jy = e.clientY + (Math.random() - 0.5) * 8;
        createParticle(jx, jy, container);
      }
    }

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('wheel', onScrollActivity, { passive: true });
    window.addEventListener('scroll', onScrollActivity, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('wheel', onScrollActivity);
      window.removeEventListener('scroll', onScrollActivity);
      if (container.parentNode) container.parentNode.removeChild(container);
    };
  }, [enabled]);
}
