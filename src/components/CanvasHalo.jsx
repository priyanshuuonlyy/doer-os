import React, { useEffect, useRef } from 'react';

function random(min, max) {
  return Math.random() * (max - min) + min;
}

/**
 * CanvasHalo
 * Lightweight particle halo/dissolve effect for tab headers.
 * Props:
 *  - active: boolean (boost opacity/intensity)
 *  - burstTrigger: any (changing value triggers a burst)
 *  - width/height: canvas size in px
 */
const CanvasHalo = ({ active, burstTrigger, width = 360, height = 160 }) => {
  const canvasRef = useRef(null);
  const particlesRef = useRef([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const count = 90;

    particlesRef.current = Array.from({ length: count }, () => ({
      x: random(0, width),
      y: random(0, height),
      vx: random(-0.25, 0.25),
      vy: random(-0.25, 0.25),
      r: random(1, 2.6),
      alpha: random(0.25, 0.8),
    }));

    let raf;
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particlesRef.current) {
        ctx.globalAlpha = active ? p.alpha : p.alpha * 0.35;
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [active, width, height]);

  useEffect(() => {
    if (!burstTrigger) return;
    const burst = () => {
      particlesRef.current.forEach((p) => {
        p.vx = random(-1.6, 1.6);
        p.vy = random(-1.2, -0.3);
      });
      setTimeout(() => {
        particlesRef.current.forEach((p) => {
          p.vx = random(-0.25, 0.25);
          p.vy = random(-0.25, 0.25);
        });
      }, 520);
    };
    burst();
  }, [burstTrigger]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: '100%',
        height: `${height}px`,
        filter: 'blur(0.4px)',
        opacity: active ? 1 : 0.65,
        transition: 'opacity 0.4s ease',
      }}
    />
  );
};

export default CanvasHalo;
