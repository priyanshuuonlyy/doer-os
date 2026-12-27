import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useBackgroundAudio } from './BackgroundAudioProvider.jsx';

/* ═══════════════════════════════════════════════════════════
   AUDIO-REACTIVE PARTICLE BACKGROUND
   Three.js particle cloud that morphs shape on beats,
   pulses to bass, swirls to mids, shimmers to treble,
   and tilts with device orientation / mouse parallax.
   ═══════════════════════════════════════════════════════════ */

// Geometry presets the particles morph between
const SHAPES = {
  sphere: (i, total) => {
    const phi = Math.acos(-1 + (2 * i) / total);
    const theta = Math.sqrt(total * Math.PI) * phi;
    const r = 4.5;
    return new THREE.Vector3(
      r * Math.cos(theta) * Math.sin(phi),
      r * Math.sin(theta) * Math.sin(phi),
      r * Math.cos(phi)
    );
  },
  torus: (i, total) => {
    const t = (i / total) * Math.PI * 2;
    const r1 = 3.8, r2 = 1.6;
    return new THREE.Vector3(
      (r1 + r2 * Math.cos(t * 6)) * Math.cos(t),
      r2 * Math.sin(t * 6),
      (r1 + r2 * Math.cos(t * 6)) * Math.sin(t)
    );
  },
  helix: (i, total) => {
    const t = (i / total) * Math.PI * 8;
    const r = 3;
    return new THREE.Vector3(
      r * Math.cos(t),
      (i / total) * 10 - 5,
      r * Math.sin(t)
    );
  },
  burst: (i, total) => {
    const phi = Math.acos(-1 + (2 * i) / total);
    const theta = Math.sqrt(total * Math.PI) * phi;
    const r = 2 + Math.random() * 5;
    return new THREE.Vector3(
      r * Math.cos(theta) * Math.sin(phi),
      r * Math.sin(theta) * Math.sin(phi),
      r * Math.cos(phi)
    );
  }
};
const SHAPE_KEYS = Object.keys(SHAPES);

