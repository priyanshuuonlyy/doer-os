import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AdditiveBlending,
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  Color,
  Fog,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { compareLandmarks, GESTURE_THRESHOLD, resample } from '../hooks/useDTW.js';
import { easing, durations } from '../anim.js';
import {
  createHandLandmarker,
  getCameraErrorMessage,
} from '../services/gestureVision.js';

// ─── Particle Template Generators ──────────────────────────────────────────
const PARTICLE_COUNT = 3000;

const TEMPLATE_META = {
  space:     { label: '🌌 Space',    palette: [0x9fd8ff, 0xffeeb0, 0x7cf3d7, 0xff99dd] },
  hearts:    { label: '💜 Hearts',   palette: [0xff66cc, 0xff99dd, 0xcc44ff, 0xff44aa] },
  flowers:   { label: '🌸 Flowers',  palette: [0xffb3d9, 0xffddee, 0xff77aa, 0xffeedd] },
  saturn:    { label: '🪐 Saturn',   palette: [0xffd39d, 0xe8c699, 0xffe3c5, 0xcfa47c] },
  fireworks: { label: '🎆 Fireworks',palette: [0xff4444, 0xffcc00, 0x00ffaa, 0x66aaff, 0xff66ff] },
  stars:     { label: '⭐ Stars',    palette: [0xffffff, 0xfff0a0, 0xffd39d, 0xc8e8ff] },
};

function heartPoint(t, scale = 4.5) {
  const x = 16 * Math.pow(Math.sin(t), 3);
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return new Vector3((x / 16) * scale, (y / 13) * scale * 0.9, (Math.random() - 0.5) * 0.4);
}

function flowerPoint(i, total) {
  const k = 5; // petals
  const t = (i / total) * Math.PI * 2 * k;
  const r = (Math.cos(t / k) + 0.5) * 4.5;
  const angle = (i / total) * Math.PI * 2 * k * 0.2;
  return new Vector3(
    r * Math.cos(angle) + (Math.random() - 0.5) * 0.3,
    r * Math.sin(angle) + (Math.random() - 0.5) * 0.3,
    (Math.random() - 0.5) * 0.6,
  );
}

function saturnPoint(i, total) {
  // Mix: planet sphere (20%) + rings (80%)
  if (i < total * 0.2) {
    const phi = Math.acos(2 * Math.random() - 1);
    const theta = Math.random() * Math.PI * 2;
    const r = 1.6 + Math.random() * 0.4;
    return new Vector3(r * Math.sin(phi) * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi));
  }
  const ring = Math.random() < 0.5 ? 0 : 1;
  const minR = 2.4 + ring * 0.9;
  const r = minR + Math.random() * 0.7;
  const angle = Math.random() * Math.PI * 2;
  return new Vector3(
    r * Math.cos(angle),
    (Math.random() - 0.5) * 0.18,
    r * Math.sin(angle) * 0.38, // tilt
  );
}

function fireworkPoint(i, total) {
  const burst = Math.floor(i / (total / 7));
  const bx = (Math.random() - 0.5) * 6;
  const by = (Math.random() - 0.5) * 5;
  const angle = Math.random() * Math.PI * 2;
  const r = Math.random() * 2.5;
  return new Vector3(
    bx + r * Math.cos(angle),
    by + r * Math.sin(angle),
    (Math.random() - 0.5) * 1.8,
  );
}

function starPoint(i, total) {
  // 5-pointed star polygon repeated at different scales
  const arms = 5;
  const layer = Math.floor(i / (total / 3));
  const scale = [4.5, 2.8, 1.4][layer] ?? 1;
  const idx = i % (total / 3);
  const t = (idx / (total / 3)) * Math.PI * 2;
  const outerR = scale;
  const innerR = scale * 0.4;
  const spikeT = ((Math.floor(t / (Math.PI / arms)) % 2) === 0) ? outerR : innerR;
  return new Vector3(
    spikeT * Math.cos(t) + (Math.random() - 0.5) * 0.3,
    spikeT * Math.sin(t) + (Math.random() - 0.5) * 0.3,
    (Math.random() - 0.5) * 0.5,
  );
}

function spacePoint() {
  return new Vector3(
    (Math.random() - 0.5) * 14,
    (Math.random() - 0.5) * 10,
    (Math.random() - 0.5) * 8,
  );
}

/**
 * Convert a dropped image into 3D particle target positions.
 * Samples pixels at every 4px, keeps non-white / non-transparent pixels,
 * maps them to the same [-4.5, 4.5] x [-3.5, 3.5] 3D space used by built-ins.
 */
