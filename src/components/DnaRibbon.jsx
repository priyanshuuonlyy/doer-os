import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

const PARTICLE_COUNT = 3600;   // Per-strand particles (2 strands = 7200 total)
const STRAND_RADIUS   = 38;
const DNA_HEIGHT      = 8000;  // Total height of the ribbon window
const TWIST_TURNS     = 90;    // Full helical twists across the window
const THREAD_PAIRS    = 180;   // Number of cross-connecting rungs

export default function DnaRibbon() {
  const mountRef = useRef(null);

  useEffect(() => {
    // ── Scene ────────────────────────────────────────────────────────────
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.0018);

    const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 2000);
    camera.position.z = 260;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    if (mountRef.current) mountRef.current.appendChild(renderer.domElement);

    // ── Colour palette ───────────────────────────────────────────────────
    const blueC   = new THREE.Color('#3b82f6');
    const cyanC   = new THREE.Color('#06b6d4');
    const purpleC = new THREE.Color('#8b5cf6');
    const tealC   = new THREE.Color('#00e5b0');

    function pickColor() {
      const r = Math.random();
      if (r > 0.75) return tealC.clone();
      if (r > 0.50) return cyanC.clone();
      if (r > 0.25) return blueC.clone().lerp(cyanC, Math.random());
      return purpleC.clone();
    }

    // ── STRAND A + B — point cloud ────────────────────────────────────────
    const totalParticles = PARTICLE_COUNT * 2;
    const pos   = new Float32Array(totalParticles * 3);
    const col   = new Float32Array(totalParticles * 3);

    for (let s = 0; s < 2; s++) {
      const phaseOffset = s === 0 ? 0 : Math.PI;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const t     = i / PARTICLE_COUNT;
        const angle = t * Math.PI * 2 * TWIST_TURNS + phaseOffset;
        const y     = (t - 0.5) * DNA_HEIGHT;

        const x = Math.cos(angle) * STRAND_RADIUS + (Math.random() - 0.5) * 6;
        const z = Math.sin(angle) * STRAND_RADIUS + (Math.random() - 0.5) * 6;

        const idx = (s * PARTICLE_COUNT + i) * 3;
        pos[idx]     = x;
        pos[idx + 1] = y;
        pos[idx + 2] = z;

        const c = pickColor();
        col[idx]     = c.r;
        col[idx + 1] = c.g;
        col[idx + 2] = c.b;
      }
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    particleGeo.setAttribute('color',    new THREE.BufferAttribute(col, 3));

    const particleMat = new THREE.PointsMaterial({
      size: 3.6,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const particleMesh = new THREE.Points(particleGeo, particleMat);
    scene.add(particleMesh);

    // ── THREAD RUNGS — LineSegments ───────────────────────────────────────
    const threadPositions = new Float32Array(THREAD_PAIRS * 2 * 3); // 2 verts per line
    const threadColors    = new Float32Array(THREAD_PAIRS * 2 * 3);

    for (let i = 0; i < THREAD_PAIRS; i++) {
      const t     = i / THREAD_PAIRS;
      const angle = t * Math.PI * 2 * TWIST_TURNS;
      const y     = (t - 0.5) * DNA_HEIGHT;

      const ax = Math.cos(angle) * STRAND_RADIUS;
      const az = Math.sin(angle) * STRAND_RADIUS;
      const bx = Math.cos(angle + Math.PI) * STRAND_RADIUS;
      const bz = Math.sin(angle + Math.PI) * STRAND_RADIUS;

      const base = i * 6;
      threadPositions[base]     = ax; threadPositions[base + 1] = y; threadPositions[base + 2] = az;
      threadPositions[base + 3] = bx; threadPositions[base + 4] = y; threadPositions[base + 5] = bz;

      const ca = pickColor();
      const cb = tealC.clone().lerp(cyanC, Math.random());
      threadColors[base]     = ca.r; threadColors[base + 1] = ca.g; threadColors[base + 2] = ca.b;
      threadColors[base + 3] = cb.r; threadColors[base + 4] = cb.g; threadColors[base + 5] = cb.b;
    }

    const threadGeo = new THREE.BufferGeometry();
    threadGeo.setAttribute('position', new THREE.BufferAttribute(threadPositions, 3));
    threadGeo.setAttribute('color',    new THREE.BufferAttribute(threadColors, 3));

    const threadMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const threadMesh = new THREE.LineSegments(threadGeo, threadMat);
    scene.add(threadMesh);

    // ── Infinite treadmill scroll ─────────────────────────────────────────
    // Instead of moving the camera, we modulo the y-offset so the ribbon never ends.
    const getScrollY = () => {
      const appShell = document.querySelector('.app-shell');
      if (appShell && appShell.scrollTop > 0) return appShell.scrollTop;
      return window.scrollY || document.documentElement.scrollTop || 0;
    };

    // ── Render loop ───────────────────────────────────────────────────────
    let reqId;
    let time = 0;
    let smoothRotY = 0;
    let smoothPosY  = 0;
    let lastScrollY = getScrollY();

    const renderLoop = () => {
      time += 0.012;

      const scrollY = getScrollY();
      const scrollDelta = scrollY - lastScrollY;
      lastScrollY = scrollY;

      // Treadmill: shift Y by a fraction of scroll, then wrap via modulo so it's infinite
      const scrollStep = scrollDelta * 0.9;
      smoothRotY  += (scrollY * 0.00055 - smoothRotY)  * 0.08;

      // Wrap the whole ribbon in Y so it loops endlessly
      smoothPosY = ((smoothPosY + scrollStep) % DNA_HEIGHT + DNA_HEIGHT) % DNA_HEIGHT - DNA_HEIGHT / 2;

      // Apply to both objects (they share transforms)
      particleMesh.rotation.y = smoothRotY + time * 0.04;
      particleMesh.rotation.z = Math.sin(time * 0.22) * 0.04;
      particleMesh.position.y = smoothPosY + Math.cos(time * 0.38) * 5;
      particleMesh.position.x = Math.sin(time * 0.55) * 9;
      particleMesh.position.z = Math.cos(time * 0.42) * 10;

      threadMesh.rotation.copy(particleMesh.rotation);
      threadMesh.position.copy(particleMesh.position);

      renderer.render(scene, camera);
      reqId = requestAnimationFrame(renderLoop);
    };

    renderLoop();

    // ── Resize ────────────────────────────────────────────────────────────
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(reqId);
      if (mountRef.current && renderer.domElement) {
        mountRef.current.removeChild(renderer.domElement);
      }
      particleGeo.dispose();
      particleMat.dispose();
      threadGeo.dispose();
      threadMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        opacity: 0.6,
      }}
      aria-hidden="true"
    />
  );
}