export default function AudioParticleBackground() {
  const canvasRef = useRef(null);
  const globalAudio = useBackgroundAudio();
  const analyserRef = useRef(globalAudio.analyserNode);
  const isPlayingRef = useRef(globalAudio.isPlaying);
  const activeSourceRef = useRef(globalAudio.activeSource);
  const genreRef = useRef(globalAudio.currentTrack?.genre || 'Study');
  const tiltRef = useRef({ beta: 0, gamma: 0 });
  const mouseRef = useRef({ x: 0, y: 0 });
  const cleanupRef = useRef(null);

  // Keep refs synced
  useEffect(() => { analyserRef.current = globalAudio.analyserNode; }, [globalAudio.analyserNode]);
  useEffect(() => { isPlayingRef.current = globalAudio.isPlaying; }, [globalAudio.isPlaying]);
  useEffect(() => { activeSourceRef.current = globalAudio.activeSource; }, [globalAudio.activeSource]);
  useEffect(() => { genreRef.current = globalAudio.currentTrack?.genre || 'Study'; }, [globalAudio.currentTrack?.genre]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // ─── Three.js Scene Setup ───
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, canvas.clientWidth / canvas.clientHeight, 0.1, 100);
    camera.position.z = 10;

    // ─── Particle System ───
    const PARTICLE_COUNT = 1800;
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const sizes = new Float32Array(PARTICLE_COUNT);
    const targetPositions = new Float32Array(PARTICLE_COUNT * 3);

    // Initial sphere distribution
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const pos = SHAPES.sphere(i, PARTICLE_COUNT);
      positions[i * 3] = pos.x;
      positions[i * 3 + 1] = pos.y;
      positions[i * 3 + 2] = pos.z;
      targetPositions[i * 3] = pos.x;
      targetPositions[i * 3 + 1] = pos.y;
      targetPositions[i * 3 + 2] = pos.z;

      // Cyan-teal-purple gradient
      const t = i / PARTICLE_COUNT;
      colors[i * 3] = 0.0 + t * 0.4;     // R
      colors[i * 3 + 1] = 0.7 + t * 0.2; // G
      colors[i * 3 + 2] = 0.65 + t * 0.3; // B
      sizes[i] = 1.8 + Math.random() * 1.2;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    // Soft radial circular glow texture so particles look like real cosmic dust orbs (not hard squares)
    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = 64;
    spriteCanvas.height = 64;
    const sCtx = spriteCanvas.getContext('2d');
    const sGrad = sCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
    sGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    sGrad.addColorStop(0.28, 'rgba(255, 240, 224, 0.72)');
    sGrad.addColorStop(0.6, 'rgba(196, 168, 255, 0.22)');
    sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = sGrad;
    sCtx.fillRect(0, 0, 64, 64);
    const particleTexture = new THREE.CanvasTexture(spriteCanvas);

    const material = new THREE.PointsMaterial({
      size: 0.14,
      map: particleTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    // ─── Shape Morphing State ───
    let currentShapeIdx = 0;
    let lastDropTime = 0;
    let morphProgress = 1; // 1 = fully morphed
    let prevBassAvg = 0;

    // ─── Frequency Data Buffer ───
    const freqData = new Uint8Array(128);

    // ─── Device Orientation (Gyroscope) ───
    const handleOrientation = (e) => {
      tiltRef.current.beta = (e.beta || 0) * 0.01;   // front-back tilt
      tiltRef.current.gamma = (e.gamma || 0) * 0.01;  // left-right tilt
    };

    // Request permission on iOS 13+
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      // Will be triggered on first user gesture
      const requestGyro = () => {
        DeviceOrientationEvent.requestPermission()
          .then(state => { if (state === 'granted') window.addEventListener('deviceorientation', handleOrientation); })
          .catch(() => {});
        document.removeEventListener('click', requestGyro);
        document.removeEventListener('touchstart', requestGyro);
      };
      document.addEventListener('click', requestGyro, { once: true });
      document.addEventListener('touchstart', requestGyro, { once: true });
    } else {
      window.addEventListener('deviceorientation', handleOrientation);
    }

    // ─── Mouse Parallax (Desktop Fallback) ───
    const handleMouse = (e) => {
      mouseRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseRef.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('mousemove', handleMouse);

    // ─── Resize ───
    const handleResize = () => {
      const w = canvas.clientWidth || 300;
      const h = canvas.clientHeight || 150;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', handleResize);

    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    // ─── Animation Loop ───
    let animFrameId;
    let time = 0;

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      time += 0.016;

      // Read frequency data
      let bassAvg = 0, midAvg = 0, trebleAvg = 0;
      const analyser = analyserRef.current;
      const isYouTube = activeSourceRef.current === 'youtube';

      if (analyser && isPlayingRef.current && !isYouTube) {
        analyser.getByteFrequencyData(freqData);
        // Bass: bins 0-15
        for (let i = 0; i < 16; i++) bassAvg += freqData[i];
        bassAvg /= 16 * 255;
        // Mids: bins 16-60
        for (let i = 16; i < 60; i++) midAvg += freqData[i];
        midAvg /= 44 * 255;
        // Treble/vocals: bins 60-128
        for (let i = 60; i < 128; i++) trebleAvg += freqData[i];
        trebleAvg /= 68 * 255;
      } else if (isPlayingRef.current) {
        // Simulated dancing for YouTube/other streams so it's 100% reactive
        const tempo = 120; // 120 BPM
        const beatDuration = 60 / tempo;
        const beatProg = (time % beatDuration) / beatDuration;
        
        // Bass pulse on the beat
        const bassPulse = Math.max(0, Math.sin(beatProg * Math.PI));
        
        // Mids fluctuate with combination sine waves
        const midVal = 0.35 + Math.sin(time * 2.3) * 0.15 + Math.cos(time * 0.7) * 0.1;
        
        // Treble shimmers fast
        const trebleVal = 0.25 + Math.sin(time * 8.5) * 0.15 + Math.random() * 0.1;
        
        bassAvg = bassPulse * 0.6 + 0.2;
        midAvg = midVal;
        trebleAvg = trebleVal;
        
        // Populate freqData buffer for other components reading it
        for (let i = 0; i < 128; i++) {
          const rawVal = Math.sin(time * 3 + i * 0.2) * Math.cos(time * 1.5 - i * 0.05);
          const val = Math.max(0, rawVal * 0.5 + 0.5);
          if (i < 20) {
            freqData[i] = (val * 0.4 + bassAvg * 0.6) * 255;
          } else if (i > 80) {
            freqData[i] = (val * 0.5 + trebleAvg * 0.5) * 255;
          } else {
            freqData[i] = (val * 0.6 + midAvg * 0.4) * 255;
          }
        }
      }

      // ─── Detect Drop → Trigger Shape Morph ───
      const bassSpike = bassAvg - prevBassAvg;
      const now = performance.now();
      if (bassSpike > 0.15 && now - lastDropTime > 2000) {
        // Big bass spike = drop detected, morph to next shape
        lastDropTime = now;
        currentShapeIdx = (currentShapeIdx + 1) % SHAPE_KEYS.length;
        morphProgress = 0;
        const shapeFn = SHAPES[SHAPE_KEYS[currentShapeIdx]];
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const pos = shapeFn(i, PARTICLE_COUNT);
          targetPositions[i * 3] = pos.x;
          targetPositions[i * 3 + 1] = pos.y;
          targetPositions[i * 3 + 2] = pos.z;
        }
      }
      prevBassAvg = bassAvg * 0.7 + prevBassAvg * 0.3; // smooth

      // ─── Morph Transition ───
      if (morphProgress < 1) {
        morphProgress = Math.min(1, morphProgress + 0.015);
        const ease = morphProgress * morphProgress * (3 - 2 * morphProgress); // smoothstep
        for (let i = 0; i < PARTICLE_COUNT * 3; i++) {
          positions[i] += (targetPositions[i] - positions[i]) * ease * 0.08;
        }
      }

      // ─── Audio Reactivity ───
      const posAttr = geometry.attributes.position;
      const sizeAttr = geometry.attributes.size;
      const colorAttr = geometry.attributes.color;

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;

        if (isPlayingRef.current) {
          // Bass → radial pulsing (scale outward)
          const bassPulse = 1 + bassAvg * 1.5;
          const freqBin = Math.floor((i / PARTICLE_COUNT) * 127);
          const freqVal = freqData[freqBin] / 255;

          // Push particles outward based on bass
          const dx = positions[i3];
          const dy = positions[i3 + 1];
          const dz = positions[i3 + 2];
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
          const targetDist = dist * bassPulse;
          const factor = 1 + (targetDist / dist - 1) * 0.04;
          positions[i3] *= factor;
          positions[i3 + 1] *= factor;
          positions[i3 + 2] *= factor;

          // Mids → rotation / swirl
          const swirlSpeed = 0.003 + midAvg * 0.02;
          const cos = Math.cos(swirlSpeed);
          const sin = Math.sin(swirlSpeed);
          const x = positions[i3];
          const z = positions[i3 + 2];
          positions[i3] = x * cos - z * sin;
          positions[i3 + 2] = x * sin + z * cos;

          // Genre-based dynamic color palette
          const getGenreColors = (genre = 'Study') => {
            const g = genre.toLowerCase();
            if (g.includes('energy') || g.includes('synthwave') || g.includes('pop')) {
              return {
                r1: 1.0, g1: 0.05, b1: 0.6, // Hot pink
                r2: 1.0, g2: 0.45, b2: 0.0  // Electric orange
              };
            }
            if (g.includes('chill') || g.includes('jazz') || g.includes('indie')) {
              return {
                r1: 0.5, g1: 0.1, b1: 0.95, // Purple/Violet
                r2: 0.0, g2: 0.5, b2: 1.0   // Sky Blue
              };
            }
            if (g.includes('focus') || g.includes('ambient') || g.includes('study')) {
              return {
                r1: 0.0, g1: 0.9, b1: 0.65, // Cool Teal
                r2: 0.05, g2: 0.4, b2: 0.9  // Deep Royal Blue
              };
            }
            return {
              r1: 0.35, g1: 0.15, b1: 0.85,
              r2: 0.85, g2: 0.25, b2: 0.95
            };
          };

          const palette = getGenreColors(genreRef.current || 'Study');
          const shimmer = 0.45 + trebleAvg * 0.65 + freqVal * 0.35;
          const t = i / PARTICLE_COUNT;

          const baseR = palette.r1 + t * (palette.r2 - palette.r1);
          const baseG = palette.g1 + t * (palette.g2 - palette.g1);
          const baseB = palette.b1 + t * (palette.b2 - palette.b1);

          colorAttr.array[i3] = baseR * shimmer + bassAvg * 0.35;
          colorAttr.array[i3 + 1] = baseG * shimmer;
          colorAttr.array[i3 + 2] = baseB * shimmer + midAvg * 0.25;

          // Size pulsing
          sizeAttr.array[i] = (1.8 + Math.random() * 0.3) * (1 + bassAvg * 2 + freqVal * 1.5);
        } else {
          // Ambient drift when paused
          positions[i3] += Math.sin(time * 0.2 + i * 0.01) * 0.003;
          positions[i3 + 1] += Math.cos(time * 0.15 + i * 0.013) * 0.003;
          positions[i3 + 2] += Math.sin(time * 0.18 + i * 0.007) * 0.002;

          // Gentle pull back toward target shape
          positions[i3] += (targetPositions[i3] - positions[i3]) * 0.002;
          positions[i3 + 1] += (targetPositions[i3 + 1] - positions[i3 + 1]) * 0.002;
          positions[i3 + 2] += (targetPositions[i3 + 2] - positions[i3 + 2]) * 0.002;

          sizeAttr.array[i] = 1.5 + Math.sin(time + i * 0.05) * 0.3;
        }
      }

      posAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      colorAttr.needsUpdate = true;

      // ─── Gyroscope / Mouse Rotation & Parallax ───
      const tiltX = tiltRef.current.gamma || mouseRef.current.x * 0.3;
      const tiltY = tiltRef.current.beta || mouseRef.current.y * 0.3;

      // Directly rotate the particle cloud group based on device tilt or mouse cursor positions
      points.rotation.y = tiltX * 1.8 + time * 0.1;
      points.rotation.x = tiltY * 1.8;

      // Apply camera tracking for secondary deep 3D parallax perspective
      camera.position.x += (tiltX * 1.5 - camera.position.x) * 0.04;
      camera.position.y += (-tiltY * 1.5 - camera.position.y) * 0.04;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };

    animate();

    cleanupRef.current = () => {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('deviceorientation', handleOrientation);
      window.removeEventListener('mousemove', handleMouse);
      window.removeEventListener('resize', handleResize);
      resizeObserver.disconnect();
      geometry.dispose();
      material.dispose();
      particleTexture.dispose();
      renderer.dispose();
    };

    return () => {
      if (cleanupRef.current) cleanupRef.current();
    };
  }, []); // Mount once — audio refs are kept via useRef

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        zIndex: 0,
        pointerEvents: 'none',
        maskImage: 'radial-gradient(ellipse at center, black 70%, transparent 100%)',
        WebkitMaskImage: 'radial-gradient(ellipse at center, black 70%, transparent 100%)',
      }}
    />
  );
}