function imageToParticleTargets(img) {
  const SIZE = 120;
  const offscreen = document.createElement('canvas');
  offscreen.width  = SIZE;
  offscreen.height = SIZE;
  const ctx = offscreen.getContext('2d');

  // White background so JPEG edges don't leak
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Letterbox-fit the image
  const scale = Math.min(SIZE / img.naturalWidth, SIZE / img.naturalHeight);
  const dw = img.naturalWidth  * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, (SIZE - dw) / 2, (SIZE - dh) / 2, dw, dh);

  const { data } = ctx.getImageData(0, 0, SIZE, SIZE);

  const pixelPts = [];
  for (let y = 0; y < SIZE; y += 3) {
    for (let x = 0; x < SIZE; x += 3) {
      const i = (y * SIZE + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      const brightness = (r + g + b) / 3;
      // Keep dark-ish / coloured pixels that are opaque
      if (a > 100 && brightness < 210) {
        pixelPts.push({
          x: ((x / SIZE) - 0.5) * 9.0,
          y: -((y / SIZE) - 0.5) * 7.0,
          // Tint from original pixel
          hex: (r << 16) | (g << 8) | b,
        });
      }
    }
  }

  if (pixelPts.length === 0) return null; // image too white / empty

  const targets  = [];
  const palette  = [];

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const pt = pixelPts[i % pixelPts.length];
    targets.push(new Vector3(
      pt.x + (Math.random() - 0.5) * 0.25,
      pt.y + (Math.random() - 0.5) * 0.25,
      (Math.random() - 0.5) * 0.6,
    ));
    if (i < 8) palette.push(pt.hex);
  }

  return { targets, palette: palette.length ? palette : [0x9fd8ff] };
}

function generateTargets(template) {
  const pts = [];
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    switch (template) {
      case 'hearts':    pts.push(heartPoint(Math.random() * Math.PI * 2)); break;
      case 'flowers':   pts.push(flowerPoint(i, PARTICLE_COUNT)); break;
      case 'saturn':    pts.push(saturnPoint(i, PARTICLE_COUNT)); break;
      case 'fireworks': pts.push(fireworkPoint(i, PARTICLE_COUNT)); break;
      case 'stars':     pts.push(starPoint(i, PARTICLE_COUNT)); break;
      default:          pts.push(spacePoint()); break;
    }
  }
  return pts;
}

// ─── Three.js Scene builder ────────────────────────────────────────────────
function buildScene(canvas) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));

  const scene = new Scene();
  scene.fog = new Fog(0x010208, 18, 72);

  const camera = new PerspectiveCamera(55, 1, 0.1, 200);
  camera.position.set(0, 0, 13);

  // Lights
  scene.add(new AmbientLight(0x8cb0ff, 0.5));
  const sun = new PointLight(0xffddb0, 3.5, 55, 2);
  sun.position.set(12, 8, 10);
  scene.add(sun);
  const rimLight = new PointLight(0xff6644, 2, 36, 2);
  rimLight.position.set(-8, -4, 6);
  scene.add(rimLight);

  // Starfield background (always visible)
  const starGeo = new BufferGeometry();
  const starPos = new Float32Array(5000 * 3);
  for (let i = 0; i < starPos.length; i += 3) {
    starPos[i]     = (Math.random() - 0.5) * 120;
    starPos[i + 1] = (Math.random() - 0.5) * 120;
    starPos[i + 2] = -30 - Math.random() * 60;
  }
  starGeo.setAttribute('position', new BufferAttribute(starPos, 3));
  scene.add(new Points(starGeo, new PointsMaterial({ color: 0x9fd8ff, size: 0.07, transparent: true, opacity: 0.55, depthWrite: false })));

  // Mars (background, visible during landing)
  const mars = new Mesh(
    new SphereGeometry(2.4, 64, 64),
    new MeshStandardMaterial({ color: 0xb5523c, emissive: 0x3d1008, emissiveIntensity: 0.3, roughness: 0.9 }),
  );
  mars.position.set(0, 0, -8);
  mars.visible = false;
  scene.add(mars);

  const marsAtmo = new Mesh(
    new SphereGeometry(2.65, 32, 32),
    new MeshBasicMaterial({ color: 0xff8866, transparent: true, opacity: 0.12, blending: AdditiveBlending }),
  );
  marsAtmo.position.copy(mars.position);
  marsAtmo.visible = false;
  scene.add(marsAtmo);

  // ── Interactive Particle System ───────────────────────────────────────────
  const particleGeo = new BufferGeometry();
  const positions  = new Float32Array(PARTICLE_COUNT * 3);
  const colors     = new Float32Array(PARTICLE_COUNT * 3);
  const velocities = new Float32Array(PARTICLE_COUNT * 3); // for springy movement

  // Init positions randomly in space
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    positions[i * 3]     = (Math.random() - 0.5) * 14;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 10;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 6;
    colors[i * 3]     = 0.6;
    colors[i * 3 + 1] = 0.85;
    colors[i * 3 + 2] = 1.0;
  }

  particleGeo.setAttribute('position', new BufferAttribute(positions, 3));
  particleGeo.setAttribute('color',    new BufferAttribute(colors,    3));

  const particleMat = new PointsMaterial({
    blending:    AdditiveBlending,
    depthWrite:  false,
    size:        0.12,
    sizeAttenuation: true,
    transparent: true,
    opacity:     0.85,
    vertexColors: true,
  });

  const particleSystem = new Points(particleGeo, particleMat);
  scene.add(particleSystem);

  // Pre-generate targets for all templates
  const templateTargets = {};
  for (const key of Object.keys(TEMPLATE_META)) {
    templateTargets[key] = generateTargets(key);
  }

  // Rocket group (for landing animation)
  const rocketGroup = buildRocket();
  rocketGroup.visible = false;
  rocketGroup.scale.setScalar(0.34);
  scene.add(rocketGroup);

  // Dust burst for landing
  const dustBurstGeo = new BufferGeometry();
  const dustBurstPos = new Float32Array(300 * 3);
  dustBurstGeo.setAttribute('position', new BufferAttribute(dustBurstPos, 3));
  const dustBurstPts = new Points(dustBurstGeo, new PointsMaterial({
    color: 0xff6633, size: 0.2, transparent: true, opacity: 0,
    blending: AdditiveBlending, depthWrite: false,
  }));
  scene.add(dustBurstPts);

  function resize() {
    const w = canvas.parentElement?.clientWidth || window.innerWidth;
    const h = canvas.parentElement?.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  return {
    renderer, scene, camera,
    mars, marsAtmo,
    positions, colors, velocities,
    particleGeo, particleMat,
    templateTargets,
    rocketGroup,
    dustBurstPts, dustBurstPos, dustBurstGeo,
    dispose() {
      window.removeEventListener('resize', resize);
      renderer.dispose();
    },
  };
}

function buildRocket() {
  const g = new Group();
  const shellMat = new MeshPhysicalMaterial({ color: 0xcfe5ff, emissive: 0x0d243b, emissiveIntensity: 0.28, metalness: 0.4, roughness: 0.16, transparent: true, opacity: 0 });
  const accentMat = new MeshStandardMaterial({ color: 0x59b6ff, emissive: 0x113552, emissiveIntensity: 0.5 });
  g.shellMat = shellMat;
  g.flameMat = new MeshBasicMaterial({ color: 0xff7f4f, transparent: true, opacity: 0 });
  g.add(new Mesh(new CylinderGeometry(0.18, 0.22, 1.0, 20), shellMat));
  const nose = new Mesh(new ConeGeometry(0.18, 0.48, 20), accentMat);
  nose.position.y = 0.72;
  g.add(nose);
  const nozzle = new Mesh(new CylinderGeometry(0.08, 0.12, 0.12, 16), accentMat);
  nozzle.position.y = -0.6;
  g.add(nozzle);
  const flame = new Mesh(new ConeGeometry(0.12, 0.52, 16), g.flameMat);
  flame.rotation.z = Math.PI;
  flame.position.y = -0.85;
  g.add(flame);
  return g;
}

// ─── Main Component ─────────────────────────────────────────────────────────
export default function GestureSpacePage({ onEnableCursor, onUnlock }) {
  const canvasRef       = useRef(null);
  const videoRef        = useRef(null);
  const trailCanvasRef  = useRef(null);
  const landmarkerRef   = useRef(null);
  const streamRef       = useRef(null);
  const sceneRef        = useRef(null);
  const renderFrameRef  = useRef(null);
  const detectFrameRef  = useRef(null);
  const detectVideoFrameRef = useRef(null);
  const cameraSessionActiveRef = useRef(false);
  const countdownTimersRef = useRef([]);
  const storedPrintRef  = useRef(null);
  const recordedRef     = useRef([]);
  const liveSeqRef      = useRef([]);
  const verifyCountRef  = useRef(0);
  const splineRef       = useRef(null);
  const rocketTRef      = useRef(0);
  const landingTimerRef = useRef(null);
  const handPosRef      = useRef({ x: 0, y: 0, z: 0, active: false }); // normalised hand position
  const currentTemplateRef = useRef('space');

  const [uiState, setUiState]       = useState(() => localStorage.getItem('gestureFingerprint') ? 'verify' : 'welcome');
  const [template, setTemplate]     = useState('space');
  const [simScore, setSimScore]     = useState(0);
  const [countdown, setCountdown]   = useState(null);
  const [isRecording, setIsRecording]     = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [showFlash, setShowFlash]         = useState(false);
  const [showGreenGlow, setShowGreenGlow] = useState(false);
  const [landingProgress, setLandingProgress] = useState(0);
  const [cameraError, setCameraError] = useState('');
  // Custom image-based templates
  const [customTemplates, setCustomTemplates] = useState([]);
  // Drop zone visibility
  const [showDropZone, setShowDropZone] = useState(false);
  const [dropDragging, setDropDragging] = useState(false);
  const [dropError, setDropError]       = useState('');
  const fileInputRef = useRef(null);
  // Ref so animation tick can read custom targets
  const customTemplatesRef = useRef([]);
  useEffect(() => { customTemplatesRef.current = customTemplates; }, [customTemplates]);

  // Keep ref in sync with state so the animation loop can read it
  useEffect(() => { currentTemplateRef.current = template; }, [template]);

  // ── Three.js scene init + animation loop ─────────────────────────────────
  useEffect(() => {
    if (!canvasRef.current) return;
    const s = buildScene(canvasRef.current);
    sceneRef.current = s;

    const tempColor = new Color();
    let t = 0;

    function tick() {
      t += 0.008;

    const tmpl    = currentTemplateRef.current;
    // Prefer custom template targets when active
    const customList = customTemplatesRef.current;
    const customEntry = customList.find((c) => c.id === tmpl);
    const targets = customEntry ? customEntry.targets : s.templateTargets[tmpl] ?? s.templateTargets['space'];
    const meta    = customEntry
      ? { label: customEntry.label, palette: customEntry.palette }
      : (TEMPLATE_META[tmpl] ?? TEMPLATE_META['space']);
    const hand    = handPosRef.current;

      // ── Update particles ──────────────────────────────────────────────
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const ix = i * 3;

        const tx = targets[i].x;
        const ty = targets[i].y;
        const tz = targets[i].z;

        // Spring toward target
        const lerpSpeed = 0.028;
        s.positions[ix]     += (tx - s.positions[ix])     * lerpSpeed;
        s.positions[ix + 1] += (ty - s.positions[ix + 1]) * lerpSpeed;
        s.positions[ix + 2] += (tz - s.positions[ix + 2]) * lerpSpeed;

        // Hand repulsion / attraction field
        if (hand.active) {
          const hx = hand.x * 9;
          const hy = hand.y * 6;

          const dx = s.positions[ix]     - hx;
          const dy = s.positions[ix + 1] - hy;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < 2.5) {
            // Push particles away from fingertip with falloff
            const force = (2.5 - dist) / 2.5 * 0.22;
            s.positions[ix]     += (dx / (dist + 0.001)) * force;
            s.positions[ix + 1] += (dy / (dist + 0.001)) * force;
          }
        }

        // Wobble oscillation
        s.positions[ix + 2] += Math.sin(t * 1.2 + i * 0.08) * 0.003;

        // Color: interpolate toward template palette color + hand proximity tint
        const paletteColor = meta.palette[i % meta.palette.length];
        tempColor.setHex(paletteColor);

        // Brighter near hand
        if (hand.active) {
          const hx = hand.x * 9;
          const hy = hand.y * 6;
          const dx = s.positions[ix]     - hx;
          const dy = s.positions[ix + 1] - hy;
          const proximity = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 3.5);
          tempColor.lerp(new Color(0xffffff), proximity * 0.6);
        }

        // Slow color drift
        const drift = (Math.sin(t * 0.4 + i * 0.01) + 1) * 0.5;
        s.colors[ix]     = tempColor.r * (0.7 + drift * 0.3);
        s.colors[ix + 1] = tempColor.g * (0.7 + drift * 0.3);
        s.colors[ix + 2] = tempColor.b * (0.7 + drift * 0.3);
      }

      s.particleGeo.attributes.position.needsUpdate = true;
      s.particleGeo.attributes.color.needsUpdate    = true;

      // ── Particle size pulses slightly with hand movement ──────────────
      s.particleMat.size = 0.10 + Math.abs(Math.sin(t * 0.5)) * 0.04;

      // ── Mars rotation ─────────────────────────────────────────────────
      if (s.mars.visible) {
        s.mars.rotation.y += 0.003;
        s.marsAtmo.rotation.y -= 0.002;
      }

      // ── Rocket animation along spline ─────────────────────────────────
      if (splineRef.current && s.rocketGroup.visible) {
        rocketTRef.current = Math.min(rocketTRef.current + 0.004, 1);
        const pt     = splineRef.current.getPoint(rocketTRef.current);
        const nextPt = splineRef.current.getPoint(Math.min(rocketTRef.current + 0.01, 1));
        s.rocketGroup.position.copy(pt);
        s.rocketGroup.lookAt(nextPt);

        const zoom = 13 - rocketTRef.current * 7;
        s.camera.position.z = Math.max(zoom, 6);

        s.rocketGroup.shellMat.opacity = Math.min(rocketTRef.current * 3, 0.92);
        s.rocketGroup.flameMat.opacity = Math.min(rocketTRef.current * 2, 0.8);

        if (rocketTRef.current > 0.88) {
          const burst = (rocketTRef.current - 0.88) / 0.12;
          s.dustBurstPts.material.opacity = burst * 0.8;
          for (let i = 0; i < 300; i++) {
            const ang = (i / 300) * Math.PI * 2 + t * 2;
            const r   = burst * (0.5 + (i / 300) * 3);
            s.dustBurstPos[i * 3]     = Math.cos(ang) * r;
            s.dustBurstPos[i * 3 + 1] = (Math.random() - 0.5) * burst * 2;
            s.dustBurstPos[i * 3 + 2] = Math.sin(ang) * r;
          }
          s.dustBurstGeo.attributes.position.needsUpdate = true;
        }
      }

      s.renderer.render(s.scene, s.camera);
      renderFrameRef.current = requestAnimationFrame(tick);
    }

    renderFrameRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(renderFrameRef.current);
      s.dispose();
    };
  }, []);

  // ── Hand results ──────────────────────────────────────────────────────────
  const uiStateRef = useRef(uiState);
  useEffect(() => { uiStateRef.current = uiState; }, [uiState]);

  const isRecordingRef = useRef(isRecording);
  useEffect(() => { isRecordingRef.current = isRecording; }, [isRecording]);

  function clearCountdownTimers() {
    countdownTimersRef.current.forEach((id) => window.clearTimeout(id));
    countdownTimersRef.current = [];
  }

  function stopCamera() {
    cameraSessionActiveRef.current = false;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    handPosRef.current.active = false;
    landmarkerRef.current?.close?.();
    landmarkerRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (detectVideoFrameRef.current && typeof videoRef.current?.cancelVideoFrameCallback === 'function') {
      videoRef.current.cancelVideoFrameCallback(detectVideoFrameRef.current);
      detectVideoFrameRef.current = null;
    }
    if (detectFrameRef.current) {
      cancelAnimationFrame(detectFrameRef.current);
      detectFrameRef.current = null;
    }
    window.dispatchEvent(new CustomEvent('doer:gesture-resume'));
  }

  function onHandLandmarks(lm) {
    const trailCanvas = trailCanvasRef.current;
    if (!trailCanvas) return;

    const cx = trailCanvas.getContext('2d');
    if (!cx) return;

    if (!lm || lm.length < 21) {
      handPosRef.current.active = false;
      cx.fillStyle = 'rgba(0,0,0,0.12)';
      cx.fillRect(0, 0, trailCanvas.width, trailCanvas.height);
      return;
    }

    const tip = lm[8]; // index fingertip
    const px = (1 - tip.x) * trailCanvas.width;
    const py = tip.y * trailCanvas.height;

    // Update hand position for particle physics (normalised -1..1)
    handPosRef.current = {
      x: (1 - tip.x) * 2 - 1,
      y: -(tip.y * 2 - 1),
      active: true,
    };

    // Draw trail
    cx.fillStyle = 'rgba(0,0,0,0.08)';
    cx.fillRect(0, 0, trailCanvas.width, trailCanvas.height);
    cx.beginPath();
    cx.arc(px, py, 7, 0, Math.PI * 2);
    cx.fillStyle = 'rgba(0, 255, 180, 0.9)';
    cx.shadowBlur = 24;
    cx.shadowColor = '#00ffaa';
    cx.fill();
    cx.shadowBlur = 0;

    const point = { x: tip.x, y: tip.y };

    if (uiStateRef.current === 'register' && isRecordingRef.current) {
      recordedRef.current.push(point);
      setRecordProgress(Math.min(recordedRef.current.length / 90, 1));

      if (recordedRef.current.length >= 90) {
        setIsRecording(false);
        const fp = resample(recordedRef.current, 32);
        storedPrintRef.current = fp;
        localStorage.setItem('gestureFingerprint', JSON.stringify(fp));
        const transitionTimer = window.setTimeout(() => {
          cx.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
          liveSeqRef.current = [];
          verifyCountRef.current = 0;
          setUiState('verify');
        }, 800);
        countdownTimersRef.current.push(transitionTimer);
      }
    }

    if (uiStateRef.current === 'verify') {
      liveSeqRef.current.push(point);
      if (liveSeqRef.current.length > 90) liveSeqRef.current.shift();

      if (!storedPrintRef.current) {
        try {
          storedPrintRef.current = JSON.parse(localStorage.getItem('gestureFingerprint') || 'null');
        } catch {
          storedPrintRef.current = null;
        }
      }

      const stored = storedPrintRef.current;
      if (stored && liveSeqRef.current.length > 20) {
        const score = compareLandmarks(liveSeqRef.current, stored);
        setSimScore(score);
        if (score >= GESTURE_THRESHOLD) {
          verifyCountRef.current++;
          if (verifyCountRef.current >= 8) handleVerified();
        } else {
          verifyCountRef.current = 0;
        }
      }
    }
  }

  // ── MediaPipe Tasks Vision init ──────────────────────────────────────────
  const initMediaPipe = useCallback(async () => {
    stopCamera();
    setCameraError('');
    cameraSessionActiveRef.current = true;
    window.dispatchEvent(new CustomEvent('doer:gesture-suspend'));

    let landmarker = null;
    let stream = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not available in this browser.');
      }

      // Brief tick so global gesture cursor releases the webcam cleanly first
      await new Promise((resolve) => window.setTimeout(resolve, 60));
      if (!cameraSessionActiveRef.current) return;

      [landmarker, stream] = await Promise.all([
        createHandLandmarker({
          minHandDetectionConfidence: 0.65,
          minHandPresenceConfidence: 0.65,
          minTrackingConfidence: 0.62,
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
    } catch (error) {
      landmarker?.close?.();
      stream?.getTracks?.().forEach((t) => t.stop());
      if (cameraSessionActiveRef.current) {
        cameraSessionActiveRef.current = false;
        setCameraError(getCameraErrorMessage(error));
        window.dispatchEvent(new CustomEvent('doer:gesture-resume'));
      }
      return;
    }

    if (!cameraSessionActiveRef.current) {
      landmarker?.close?.();
      stream?.getTracks?.().forEach((t) => t.stop());
      return;
    }

    landmarkerRef.current = landmarker;
    streamRef.current = stream;

    const video = videoRef.current;
    if (video) {
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        // Autoplay fallback handled when readyState catches up
      }
    }

    let lastTimestampMs = 0;
    let lastVideoTime = -1;

    const processFrame = () => {
      if (!cameraSessionActiveRef.current || !landmarkerRef.current) {
        return;
      }

      const activeVideo = videoRef.current;
      const now = performance.now();

      if (
        activeVideo &&
        activeVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        activeVideo.currentTime !== lastVideoTime
      ) {
        try {
          lastTimestampMs = Math.max(lastTimestampMs + 1, Math.round(now));
          const result = landmarkerRef.current.detectForVideo(activeVideo, lastTimestampMs);
          onHandLandmarks(result.landmarks?.[0]);
          lastVideoTime = activeVideo.currentTime;
        } catch {
          // Skip transient frame error safely
        }
      }

      scheduleNext();
    };

    const scheduleNext = () => {
      if (!cameraSessionActiveRef.current) {
        return;
      }
      const activeVideo = videoRef.current;
      if (typeof activeVideo?.requestVideoFrameCallback === 'function') {
        detectVideoFrameRef.current = activeVideo.requestVideoFrameCallback(processFrame);
      } else {
        detectFrameRef.current = requestAnimationFrame(processFrame);
      }
    };

    scheduleNext();
  }, []);

  // ── Verified ─────────────────────────────────────────────────────────────
  function handleVerified() {
    setShowGreenGlow(true);
    setTimeout(() => setShowGreenGlow(false), 900);
    stopCamera();
    setUiState('landing');
    startLandingSequence();
  }

  function startLandingSequence() {
    const s = sceneRef.current;
    if (!s) return;

    s.mars.visible    = true;
    s.marsAtmo.visible = true;

    const stored = JSON.parse(localStorage.getItem('gestureFingerprint') || '[]');
    const pts = stored.map((p, i) => {
      const tP = i / stored.length;
      return new Vector3((p.x - 0.5) * 18, -(p.y - 0.5) * 11, 13 - tP * 21);
    });
    pts.push(new Vector3(0, 0.5, -5.4));
    splineRef.current = new CatmullRomCurve3(pts, false, 'catmullrom', 0.5);

    s.rocketGroup.visible = true;
    rocketTRef.current = 0;

    let prog = 0;
    const interval = setInterval(() => {
      prog = Math.min(prog + 0.004, 1);
      setLandingProgress(prog);
      if (prog >= 1) {
        clearInterval(interval);
        setTimeout(finishLanding, 400);
      }
    }, 16);
    landingTimerRef.current = interval;
  }

  function finishLanding() {
    setShowFlash(true);
    localStorage.setItem('gesture-cursor-active', 'true');
    const flashTimer = window.setTimeout(() => {
      setShowFlash(false);
      setUiState('done');
      stopCamera();
      onEnableCursor?.();
      onUnlock?.();
      window.setTimeout(
        () => window.dispatchEvent(new CustomEvent('doer:gesture-cursor-active')),
        180,
      );
    }, 600);
    countdownTimersRef.current.push(flashTimer);
  }

  // ── UI Actions ────────────────────────────────────────────────────────────
  async function startRegistration() {
    clearCountdownTimers();
    recordedRef.current = [];
    setIsRecording(false);
    setRecordProgress(0);
    setUiState('register');
    await initMediaPipe();

    if (!cameraSessionActiveRef.current) {
      return;
    }

    setCountdown(3);
    countdownTimersRef.current = [
      window.setTimeout(() => setCountdown(2), 1000),
      window.setTimeout(() => setCountdown(1), 2000),
      window.setTimeout(() => { setCountdown(null); setIsRecording(true); }, 3000),
    ];
  }

  async function startVerification() {
    liveSeqRef.current = [];
    verifyCountRef.current = 0;
    setSimScore(0);
    await initMediaPipe();
  }

  function resetGesture() {
    clearCountdownTimers();
    localStorage.removeItem('gestureFingerprint');
    localStorage.removeItem('gesture-cursor-active');
    storedPrintRef.current = null;
    stopCamera();
    recordedRef.current = [];
    liveSeqRef.current = [];
    verifyCountRef.current = 0;
    setIsRecording(false);
    setCountdown(null);
    setUiState('welcome');
    setSimScore(0);
    setLandingProgress(0);
    setRecordProgress(0);
    splineRef.current = null;
    const s = sceneRef.current;
    if (s) {
      s.rocketGroup.visible = false;
      s.mars.visible = false;
      s.marsAtmo.visible = false;
      s.camera.position.z = 13;
    }
  }

  // ── Custom Template Builder ───────────────────────────────────────────────
  function processImageFile(file) {
    setDropError('');
    if (!file.type.startsWith('image/')) {
      setDropError('Please drop an image file (PNG, JPG, SVG, WebP)');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const result = imageToParticleTargets(img);
        if (!result) {
          setDropError('Image is too light/empty — try a drawing or logo with dark lines on white.');
          return;
        }
        const id = `custom_${Date.now()}`;
        const label = `🖼 ${file.name.replace(/\.[^.]+$/, '').slice(0, 14)}`;
        const newTmpl = { id, label, targets: result.targets, palette: result.palette, thumb: e.target.result };
        setCustomTemplates((prev) => [...prev, newTmpl]);
        setTemplate(id);
        setShowDropZone(false);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDropDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processImageFile(file);
  }

  function handleDragOver(e) {
    e.preventDefault();
    setDropDragging(true);
  }

  function handleDragLeave() {
    setDropDragging(false);
  }

  function handleFileInput(e) {
    const file = e.target.files?.[0];
    if (file) processImageFile(file);
  }

  function removeCustomTemplate(id) {
    setCustomTemplates((prev) => prev.filter((c) => c.id !== id));
    if (template === id) setTemplate('space');
  }

  // Trail canvas resize
  useEffect(() => {
    const c = trailCanvasRef.current;
    if (!c) return;
    function resize() { c.width = window.innerWidth; c.height = window.innerHeight; }
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  useEffect(() => {
    if (uiState === 'verify') startVerification();
    return () => {
      clearCountdownTimers();
      stopCamera();
      if (landingTimerRef.current) clearInterval(landingTimerRef.current);
    };
  }, [uiState]);

  const hasPrint = Boolean(localStorage.getItem('gestureFingerprint'));
  const showParticleControls = uiState === 'welcome' || uiState === 'register' || uiState === 'verify';
  const isCameraLive = uiState === 'register' || uiState === 'verify';
  const activeTemplateMeta =
    customTemplates.find((item) => item.id === template) ??
    { id: template, label: TEMPLATE_META[template]?.label ?? 'Interactive field' };
  const verificationHint =
    uiState === 'verify'
      ? 'Repeat the same hand path and keep your face plus hand inside the frame.'
      : uiState === 'register'
        ? 'Keep your face visible, raise your hand, and draw one clean sign with the index finger.'
        : 'Choose a particle world, then register a sign to unlock the site-wide gesture cursor.';

  return (
    <div className="gesture-space-page">
      {/* Three.js canvas */}
      <canvas className="gesture-canvas" ref={canvasRef} />

      {/* Fingertip trail canvas */}
      <canvas className="gesture-trail-canvas" ref={trailCanvasRef} />

      {/* Verified glow */}
      <AnimatePresence>
        {showGreenGlow && (
          <motion.div className="gesture-verified-glow"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
          />
        )}
      </AnimatePresence>

      {/* Portal flash */}
      <AnimatePresence>
        {showFlash && (
          <motion.div className="gesture-portal-flash"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
          />
        )}
      </AnimatePresence>

      {/* ── Particle Template Toolbar ── */}
      {showParticleControls && (
        <motion.div
          className="gesture-template-toolbar"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: easing.standard }}
        >
          {/* Built-in templates */}
          {Object.entries(TEMPLATE_META).map(([key, meta]) => (
            <button
              key={key}
              className={`gesture-template-btn ${template === key ? 'gesture-template-btn-active' : ''}`}
              onClick={() => setTemplate(key)}
              type="button"
            >
              {meta.label}
            </button>
          ))}

          {/* Custom image templates */}
          {customTemplates.map((c) => (
            <div key={c.id} className="gesture-template-custom-wrap">
              <button
                className={`gesture-template-btn gesture-template-btn-custom ${template === c.id ? 'gesture-template-btn-active' : ''}`}
                onClick={() => setTemplate(c.id)}
                type="button"
                title={c.label}
              >
                <img src={c.thumb} alt="custom" className="gesture-template-thumb" />
                <span>{c.label}</span>
              </button>
              <button
                className="gesture-template-remove"
                onClick={() => removeCustomTemplate(c.id)}
                type="button"
                title="Remove"
              >×</button>
            </div>
          ))}

          {/* Add custom template button */}
          <button
            className={`gesture-template-btn gesture-template-add-btn ${showDropZone ? 'gesture-template-btn-active' : ''}`}
            onClick={() => setShowDropZone((v) => !v)}
            type="button"
            title="Add custom image template"
          >
            + Add shape
          </button>
        </motion.div>
      )}

      {/* ── Drop Zone Panel ── */}
      <AnimatePresence>
        {showDropZone && (
          <motion.div
            className="gesture-dropzone-panel"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.28, ease: easing.standard }}
          >
            <div
              className={`gesture-dropzone-area ${dropDragging ? 'gesture-dropzone-area-over' : ''}`}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && fileInputRef.current?.click()}
            >
              <span className="gesture-dropzone-icon">🖼</span>
              <p className="gesture-dropzone-label">
                {dropDragging ? 'Release to load' : 'Drop an image or tap to browse'}
              </p>
              <p className="gesture-dropzone-hint">
                PNG, JPG, SVG, WebP · Dark lines on light background work best
              </p>
              {dropError && <p className="gesture-dropzone-error">{dropError}</p>}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="gesture-dropzone-input"
              onChange={handleFileInput}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── UI overlay ── */}
      <div className="gesture-ui-overlay">
        {uiState === 'landing' ? (
          <AnimatePresence mode="wait">
            <motion.div key="landing" className="gesture-landing-hud"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
            >
              <div className="gesture-landing-title">LANDING…</div>
              <div className="gesture-landing-bar">
                <motion.div className="gesture-landing-fill"
                  animate={{ width: `${landingProgress * 100}%` }}
                  transition={{ ease: 'linear', duration: 0.016 }}
                />
              </div>
              <div className="gesture-landing-sub">Rocket tracing your gesture sign toward Mars</div>
            </motion.div>
          </AnimatePresence>
        ) : (
          <div className="gesture-lab-shell">
            <div className="gesture-lab-rail gesture-lab-rail-primary">
              <AnimatePresence mode="wait">

                {/* WELCOME */}
                {uiState === 'welcome' && (
                  <motion.div key="welcome" className="gesture-card"
                    initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: durations.slow, ease: easing.standard }}
                  >
                    <div className="gesture-card-icon">✋</div>
                    <h2 className="gesture-card-title">Your Hand. Your Key.</h2>
                    <p className="gesture-card-desc">
                      Draw your personal hand sign with your index finger — it becomes your
                      unique gesture password. Verified locally, never uploaded. Move your
                      hand to control the particles above.
                    </p>
                    <div className="gesture-card-actions">
                      <button className="gesture-btn-primary" onClick={startRegistration} type="button">
                        Register my gesture
                      </button>
                      <button
                        className="gesture-btn-ghost"
                        onClick={() => {
                          stopCamera();
                          onEnableCursor?.();
                          window.dispatchEvent(new CustomEvent('doer:gesture-cursor-active'));
                        }}
                        type="button"
                      >
                        Enable hand cursor now
                      </button>
                    </div>
                    {cameraError && <p className="gesture-error">{cameraError}</p>}
                  </motion.div>
                )}

                {/* REGISTER */}
                {uiState === 'register' && (
                  <motion.div key="register" className="gesture-card"
                    initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: durations.slow, ease: easing.standard }}
                  >
                    {countdown !== null ? (
                      <>
                        <motion.div className="gesture-countdown"
                          key={countdown}
                          initial={{ scale: 2, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.5, opacity: 0 }}
                          transition={{ duration: 0.5 }}
                        >
                          {countdown}
                        </motion.div>
                        <p className="gesture-card-desc">Get ready to draw your sign…</p>
                      </>
                    ) : (
                      <>
                        <div className="gesture-recording-dot" />
                        <h2 className="gesture-card-title">Draw your sign now</h2>
                        <p className="gesture-card-desc">
                          Move your index finger in a unique shape you'll remember.
                        </p>
                        <div className="gesture-progress-bar">
                          <div className="gesture-progress-fill" style={{ width: `${recordProgress * 100}%` }} />
                        </div>
                        <p className="gesture-score-label">
                          <strong>{Math.round(recordProgress * 90)}</strong> / 90 frames
                        </p>
                      </>
                    )}
                  </motion.div>
                )}

                {/* VERIFY */}
                {uiState === 'verify' && (
                  <motion.div key="verify" className="gesture-card"
                    initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: durations.slow, ease: easing.standard }}
                  >
                    <div className="gesture-card-icon">🔐</div>
                    <h2 className="gesture-card-title">Repeat your sign</h2>
                    <p className="gesture-card-desc">
                      Show the same gesture to verify. The bar fills as your sign is recognised.
                    </p>
                    <div className="gesture-score-bar">
                      <motion.div className="gesture-score-fill"
                        animate={{ width: `${simScore * 100}%` }}
                        transition={{ ease: 'easeOut', duration: 0.2 }}
                      />
                    </div>
                    <p className="gesture-score-label">
                      Match: <strong>{Math.round(simScore * 100)}%</strong>
                      {simScore >= GESTURE_THRESHOLD ? ' ✓' : ''}
                    </p>
                    {cameraError && <p className="gesture-error">{cameraError}</p>}
                  </motion.div>
                )}

                {/* DONE */}
                {uiState === 'done' && (
                  <motion.div key="done" className="gesture-card"
                    initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: durations.slow, ease: easing.standard }}
                  >
                    <div className="gesture-card-icon">🚀</div>
                    <h2 className="gesture-card-title">Gesture Control Unlocked</h2>
                    <p className="gesture-card-desc">
                      Site-wide hand cursor is live across Doer OS. Point, pinch to click or drag,
                      use two fingers to scroll, or swipe with an open palm to switch pages.
                    </p>
                    <div className="gesture-card-actions">
                      <button
                        className="gesture-btn-primary"
                        onClick={() => onUnlock?.()}
                        type="button"
                      >
                        Go to workspace
                      </button>
                      <button
                        className="gesture-btn-ghost"
                        onClick={resetGesture}
                        type="button"
                      >
                        Re-register sign
                      </button>
                    </div>
                  </motion.div>
                )}

              </AnimatePresence>

              {uiState === 'verify' && hasPrint ? (
                <button className="gesture-reset-btn" onClick={resetGesture}>↺ Re-register</button>
              ) : null}
            </div>

            <div className={`gesture-lab-rail gesture-lab-rail-secondary ${isCameraLive ? 'gesture-lab-rail-secondary-live' : ''}`}>
              <motion.aside
                className="gesture-side-panel gesture-side-panel-camera"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: durations.base, ease: easing.standard }}
              >
                <span className="gesture-side-kicker">Live calibration</span>
                <strong>{isCameraLive ? 'Keep your face and hand in frame' : 'Wide particle field'}</strong>
                <p>{verificationHint}</p>

                {isCameraLive ? (
                  <div className="gesture-webcam-pip gesture-webcam-pip-panel">
                    <video
                      muted
                      playsInline
                      autoPlay
                      ref={videoRef}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
                    />
                  </div>
                ) : (
                  <div className="gesture-side-empty">
                    <span>Camera opens only during register or verify.</span>
                  </div>
                )}
              </motion.aside>

              <motion.aside
                className="gesture-side-panel gesture-side-panel-meta"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: durations.base, ease: easing.standard, delay: 0.06 }}
              >
                <span className="gesture-side-kicker">Active field</span>
                <strong>{activeTemplateMeta.label}</strong>
                <p>
                  The center stays clear for particles and hand tracking while the controls live on the side.
                </p>
                <div className="gesture-side-badges">
                  <span>{hasPrint ? 'Gesture saved locally' : 'No saved gesture yet'}</span>
                  <span>{showParticleControls ? 'Particles react live to your fingertip' : 'Gesture cursor ready'}</span>
                </div>
              </motion.aside>
            </div>
          </div>
        )}
      </div>

      {/* Hand status indicator */}
      {(uiState === 'register' || uiState === 'verify') && (
        <motion.div className="gesture-hand-indicator"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
        >
          Move your hand — particles respond in real time
        </motion.div>
      )}
    </div>
  );
}
