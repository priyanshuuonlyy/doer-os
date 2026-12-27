import * as THREE from 'three';
import { ARES_CONSTANTS } from './aresMarsContract.js';

const R_MARS = ARES_CONSTANTS.R_MARS;
const WING_HALF_SPAN = ARES_CONSTANTS.WING_HALF_SPAN;
const SUN_DIR = new THREE.Vector3(...ARES_CONSTANTS.SUN_DIR_TUPLE).normalize();

function fract(x) { return x - Math.floor(x); }
function mix(a, b, t) { return a + (b - a) * t; }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function hash2(x, y) {
  let p3x = fract(Math.fround(Math.fround(x) * Math.fround(0.1031)));
  let p3y = fract(Math.fround(Math.fround(y) * Math.fround(0.1031)));
  let p3z = p3x;
  const c33 = Math.fround(33.33);
  const d = Math.fround(
    Math.fround(p3x * Math.fround(p3y + c33)) +
      Math.fround(p3y * Math.fround(p3z + c33)) +
      Math.fround(p3z * Math.fround(p3x + c33))
  );
  p3x = Math.fround(p3x + d);
  p3y = Math.fround(p3y + d);
  p3z = Math.fround(p3z + d);
  return fract(Math.fround(Math.fround(p3x + p3y) * p3z));
}

const MARS_NOISE_GLSL = `
  float hash2(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float valueNoise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash2(i);
    float b = hash2(i + vec2(1.0, 0.0));
    float c = hash2(i + vec2(0.0, 1.0));
    float d = hash2(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm4(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      v += amp * valueNoise2(p);
      p = vec2(p.x * 1.92 - p.y * 0.54 + 17.3, p.x * 0.54 + p.y * 1.92 + 31.7);
      amp *= 0.5;
    }
    return v;
  }

  float ridgedFbm(vec2 p) {
    float sum = 0.0;
    float amp = 0.55;
    float weight = 1.0;
    for (int i = 0; i < 4; i++) {
      float n = 1.0 - abs(valueNoise2(p) * 2.0 - 1.0);
      n = n * n * weight;
      weight = clamp(n * 1.85, 0.2, 1.0);
      sum += n * amp;
      p = vec2(p.x * 2.04 + p.y * 0.36 + 11.4, -p.x * 0.36 + p.y * 2.04 + 23.1);
      amp *= 0.48;
    }
    return sum;
  }

  float craterLayer(vec2 p, float cellSize, float depthScale) {
    vec2 g = p / cellSize;
    vec2 i = floor(g);
    float h = 0.0;
    for (int dz = -1; dz <= 1; dz++) {
      for (int dx = -1; dx <= 1; dx++) {
        vec2 c = i + vec2(float(dx), float(dz));
        float seed = hash2(c * vec2(1.31, 1.73) + vec2(7.1, 3.9));
        if (seed < 0.44) continue;
        vec2 o = c + vec2(
          0.2 + 0.6 * hash2(c + vec2(19.2, 5.7)),
          0.2 + 0.6 * hash2(c + vec2(2.3, 41.1))
        );
        float r = 0.14 + 0.29 * hash2(c + vec2(13.7, 29.4));
        float d = length(g - o) / r;
        if (d < 1.6) {
          float bowl = d < 1.0 ? (pow(d, 2.2) - 1.0) : 0.0;
          float rim = exp(-pow((d - 1.01) / 0.14, 2.0)) * 0.30;
          float peak = d < 0.24 ? (1.0 - d / 0.24) * 0.18 * smoothstep(0.22, 0.36, r) : 0.0;
          h += (bowl + rim + peak) * depthScale * r;
        }
      }
    }
    return h;
  }

  float marsHeight(vec2 p) {
    float wx = fbm4(p * 0.000045 + vec2(3.1, 7.4)) - 0.5;
    float wz = fbm4(p * 0.000045 + vec2(11.7, 2.3)) - 0.5;
    vec2 pw = p + vec2(wx, wz) * 4200.0;

    float macro = fbm4(pw * 0.000018) * 1900.0;
    float ridges = ridgedFbm(pw * 0.000085) * 1850.0;
    float mesasRaw = fbm4(pw * 0.00024 + vec2(4.1, -2.3));
    float mesas = floor(mesasRaw * 5.0) * 105.0 + smoothstep(0.42, 0.70, fract(mesasRaw * 5.0)) * 105.0;

    float chasmCenter = sin(p.y * 0.000038) * 11500.0 + sin(p.y * 0.00011) * 3200.0;
    float distChasm = abs(p.x - chasmCenter);
    float chasmWidth = 6400.0 + fbm4(vec2(p.y, p.x) * 0.00009) * 3800.0;
    float wallLin = smoothstep(chasmWidth * 0.32, chasmWidth, distChasm);
    float chasmWall = (floor(wallLin * 4.0) + smoothstep(0.35, 0.72, fract(wallLin * 4.0))) / 4.0;
    float chasmCarve = -(1.0 - chasmWall) * 2850.0;

    float branchCenter = chasmCenter + sin(p.y * 0.00008 + 1.4) * 14000.0 + 13500.0;
    float branchLin = smoothstep(1250.0, 4400.0, abs(p.x - branchCenter));
    float branchWall = (floor(branchLin * 3.0) + smoothstep(0.36, 0.74, fract(branchLin * 3.0))) / 3.0;
    float branchCarve = -(1.0 - branchWall) * 1350.0;

    float faultCenter = chasmCenter - 14200.0 + cos(p.y * 0.000075) * 4800.0;
    float faultWall = smoothstep(900.0, 3100.0, abs(p.x - faultCenter));
    float faultCarve = -(1.0 - faultWall) * 920.0;

    float craters =
      craterLayer(p, 28000.0, 1650.0) +
      craterLayer(p, 6500.0, 580.0) +
      craterLayer(p, 1400.0, 145.0);

    float detail = (fbm4(pw * 0.0018) - 0.5) * 155.0;
    return macro + ridges + mesas + chasmCarve + branchCarve + faultCarve + craters + detail;
  }
`;

function buildClipmapRingGeometry(gridCount, step, hasInnerHole) {
  const half = gridCount / 2;
  const innerHalf = hasInnerHole ? Math.floor(gridCount / 6) - 1 : -1;
  const positions = [];
  const uvs = [];
  const skirts = [];
  const indices = [];

  const stride = gridCount + 1;
  for (let j = 0; j <= gridCount; j++) {
    for (let i = 0; i <= gridCount; i++) {
      const gx = i - half;
      const gz = j - half;
      positions.push(gx * step, 0, gz * step);
      uvs.push(i / gridCount, j / gridCount);
      const isOuterEdge = i === 0 || j === 0 || i === gridCount || j === gridCount;
      skirts.push(isOuterEdge ? 1.0 : 0.0);
    }
  }

  for (let j = 0; j < gridCount; j++) {
    for (let i = 0; i < gridCount; i++) {
      if (hasInnerHole) {
        const cx = i + 0.5 - half;
        const cz = j + 0.5 - half;
        if (Math.abs(cx) < innerHalf && Math.abs(cz) < innerHalf) {
          continue;
        }
      }
      const a = j * stride + i;
      const b = a + 1;
      const c = (j + 1) * stride + i;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aSkirt', new THREE.Float32BufferAttribute(skirts, 1));
  geo.setIndex(indices);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 2500000);
  return geo;
}

function createHullTextureSet() {
  const size = 2048;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#7a7a7a';
  rCtx.fillRect(0, 0, size, size);

  const tileW = 44;
  const tileH = 34;
  for (let y = 0; y < size; y += tileH) {
    const rowIdx = Math.floor(y / tileH);
    const offset = (rowIdx % 2) * (tileW * 0.5);
    for (let x = -tileW; x < size + tileW; x += tileW) {
      const n = hash2(x * 0.13 + rowIdx, y * 0.19);
      const warm = Math.round(hash2(x * 0.41, y * 0.37) * 14);
      const base = Math.round(212 + n * 28);
      ctx.fillStyle = `rgb(${Math.min(255, base + warm)}, ${Math.min(255, base + Math.floor(warm * 0.5))}, ${base - 4})`;
      ctx.fillRect(x + offset + 1, y + 1, tileW - 2, tileH - 2);

      ctx.strokeStyle = 'rgba(38, 42, 48, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x + offset, y, tileW, tileH);

      bCtx.fillStyle = `rgb(${175 + Math.round(n * 35)}, ${175 + Math.round(n * 35)}, ${175 + Math.round(n * 35)})`;
      bCtx.fillRect(x + offset + 2, y + 2, tileW - 4, tileH - 4);
      bCtx.strokeStyle = '#343434';
      bCtx.lineWidth = 2;
      bCtx.strokeRect(x + offset, y, tileW, tileH);

      const rv = Math.round(98 + n * 42);
      rCtx.fillStyle = `rgb(${rv}, ${rv}, ${rv})`;
      rCtx.fillRect(x + offset + 1, y + 1, tileW - 2, tileH - 2);
    }
  }

  const scorchGrad = ctx.createLinearGradient(0, 0, 0, size);
  scorchGrad.addColorStop(0.0, 'rgba(62, 42, 30, 0.42)');
  scorchGrad.addColorStop(0.28, 'rgba(84, 56, 38, 0.18)');
  scorchGrad.addColorStop(0.76, 'rgba(42, 34, 32, 0.08)');
  scorchGrad.addColorStop(1.0, 'rgba(26, 24, 28, 0.32)');
  ctx.fillStyle = scorchGrad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 110; i++) {
    const sx = hash2(i, 4.7) * size;
    const sy = hash2(i, 9.2) * size * 0.65;
    const len = 140 + hash2(i, 15.1) * 420;
    ctx.strokeStyle = `rgba(64, 42, 28, ${0.08 + hash2(i, 11.4) * 0.16})`;
    ctx.lineWidth = 2 + hash2(i, 21.3) * 7;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (hash2(i, 3.1) - 0.5) * 28, sy + len);
    ctx.stroke();
  }

  ctx.fillStyle = '#171a22';
  ctx.fillRect(0, 0, 355, size);
  ctx.fillRect(size - 355, 0, 355, size);

  ctx.strokeStyle = 'rgba(28, 34, 44, 0.58)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.68);
  ctx.lineTo(size, size * 0.68);
  ctx.stroke();

  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, 355, size);
  rCtx.fillRect(size - 355, 0, 355, size);

  ctx.strokeStyle = 'rgba(28, 36, 46, 0.48)';
  ctx.lineWidth = 4;
  ctx.strokeRect(size * 0.39, size * 0.28, size * 0.22, size * 0.44);
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.28);
  ctx.lineTo(size * 0.5, size * 0.72);
  ctx.stroke();

  bCtx.strokeStyle = '#181818';
  bCtx.lineWidth = 6;
  bCtx.strokeRect(size * 0.39, size * 0.28, size * 0.22, size * 0.44);

  const drawNasaMeatball = (cx, cy, r) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#0b3d91';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = Math.max(2, r * 0.055);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.28, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fc3d21';
    ctx.lineWidth = Math.max(3, r * 0.14);
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.52);
    ctx.lineTo(-r * 0.12, -r * 0.65);
    ctx.lineTo(r * 0.72, r * 0.22);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(r * 0.48)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NASA', 0, 2);
    ctx.restore();
  };

  const drawUsFlag = (x, y, w, h) => {
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#b91c1c';
    for (let s = 0; s < 7; s += 2) {
      ctx.fillRect(x, y + (s * h) / 7, w, h / 7);
    }
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(x, y, w * 0.42, (h * 4) / 7);
    ctx.strokeStyle = 'rgba(20, 26, 36, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  };

  const drawFlankIdentity = (cx, cy, rotRad, mirrorRead = false) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotRad);
    if (mirrorRead) {
      ctx.scale(-1, 1);
    }

    ctx.fillStyle = '#252f3d';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('NASA', -115, -56);

    drawNasaMeatball(-145, 4, 42);

    ctx.fillStyle = '#131924';
    ctx.font = 'bold 68px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('ARES-4', -85, 4);

    drawUsFlag(182, -20, 72, 42);
    ctx.restore();
  };

  drawFlankIdentity(545, size * 0.52, Math.PI * 0.5, false);
  drawFlankIdentity(size - 545, size * 0.52, -Math.PI * 0.5, false);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  return { map, bumpMap, roughnessMap };
}

function createWingInsigniaTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;
  const r = size * 0.36;

  ctx.fillStyle = '#0b3d91';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 1.24, r * 0.38, -0.35, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#fc3d21';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.85, cy + r * 0.48);
  ctx.lineTo(cx - r * 0.1, cy - r * 0.62);
  ctx.lineTo(cx + r * 0.7, cy + r * 0.22);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NASA', cx, cy + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createHeatShieldTextureSet() {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bCtx = bc.getContext('2d');

  ctx.fillStyle = '#14171d';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#555555';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 20) {
    const offset = ((y / 20) % 2) * 14;
    for (let x = -28; x < size + 28; x += 28) {
      const n = hash2(x * 0.37, y * 0.51);
      const shade = 18 + Math.floor(n * 18);
      const warm = Math.floor(n * 5);
      ctx.fillStyle = `rgb(${shade + warm}, ${shade + 1}, ${shade + 4})`;
      ctx.fillRect(x + offset + 1, y + 1, 26, 18);

      const bv = 135 + Math.floor(n * 55);
      bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bCtx.fillRect(x + offset + 2, y + 2, 24, 16);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 4);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 4);

  return { map, bumpMap };
}

function createSolarPanelTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0e1b38';
  ctx.fillRect(0, 0, size, size);

  const cols = 3;
  const rows = 2;
  const pad = 10;
  const cw = (size - pad * (cols + 1)) / cols;
  const ch = (size - pad * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      const bx = pad + q * (cw + pad);
      const by = pad + r * (ch + pad);
      ctx.fillStyle = '#142a57';
      ctx.fillRect(bx, by, cw, ch);

      ctx.strokeStyle = 'rgba(182, 206, 238, 0.35)';
      ctx.lineWidth = 1.5;
      for (let gx = bx + 20; gx < bx + cw; gx += 22) {
        ctx.beginPath();
        ctx.moveTo(gx, by);
        ctx.lineTo(gx, by + ch);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(220, 184, 102, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(bx, by, cw, ch);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildLoftedFuselageGeometry() {
  const segZ = 30;
  const segRing = 40;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segZ; i++) {
    const v = i / segZ;
    const z = mix(-12.8, 10.8, v);

    const noseTaper = smoothstep(0.0, 0.34, v);
    const halfW = mix(1.38, 3.05, noseTaper) * (1.0 - 0.08 * smoothstep(0.82, 1.0, v));
    const topH = mix(1.05, 2.38, smoothstep(0.0, 0.36, v)) * (1.0 - 0.10 * smoothstep(0.82, 1.0, v));
    const botH = mix(0.68, 0.96, smoothstep(0.0, 0.28, v));
    const yShift = mix(-0.08, 0.08, smoothstep(0.0, 0.4, v));

    for (let j = 0; j <= segRing; j++) {
      const u = j / segRing;
      const a = u * Math.PI * 2 - Math.PI * 0.5;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      const x = Math.sign(ca) * Math.pow(Math.abs(ca), 0.74) * halfW;
      const y = (sa >= 0 ? Math.pow(sa, 0.92) * topH : -Math.pow(-sa, 0.44) * botH) + yShift;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segRing + 1;
  for (let i = 0; i < segZ; i++) {
    for (let j = 0; j < segRing; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const aftCenterIdx = positions.length / 3;
  positions.push(0, 0.1, 10.8);
  uvs.push(0.5, 1.0);
  const lastRow = segZ * stride;
  for (let j = 0; j < segRing; j++) {
    indices.push(lastRow + j, lastRow + j + 1, aftCenterIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildNoseCapGeometry() {
  const segZ = 14;
  const segRing = 40;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segZ; i++) {
    const v = i / segZ;
    const z = mix(-15.7, -12.55, v);
    const rFactor = Math.pow(Math.sin(v * Math.PI * 0.5), 0.62);
    const halfW = 1.42 * rFactor + 0.08;
    const topH = 1.08 * rFactor + 0.06;
    const botH = 0.72 * rFactor + 0.06;
    const yShift = mix(-0.18, -0.08, v);

    for (let j = 0; j <= segRing; j++) {
      const u = j / segRing;
      const a = u * Math.PI * 2 - Math.PI * 0.5;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const x = Math.sign(ca) * Math.pow(Math.abs(ca), 0.78) * halfW;
      const y = (sa >= 0 ? Math.pow(sa, 0.90) * topH : -Math.pow(-sa, 0.48) * botH) + yShift;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segRing + 1;
  for (let i = 0; i < segZ; i++) {
    for (let j = 0; j < segRing; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildBowShockGeometry() {
  const segU = 38;
  const segV = 20;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const zApex = mix(-16.15, -8.4, v);
    const zTipAft = mix(6.8, 12.2, v);
    const spanAtV = mix(WING_HALF_SPAN + 0.42, WING_HALF_SPAN + 1.15, v);
    const yApex = mix(-0.22, -1.25, Math.sin(v * Math.PI * 0.7));

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const s = (u - 0.5) * 2.0;
      const absS = Math.abs(s);

      const x = s * spanAtV;
      const z = mix(zApex, zTipAft, Math.pow(absS, 1.38));
      const cup = Math.pow(absS, 1.75) * 0.95 - (1.0 - absS) * 0.38;
      const y = yApex + cup + smoothstep(0.88, 1.0, absS) * 0.72;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildPlasmaRibbonsGeometry() {
  const ribbonSpecs = [
    { sign: -1, x0: 1.6, x1: 4.8, z0: -14.8, z1: 22.0, y0: 0.4, y1: 3.1, w: 2.2 },
    { sign: 1, x0: 1.6, x1: 4.8, z0: -14.8, z1: 22.0, y0: 0.4, y1: 3.1, w: 2.2 },
    { sign: -1, x0: 3.6, x1: 8.6, z0: -3.5, z1: 26.0, y0: -0.2, y1: 2.0, w: 2.8 },
    { sign: 1, x0: 3.6, x1: 8.6, z0: -3.5, z1: 26.0, y0: -0.2, y1: 2.0, w: 2.8 },
    { sign: -1, x0: WING_HALF_SPAN, x1: WING_HALF_SPAN + 3.2, z0: 6.5, z1: 29.0, y0: -0.3, y1: 1.5, w: 2.6 },
    { sign: 1, x0: WING_HALF_SPAN, x1: WING_HALF_SPAN + 3.2, z0: 6.5, z1: 29.0, y0: -0.3, y1: 1.5, w: 2.6 },
  ];

  const positions = [];
  const uvs = [];
  const indices = [];
  const segLen = 22;

  ribbonSpecs.forEach((spec) => {
    const baseVertex = positions.length / 3;
    for (let i = 0; i <= segLen; i++) {
      const v = i / segLen;
      const z = mix(spec.z0, spec.z1, v);
      const cx = spec.sign * mix(spec.x0, spec.x1, Math.pow(v, 0.85));
      const cy = mix(spec.y0, spec.y1, v) + Math.sin(v * Math.PI) * 0.45;
      const halfSpan = mix(spec.w * 0.35, spec.w, v);

      positions.push(cx - halfSpan * 0.5, cy - halfSpan * 0.35, z);
      uvs.push(0.0, v);

      positions.push(cx + halfSpan * 0.5, cy + halfSpan * 0.35, z);
      uvs.push(1.0, v);
    }

    for (let i = 0; i < segLen; i++) {
      const a = baseVertex + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Pure Three.js renderer, scene graph, shaders, procedural PBR textures,
 * particle systems, and zero-leak GPU disposal for ARES-4 Mars Exploration.
 */
export function createAresMarsVisuals({ canvas, container, disposables } = {}) {
  const hostContainer = container || canvas?.parentElement || (typeof document !== 'undefined' ? document.body : null);
  const initW = Math.max(1, hostContainer?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280));
  const initH = Math.max(1, hostContainer?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720));

  const trackedGeometries = new Set();
  const trackedMaterials = new Set();
  const trackedTextures = new Set();

  const trackGeo = (geo) => {
    if (geo) {
      trackedGeometries.add(geo);
      disposables?.trackGeometry?.(geo);
    }
    return geo;
  };
  const trackMat = (mat) => {
    if (mat) {
      trackedMaterials.add(mat);
      disposables?.trackMaterial?.(mat);
    }
    return mat;
  };
  const trackTex = (tex) => {
    if (tex) {
      trackedTextures.add(tex);
      disposables?.trackTexture?.(tex);
    }
    return tex;
  };

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    logarithmicDepthBuffer: true,
  });
  const pixelRatio = Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(initW, initH, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  disposables?.trackRenderer?.(renderer);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020408);

  const camera = new THREE.PerspectiveCamera(48, initW / initH, 0.5, 2600000);

  const sunLight = new THREE.DirectionalLight(0xfff0da, 4.2);
  sunLight.position.copy(SUN_DIR).multiplyScalar(5000);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -24;
  sunLight.shadow.camera.right = 24;
  sunLight.shadow.camera.top = 24;
  sunLight.shadow.camera.bottom = -24;
  sunLight.shadow.camera.near = 100;
  sunLight.shadow.camera.far = 10000;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);

  let trackedShadowMap = sunLight.shadow?.map || null;
  if (trackedShadowMap) {
    disposables?.trackDisposable?.(trackedShadowMap);
  }

  const rimFillLight = new THREE.DirectionalLight(0x6fa6df, 0.52);
  rimFillLight.position.copy(SUN_DIR).multiplyScalar(-2400).add(new THREE.Vector3(0, 600, 0));
  scene.add(rimFillLight);

  const marsBounceLight = new THREE.HemisphereLight(0x7fb2e6, 0xb85935, 0.48);
  scene.add(marsBounceLight);

  const plasmaLight = new THREE.PointLight(0xff722b, 0, 150, 1.5);
  scene.add(plasmaLight);

  // Starfield (3600 stars)
  const starCount = 3600;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const starSize = new Float32Array(starCount);
  const starPalette = [
    new THREE.Color(0xffffff),
    new THREE.Color(0xdbeafe),
    new THREE.Color(0xffe7c7),
    new THREE.Color(0xbcd8ff),
  ];
  for (let i = 0; i < starCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    let phi = Math.acos(2 * v - 1);
    if (i < 1000) {
      phi = Math.PI * 0.5 + (Math.random() - 0.5) * 0.42;
    }
    const r = 1850000;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const col = starPalette[Math.floor(Math.random() * starPalette.length)];
    const bright = 0.42 + Math.pow(Math.random(), 2.5) * 0.58;
    starCol[i * 3] = col.r * bright;
    starCol[i * 3 + 1] = col.g * bright;
    starCol[i * 3 + 2] = col.b * bright;
    starSize[i] = 1.1 + Math.pow(Math.random(), 3.2) * 3.5;
  }

  const starGeo = trackGeo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  const starMat = trackMat(new THREE.ShaderMaterial({
    uniforms: {
      uFade: { value: 1.0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float aSize;
      varying vec3 vColor;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vColor;
      uniform float uFade;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float d = length(c);
        if (d > 0.5) discard;
        float alpha = smoothstep(0.5, 0.05, d) * uFade;
        gl_FragColor = vec4(vColor, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  }));
  const starfield = new THREE.Points(starGeo, starMat);
  starfield.frustumCulled = false;
  starfield.renderOrder = -20;
  scene.add(starfield);

  // Orbital Mars Base Sphere with Valles Marineris scar & Tharsis calderas
  const planetBaseGeo = trackGeo(new THREE.SphereGeometry(R_MARS - 6500, 128, 96));
  const planetBaseMat = trackMat(new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: SUN_DIR.clone() },
      uShipXZ: { value: new THREE.Vector2(0, 0) },
      uPlanetCenter: { value: new THREE.Vector3(0, -(R_MARS + 120000), 0) },
      uLowAltMix: { value: 0.0 },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWorldPos;
      varying vec3 vSphereNorm;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vSphereNorm = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uSunDir;
      uniform vec2 uShipXZ;
      uniform float uLowAltMix;
      varying vec3 vWorldPos;
      varying vec3 vSphereNorm;

      ${MARS_NOISE_GLSL}

      void main() {
        vec3 N = normalize(vSphereNorm);
        float lon = atan(N.x, N.z);
        float lat = asin(clamp(N.y, -0.999, 0.999));
        vec2 sampleCoord = vec2(lon, lat) * 460000.0 + uShipXZ * 0.45;
        float macro = fbm4(sampleCoord * 0.000016);
        float ridges = ridgedFbm(sampleCoord * 0.000062);

        float scarCurve = sin(lon * 2.5 + 0.4) * 0.05;
        float scarDist = abs(lat - 0.12 + scarCurve);
        float megaScar = exp(-pow(scarDist / 0.042, 2.0)) * smoothstep(0.28, 0.72, fbm4(sampleCoord * 0.00003));

        float caldera = smoothstep(0.055, 0.015, length(vec2(lon + 0.35, lat - 0.34))) * 0.55;

        vec3 rust = vec3(0.74, 0.34, 0.19);
        vec3 ochre = vec3(0.86, 0.52, 0.31);
        vec3 basalt = vec3(0.24, 0.11, 0.08);

        vec3 albedo = mix(rust, ochre, smoothstep(0.26, 0.76, macro));
        albedo = mix(albedo, basalt, smoothstep(0.54, 0.9, ridges) * 0.48);
        albedo = mix(albedo, basalt * 0.78, clamp(megaScar * 0.75 + caldera * 0.4, 0.0, 0.85));

        float ndotl = dot(N, uSunDir);
        float diffuse = max(0.0, ndotl) * 1.42 + smoothstep(-0.14, 0.25, ndotl) * 0.04;
        vec3 col = albedo * vec3(1.0, 0.91, 0.80) * diffuse;

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float limb = pow(1.0 - max(0.0, dot(N, viewDir)), 3.4);
        vec3 limbCol = mix(vec3(0.92, 0.68, 0.52), vec3(0.72, 0.86, 1.0), smoothstep(0.45, 0.95, limb));
        float limbAmt = clamp(limb * 0.82 * (1.0 - uLowAltMix), 0.0, 0.88) * smoothstep(-0.16, 0.2, ndotl);
        col = mix(col, limbCol, limbAmt);

        gl_FragColor = vec4(col, 1.0);
        #include <logdepthbuf_fragment>
      }
    `,
  }));
  const planetBaseMesh = new THREE.Mesh(planetBaseGeo, planetBaseMat);
  planetBaseMesh.frustumCulled = false;
  planetBaseMesh.renderOrder = -2;
  scene.add(planetBaseMesh);

  // Curved Martian 9-Ring GeoClipmap Terrain
  const terrainUniforms = {
    uShipXZ: { value: new THREE.Vector2(0, 0) },
    uShipAlt: { value: 120000 },
    uPlanetRadius: { value: R_MARS },
    uSunDir: { value: SUN_DIR.clone() },
    uLowAltMix: { value: 0.0 },
  };
  const terrainRings = [];
  const ringGroup = new THREE.Group();
  scene.add(ringGroup);

  const RING_GRID = 96;
  const RING_STEPS = [14, 34, 84, 210, 520, 1320, 3400, 8800, 22500];

  for (let k = 0; k < RING_STEPS.length; k++) {
    const step = RING_STEPS[k];
    const isOuterRing = k === RING_STEPS.length - 1;
    const outerExtent = (RING_GRID * 0.5) * step;
    const geo = trackGeo(buildClipmapRingGeometry(RING_GRID, step, k > 0));
    const mat = trackMat(new THREE.ShaderMaterial({
      uniforms: {
        ...terrainUniforms,
        uRingSnap: { value: new THREE.Vector2(0, 0) },
        uStep: { value: step },
        uRingIndex: { value: k },
        uIsOuterRing: { value: isOuterRing ? 1.0 : 0.0 },
        uOuterExtent: { value: outerExtent },
      },
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute float aSkirt;
        uniform vec2 uShipXZ;
        uniform vec2 uRingSnap;
        uniform float uShipAlt;
        uniform float uPlanetRadius;
        uniform float uStep;
        uniform float uRingIndex;

        varying vec2 vWorldXZ;
        varying float vHeight;
        varying vec3 vLocalPos;
        varying float vCamDist;
        varying float vTheta;
        varying vec2 vLocalRingXZ;

        ${MARS_NOISE_GLSL}

        void main() {
          vec2 worldXZ = uRingSnap + position.xz;
          float terrainH = marsHeight(worldXZ);
          float skirtDrop = aSkirt * uStep * 0.36 + uRingIndex * 0.35;
          float hFinal = terrainH - skirtDrop;

          vec2 relXZ = worldXZ - uShipXZ;
          float rDist = length(relXZ);
          float theta = rDist / uPlanetRadius;
          float rad = uPlanetRadius + hFinal;
          vec2 dir = rDist > 0.001 ? relXZ / rDist : vec2(0.0);

          vec3 curvedPos = vec3(
            dir.x * rad * sin(theta),
            rad * cos(theta) - (uPlanetRadius + uShipAlt),
            dir.y * rad * sin(theta)
          );

          vWorldXZ = worldXZ;
          vHeight = terrainH;
          vLocalPos = curvedPos;
          vTheta = theta;
          vLocalRingXZ = position.xz;

          vec4 mvPosition = modelViewMatrix * vec4(curvedPos, 1.0);
          vCamDist = -mvPosition.z;
          gl_Position = projectionMatrix * mvPosition;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 uSunDir;
        uniform float uShipAlt;
        uniform float uPlanetRadius;
        uniform float uLowAltMix;
        uniform vec2 uShipXZ;
        uniform float uIsOuterRing;
        uniform float uOuterExtent;

        varying vec2 vWorldXZ;
        varying float vHeight;
        varying vec3 vLocalPos;
        varying float vCamDist;
        varying float vTheta;
        varying vec2 vLocalRingXZ;

        ${MARS_NOISE_GLSL}

        void main() {
          float ringAlpha = 1.0;
          if (uIsOuterRing > 0.5) {
            float radialNorm = max(abs(vLocalRingXZ.x), abs(vLocalRingXZ.y)) / max(1.0, uOuterExtent);
            ringAlpha = 1.0 - smoothstep(0.82, 0.99, radialNorm);
            if (ringAlpha < 0.01) discard;
          }

          float eps = clamp(vCamDist * 0.0019, 2.0, 380.0);
          float hL = marsHeight(vWorldXZ - vec2(eps, 0.0));
          float hR = marsHeight(vWorldXZ + vec2(eps, 0.0));
          float hD = marsHeight(vWorldXZ - vec2(0.0, eps));
          float hU = marsHeight(vWorldXZ + vec2(0.0, eps));

          vec3 flatNormal = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));

          vec2 relXZ = vWorldXZ - uShipXZ;
          float rDist = length(relXZ);
          vec2 radialDir = rDist > 0.001 ? relXZ / rDist : vec2(0.0);
          vec3 sphereUp = normalize(vec3(
            radialDir.x * sin(vTheta),
            cos(vTheta),
            radialDir.y * sin(vTheta)
          ));

          vec3 east = normalize(cross(vec3(0.0, 0.0, 1.0), sphereUp) + vec3(0.0001, 0.0, 0.0));
          vec3 north = normalize(cross(sphereUp, east));
          vec3 normal = normalize(sphereUp * flatNormal.y + east * flatNormal.x + north * flatNormal.z);

          float micro1 = fbm4(vWorldXZ * 0.018);
          float micro2 = valueNoise2(vWorldXZ * 0.18);
          float microGradX = valueNoise2(vWorldXZ * 0.032 + vec2(0.25, 0.0)) - valueNoise2(vWorldXZ * 0.032 - vec2(0.25, 0.0));
          float microGradZ = valueNoise2(vWorldXZ * 0.032 + vec2(0.0, 0.25)) - valueNoise2(vWorldXZ * 0.032 - vec2(0.0, 0.25));
          float detailFade = 1.0 - smoothstep(3500.0, 42000.0, vCamDist);
          normal = normalize(normal + (east * microGradX + north * microGradZ) * (0.58 * detailFade));

          float slope = 1.0 - clamp(flatNormal.y, 0.0, 1.0);
          float strataWave = sin(vHeight * 0.062 + fbm4(vWorldXZ * 0.0022) * 5.2) * 0.5 + 0.5;
          float broadTint = fbm4(vWorldXZ * 0.000045 + vec2(9.2, 3.4));
          float ripples = sin((vWorldXZ.x * 0.45 + vWorldXZ.y * 0.85) * 0.16 + micro1 * 4.0) * 0.5 + 0.5;

          vec3 terracottaRust = vec3(0.78, 0.38, 0.21);
          vec3 warmOchre      = vec3(0.88, 0.56, 0.36);
          vec3 fracturedBasalt = vec3(0.22, 0.11, 0.08);
          vec3 cliffStrataTan = vec3(0.86, 0.57, 0.37);
          vec3 valleySand     = vec3(0.68, 0.37, 0.22);

          vec3 plateauCol = mix(terracottaRust, warmOchre, smoothstep(0.24, 0.78, broadTint));
          plateauCol = mix(plateauCol, fracturedBasalt, smoothstep(0.68, 0.94, fbm4(vWorldXZ * 0.00012)) * 0.45);

          vec3 valleyFloorCol = mix(valleySand, warmOchre * 0.9, ripples * 0.45);
          vec3 flatCol = mix(valleyFloorCol, plateauCol, smoothstep(-520.0, 420.0, vHeight));

          vec3 cliffCol = mix(fracturedBasalt, cliffStrataTan, pow(strataWave, 1.35) * 0.70);
          cliffCol = mix(cliffCol, fracturedBasalt * 0.82, smoothstep(0.55, 0.92, micro2) * 0.38);

          vec3 albedo = mix(flatCol, cliffCol, smoothstep(0.10, 0.38, slope));
          albedo = mix(albedo, warmOchre * 1.08, smoothstep(1400.0, 2900.0, vHeight) * 0.32);
          float canyonAO = smoothstep(-2500.0, 950.0, vHeight);
          albedo *= mix(0.62, 1.05, canyonAO);
          albedo *= 0.86 + 0.28 * micro1;

          float terrainShadow = 1.0;
          if (vCamDist < 82000.0) {
            vec2 sunStepXZ = normalize(uSunDir.xz);
            float sunSlope = uSunDir.y / max(0.08, length(uSunDir.xz));
            float stepBase = clamp(vCamDist * 0.014, 24.0, 320.0);
            int maxSteps = vCamDist < 42000.0 ? 4 : 2;
            for (int si = 1; si <= 4; si++) {
              if (si > maxSteps) break;
              float d = stepBase * float(si) * float(si);
              float hOcc = marsHeight(vWorldXZ + sunStepXZ * d);
              float excess = hOcc - (vHeight + d * sunSlope);
              terrainShadow = min(terrainShadow, 1.0 - smoothstep(-8.0, 72.0, excess) * 0.86);
            }
          }

          float ndotl = dot(normal, uSunDir);
          float sunPlanet = dot(sphereUp, uSunDir);
          float planetShadow = smoothstep(-0.12, 0.16, sunPlanet);
          float diffuse = max(0.0, ndotl) * planetShadow * terrainShadow;
          float ambient = mix(0.04, 0.18, uLowAltMix) * mix(0.30, 1.0, planetShadow);

          vec3 sunColor = vec3(1.0, 0.91, 0.80);
          vec3 skyFill = mix(vec3(0.42, 0.60, 0.85), vec3(0.76, 0.44, 0.28), uLowAltMix);
          vec3 color = albedo * (sunColor * diffuse * 1.62 + skyFill * ambient);

          vec3 viewDir = normalize(cameraPosition - vLocalPos);
          float fresnel = pow(1.0 - max(0.0, dot(normal, viewDir)), 3.6);
          color += vec3(0.84, 0.50, 0.32) * fresnel * 0.11 * planetShadow;

          float sunForward = clamp(max(0.0, dot(-viewDir, uSunDir)) * 0.62 + 0.28, 0.0, 1.0);
          float nearMask = smoothstep(3800.0, 6200.0, vCamDist);
          float midBand = smoothstep(4500.0, 42000.0, vCamDist);
          float farBand = smoothstep(36000.0, 145000.0, vCamDist);

          vec3 butterscotchMie = mix(vec3(0.74, 0.42, 0.24), vec3(0.86, 0.57, 0.36), sunForward);
          float midMieAmt = clamp(nearMask * (0.14 + 0.56 * midBand) * uLowAltMix, 0.0, 0.62);

          float limbScatter = pow(1.0 - max(0.0, dot(sphereUp, viewDir)), 3.2);
          vec3 orbitalHazeCol = mix(vec3(0.86, 0.56, 0.37), vec3(0.48, 0.72, 0.95), clamp(limbScatter * 1.2, 0.0, 1.0));
          float orbitalFog = clamp((limbScatter * 0.72 + farBand * 0.22) * (1.0 - uLowAltMix * 0.65), 0.0, 0.76) * planetShadow;

          color = mix(color, butterscotchMie, midMieAmt);
          color = mix(color, orbitalHazeCol, orbitalFog);

          gl_FragColor = vec4(color, ringAlpha);
          #include <logdepthbuf_fragment>
        }
      `,
      transparent: isOuterRing,
    }));

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    ringGroup.add(mesh);
    terrainRings.push({ mesh, step, mat, geo });
  }

  // Volumetric Atmosphere Shell (112x72 smooth horizon Rayleigh + Mie)
  const ATMOS_HEIGHT = 115000.0;
  const atmosGeo = trackGeo(new THREE.SphereGeometry(R_MARS + ATMOS_HEIGHT, 112, 72));
  const atmosMat = trackMat(new THREE.ShaderMaterial({
    uniforms: {
      uPlanetCenter: { value: new THREE.Vector3(0, -(R_MARS + 120000), 0) },
      uPlanetRadius: { value: R_MARS },
      uAtmosRadius: { value: R_MARS + ATMOS_HEIGHT },
      uSunDir: { value: SUN_DIR.clone() },
      uLowAltMix: { value: 0.0 },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uPlanetCenter;
      uniform float uPlanetRadius;
      uniform float uAtmosRadius;
      uniform vec3 uSunDir;
      uniform float uLowAltMix;
      varying vec3 vWorldPos;

      vec2 raySphere(vec3 ro, vec3 rd, vec3 center, float radius) {
        vec3 oc = ro - center;
        float b = dot(oc, rd);
        float c = dot(oc, oc) - radius * radius;
        float h = b * b - c;
        if (h < 0.0) return vec2(-1.0);
        h = sqrt(h);
        return vec2(-b - h, -b + h);
      }

      void main() {
        vec3 ro = cameraPosition;
        vec3 rd = normalize(vWorldPos - ro);

        vec2 hitAtmos = raySphere(ro, rd, uPlanetCenter, uAtmosRadius);
        if (hitAtmos.y < 0.0) discard;

        vec2 hitPlanet = raySphere(ro, rd, uPlanetCenter, uPlanetRadius - 6500.0);
        float tStart = max(0.0, hitAtmos.x);
        float tEnd = hitPlanet.x > 0.0 ? min(hitAtmos.y, hitPlanet.x) : hitAtmos.y;
        if (tEnd <= tStart) discard;

        float stepLen = (tEnd - tStart) / 8.0;
        float opticalRayleigh = 0.0;
        float opticalMie = 0.0;

        for (int i = 0; i < 8; i++) {
          float t = tStart + (float(i) + 0.5) * stepLen;
          vec3 pos = ro + rd * t;
          vec3 fromCenter = pos - uPlanetCenter;
          float alt = max(0.0, length(fromCenter) - uPlanetRadius);
          float dRay = exp(-alt / 22000.0);
          float dMie = exp(-alt / 9500.0);
          float sunAngle = smoothstep(-0.22, 0.25, dot(normalize(fromCenter), uSunDir));
          opticalRayleigh += dRay * stepLen * 0.0000105 * sunAngle;
          opticalMie += dMie * stepLen * 0.0000135 * sunAngle;
        }

        float mu = dot(rd, uSunDir);
        float phaseRay = 0.75 * (1.0 + mu * mu);
        float g = 0.72;
        float phaseMie = (1.0 - g * g) / pow(max(0.05, 1.0 + g * g - 2.0 * g * mu), 1.5) * 0.22;

        vec3 rayColor = vec3(0.56, 0.78, 1.0) * opticalRayleigh * (0.9 + 0.4 * phaseRay);
        vec3 mieColor = vec3(0.92, 0.62, 0.40) * opticalMie * (0.75 + phaseMie);

        float rayScale = mix(1.0, 0.16, uLowAltMix);
        vec3 scatter = (rayColor * 1.48 + mieColor * 1.15) * rayScale;
        scatter = 1.0 - exp(-scatter * 1.45);

        float upDot = dot(rd, normalize(ro - uPlanetCenter));
        float horBand = exp(-pow(max(0.0, upDot + 0.04) * 5.8, 1.35));
        vec3 lowSky = mix(vec3(0.07, 0.13, 0.25), vec3(0.76, 0.44, 0.25), horBand);
        float lowSkyAlpha = uLowAltMix * smoothstep(-0.22, 0.02, upDot) * 0.88;

        vec3 finalCol = mix(scatter, clamp(lowSky + scatter * 0.28, 0.0, 0.88), uLowAltMix);
        float orbAlpha = clamp(max(scatter.r, scatter.b) * 1.35, 0.0, 0.90);
        float alpha = mix(orbAlpha, max(lowSkyAlpha, orbAlpha * 0.65), uLowAltMix);
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(finalCol, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  }));
  const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
  atmosMesh.frustumCulled = false;
  atmosMesh.renderOrder = 4;
  scene.add(atmosMesh);

  // ============================================================================
  // TAILLESS SHUTTLE/LIFTING-BODY ARES-4 ORBITER
  // ============================================================================
  const shipRoot = new THREE.Group();
  scene.add(shipRoot);

  const hullTexSet = createHullTextureSet();
  trackTex(hullTexSet.map);
  trackTex(hullTexSet.bumpMap);
  trackTex(hullTexSet.roughnessMap);

  const shieldTexSet = createHeatShieldTextureSet();
  trackTex(shieldTexSet.map);
  trackTex(shieldTexSet.bumpMap);

  const solarTex = trackTex(createSolarPanelTexture());
  const wingDecalTex = trackTex(createWingInsigniaTexture());

  const whiteHullMat = trackMat(new THREE.MeshStandardMaterial({
    map: hullTexSet.map,
    bumpMap: hullTexSet.bumpMap,
    bumpScale: 0.038,
    roughnessMap: hullTexSet.roughnessMap,
    roughness: 0.46,
    metalness: 0.18,
    emissive: new THREE.Color(0xff5c1c),
    emissiveIntensity: 0,
  }));

  const cleanWhiteWingMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xe3e6ec,
    bumpMap: hullTexSet.bumpMap,
    bumpScale: 0.026,
    roughness: 0.48,
    metalness: 0.16,
  }));

  const darkCarbonMat = trackMat(new THREE.MeshStandardMaterial({
    map: shieldTexSet.map,
    bumpMap: shieldTexSet.bumpMap,
    bumpScale: 0.04,
    roughness: 0.72,
    metalness: 0.22,
    emissive: new THREE.Color(0x7a1204),
    emissiveIntensity: 0,
  }));

  const alloyMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x384150,
    roughness: 0.34,
    metalness: 0.82,
  }));

  const solarPanelMat = trackMat(new THREE.MeshStandardMaterial({
    map: solarTex,
    roughness: 0.22,
    metalness: 0.65,
  }));

  const wingDecalMat = trackMat(new THREE.MeshStandardMaterial({
    map: wingDecalTex,
    transparent: true,
    roughness: 0.42,
    metalness: 0.1,
  }));

  const canopyGlassMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0x07101e,
    emissive: 0x0e1d30,
    emissiveIntensity: 0.28,
    roughness: 0.06,
    metalness: 0.90,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  }));

  // 1. Thick Cylindrical-Crown Lifting-Body Fuselage & Seamless Blunt RCC Nose Cap
  const fuselageGeo = trackGeo(buildLoftedFuselageGeometry());
  const fuselage = new THREE.Mesh(fuselageGeo, whiteHullMat);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  shipRoot.add(fuselage);

  const noseGeo = trackGeo(buildNoseCapGeometry());
  const nose = new THREE.Mesh(noseGeo, darkCarbonMat);
  nose.castShadow = true;
  nose.receiveShadow = true;
  shipRoot.add(nose);

  const bellyGeo = trackGeo(new THREE.BoxGeometry(4.6, 0.38, 22.6));
  const belly = new THREE.Mesh(bellyGeo, darkCarbonMat);
  belly.position.set(0, -0.82, -1.0);
  belly.castShadow = true;
  belly.receiveShadow = true;
  shipRoot.add(belly);

  const cockpitFrameGeo = trackGeo(
    new THREE.CylinderGeometry(1.42, 1.68, 1.9, 24, 1, false, -Math.PI * 0.38, Math.PI * 0.76)
  );
  const cockpitFrame = new THREE.Mesh(cockpitFrameGeo, alloyMat);
  cockpitFrame.rotation.x = Math.PI * 0.34;
  cockpitFrame.scale.set(1.06, 0.72, 1.0);
  cockpitFrame.position.set(0, 0.92, -10.3);
  shipRoot.add(cockpitFrame);

  const paneGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.36, 0.78));
  const mullionGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.38, 0.84));
  [-0.78, -0.26, 0.26, 0.78].forEach((px, idx) => {
    const pane = new THREE.Mesh(paneGeo, canopyGlassMat);
    const yaw = -px * 0.52;
    pane.position.set(px * 0.98, 1.15 - Math.abs(px) * 0.14, -10.55 + Math.abs(px) * 0.35);
    pane.rotation.set(0.55, yaw, 0);
    shipRoot.add(pane);
    if (idx < 3) {
      const mullion = new THREE.Mesh(mullionGeo, alloyMat);
      mullion.position.set((px + 0.26) * 0.98, 1.16 - Math.abs(px + 0.26) * 0.14, -10.55 + Math.abs(px + 0.26) * 0.35);
      mullion.rotation.set(0.55, -(px + 0.26) * 0.52, 0);
      shipRoot.add(mullion);
    }
  });

  const aftPlateGeo = trackGeo(new THREE.CylinderGeometry(2.35, 2.55, 0.45, 24));
  const aftPlate = new THREE.Mesh(aftPlateGeo, alloyMat);
  aftPlate.rotation.x = Math.PI * 0.5;
  aftPlate.scale.set(1.18, 1.0, 0.82);
  aftPlate.position.set(0, 0.08, 10.65);
  shipRoot.add(aftPlate);

  // 2. Twin Prominent Cylindrical Dorsal OMS Pods
  const omsPodBodyGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.76, 5.6, 20));
  omsPodBodyGeo.rotateX(Math.PI * 0.5);
  const omsPodNoseGeo = trackGeo(new THREE.SphereGeometry(0.62, 16, 12));
  const omsPodCollarGeo = trackGeo(new THREE.CylinderGeometry(0.76, 0.76, 0.36, 18));
  const omsBellGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.38, 0.65, 14));

  [-1.36, 1.36].forEach((ox) => {
    const podGroup = new THREE.Group();
    const podBody = new THREE.Mesh(omsPodBodyGeo, cleanWhiteWingMat);
    podBody.castShadow = true;
    podBody.receiveShadow = true;
    podGroup.add(podBody);

    const podNose = new THREE.Mesh(omsPodNoseGeo, darkCarbonMat);
    podNose.scale.set(1.0, 1.0, 1.45);
    podNose.position.set(0, 0, -2.8);
    podGroup.add(podNose);

    const podCollar = new THREE.Mesh(omsPodCollarGeo, alloyMat);
    podCollar.rotation.x = Math.PI * 0.5;
    podCollar.position.set(0, 0, 2.85);
    podGroup.add(podCollar);

    const omsBell = new THREE.Mesh(omsBellGeo, alloyMat);
    omsBell.rotation.x = Math.PI * 0.5;
    omsBell.position.set(0, 0, 3.25);
    podGroup.add(omsBell);

    podGroup.position.set(ox, 1.62, 7.6);
    shipRoot.add(podGroup);
  });

  // 3. Low-Profile Tailless Swept Cranked-Delta Wings + Solar Panels + NASA Wing Decals
  const wingSolarGeo = trackGeo(new THREE.PlaneGeometry(4.4, 3.2));
  const wingDecalGeo = trackGeo(new THREE.PlaneGeometry(1.75, 1.75));
  const wingFilletGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.34, 3.35, 12));
  const wingElevonGeo = trackGeo(new THREE.BoxGeometry(6.8, 0.22, 1.25));

  function buildDeltaWing(sideSign) {
    const group = new THREE.Group();
    const rootX = sideSign * 1.45;
    const tipX = sideSign * WING_HALF_SPAN;
    const shape = new THREE.Shape();
    shape.moveTo(rootX, 3.8);
    shape.lineTo(sideSign * 4.4, -0.4);
    shape.lineTo(tipX, -7.4);
    shape.lineTo(tipX, -10.4);
    shape.lineTo(rootX, -10.45);
    shape.closePath();

    const extrude = trackGeo(new THREE.ExtrudeGeometry(shape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.13,
      bevelSize: 0.15,
      bevelSegments: 2,
    }));
    extrude.rotateX(-Math.PI * 0.5);
    const wingMesh = new THREE.Mesh(extrude, cleanWhiteWingMat);
    wingMesh.position.set(0, -0.52, 0);
    wingMesh.castShadow = true;
    wingMesh.receiveShadow = true;
    group.add(wingMesh);

    const pStart = new THREE.Vector3(sideSign * 4.35, -0.30, 0.4);
    const pEnd = new THREE.Vector3(tipX, -0.30, 7.4);
    const leVec = new THREE.Vector3().subVectors(pEnd, pStart);
    const leGeo = trackGeo(new THREE.BoxGeometry(0.48, 0.44, leVec.length() + 0.25));
    const leMesh = new THREE.Mesh(leGeo, darkCarbonMat);
    leMesh.position.copy(pStart).add(pEnd).multiplyScalar(0.5);
    leMesh.rotation.y = Math.atan2(leVec.x, leVec.z);
    leMesh.castShadow = true;
    group.add(leMesh);

    const sStart = new THREE.Vector3(sideSign * 1.7, -0.30, -3.75);
    const sEnd = new THREE.Vector3(sideSign * 4.38, -0.30, 0.4);
    const sVec = new THREE.Vector3().subVectors(sEnd, sStart);
    const strakeLeGeo = trackGeo(new THREE.BoxGeometry(0.44, 0.44, sVec.length() + 0.25));
    const strakeLe = new THREE.Mesh(strakeLeGeo, darkCarbonMat);
    strakeLe.position.copy(sStart).add(sEnd).multiplyScalar(0.5);
    strakeLe.rotation.y = Math.atan2(sVec.x, sVec.z);
    strakeLe.castShadow = true;
    group.add(strakeLe);

    const finPivot = new THREE.Group();
    finPivot.position.set(sideSign * (WING_HALF_SPAN - 0.14), -0.34, 0);
    finPivot.rotation.z = sideSign * -0.28;

    const finShape = new THREE.Shape();
    finShape.moveTo(7.4, -0.22);
    finShape.lineTo(10.45, -0.22);
    finShape.lineTo(11.55, 2.85);
    finShape.lineTo(9.85, 2.85);
    finShape.closePath();

    const finGeo = trackGeo(new THREE.ExtrudeGeometry(finShape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
    }));
    finGeo.rotateY(-Math.PI * 0.5);
    finGeo.translate(0.14, 0, 0);
    const fin = new THREE.Mesh(finGeo, cleanWhiteWingMat);
    fin.castShadow = true;
    fin.receiveShadow = true;
    finPivot.add(fin);

    const fStart = new THREE.Vector3(0, -0.14, 7.4);
    const fEnd = new THREE.Vector3(0, 2.85, 9.85);
    const fVec = new THREE.Vector3().subVectors(fEnd, fStart);
    const finLeGeo = trackGeo(new THREE.BoxGeometry(0.34, fVec.length() + 0.15, 0.34));
    const finLe = new THREE.Mesh(finLeGeo, darkCarbonMat);
    finLe.position.copy(fStart).add(fEnd).multiplyScalar(0.5);
    finLe.rotation.x = Math.atan2(fVec.z, fVec.y);
    finPivot.add(finLe);

    const fillet = new THREE.Mesh(wingFilletGeo, alloyMat);
    fillet.rotation.x = Math.PI * 0.5;
    fillet.position.set(0, -0.08, 8.92);
    finPivot.add(fillet);
    group.add(finPivot);

    const solarMesh = new THREE.Mesh(wingSolarGeo, solarPanelMat);
    solarMesh.rotation.x = -Math.PI * 0.5;
    solarMesh.position.set(sideSign * 5.4, 0.08, 6.9);
    solarMesh.receiveShadow = true;
    group.add(solarMesh);

    const wingDecal = new THREE.Mesh(wingDecalGeo, wingDecalMat);
    wingDecal.rotation.x = -Math.PI * 0.5;
    wingDecal.position.set(sideSign * 8.6, 0.09, 8.4);
    group.add(wingDecal);

    const elevonPivot = new THREE.Group();
    elevonPivot.position.set(sideSign * 6.2, -0.32, 10.45);
    const elevon = new THREE.Mesh(wingElevonGeo, darkCarbonMat);
    elevon.position.set(0, 0, 0.58);
    elevon.castShadow = true;
    elevonPivot.add(elevon);
    group.add(elevonPivot);

    return { group, elevonPivot };
  }

  const leftWing = buildDeltaWing(-1);
  const rightWing = buildDeltaWing(1);
  shipRoot.add(leftWing.group, rightWing.group);

  // 4. Triangular 3-Nozzle Main Engine Cluster & Volumetric Mach-Diamond Plumes
  const plumeUniforms = {
    uTime: { value: 0 },
    uThrottle: { value: 0.4 },
    uBoost: { value: 0.0 },
  };
  const plumeMat = trackMat(new THREE.ShaderMaterial({
    uniforms: plumeUniforms,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform float uThrottle;
      void main() {
        vUv = uv;
        vec3 p = position;
        float flutter = sin(uTime * 54.0 + p.z * 2.4) * 0.07 * (1.0 - uv.y) * uThrottle;
        p.x += flutter;
        p.y += cos(uTime * 48.0 + p.z * 2.1) * 0.07 * (1.0 - uv.y) * uThrottle;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vNormalDir = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform float uThrottle;
      uniform float uBoost;
      void main() {
        float axial = clamp(vUv.y, 0.0, 1.0);
        float core = pow(abs(dot(normalize(vNormalDir), normalize(vViewDir))), 0.65);

        float shockWave = pow(max(0.0, sin((1.0 - axial) * 26.0 - uTime * 22.0)), 4.0);
        float diamonds = 0.68 + 0.65 * shockWave;
        float boostMult = 1.0 + uBoost * 0.65;

        float alpha = pow(axial, 1.45) * core * diamonds * clamp(uThrottle * 1.3 * boostMult, 0.0, 1.5);
        vec3 violetTail = vec3(0.62, 0.40, 0.94);
        vec3 fieryOrange = vec3(1.0, 0.56, 0.14);
        vec3 whiteHot = vec3(1.0, 0.96, 0.82);

        vec3 col = mix(violetTail, fieryOrange, clamp(axial * 1.2 + shockWave * 0.35, 0.0, 1.0));
        col = mix(col, whiteHot, clamp(pow(axial, 2.0) * core + shockWave * axial * 0.72, 0.0, 1.0));
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * (1.85 + uBoost * 0.75), clamp(alpha, 0.0, 0.96));
        #include <logdepthbuf_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  }));

  const bellPoints = [
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.58, 0.55),
    new THREE.Vector2(0.76, 1.25),
    new THREE.Vector2(0.86, 1.95),
    new THREE.Vector2(0.82, 2.0),
  ];
  const bellGeo = trackGeo(new THREE.LatheGeometry(bellPoints, 24));
  bellGeo.rotateX(Math.PI * 0.5);

  const enginePlumes = [];
  const nozzleCoords = [
    [0, 0.48, 10.85],
    [-1.18, -0.58, 10.95],
    [1.18, -0.58, 10.95],
  ];

  nozzleCoords.forEach(([xOff, yOff, zOff]) => {
    const nozzle = new THREE.Mesh(bellGeo, alloyMat);
    nozzle.position.set(xOff, yOff, zOff);
    nozzle.castShadow = true;
    shipRoot.add(nozzle);

    const coreGlowGeo = trackGeo(new THREE.CircleGeometry(0.68, 20));
    const coreGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff0c4 }));
    const coreGlow = new THREE.Mesh(coreGlowGeo, coreGlowMat);
    coreGlow.position.set(xOff, yOff, zOff + 1.85);
    shipRoot.add(coreGlow);

    const plumeGeo = trackGeo(new THREE.ConeGeometry(0.90, 17.5, 24, 14, true));
    plumeGeo.rotateX(Math.PI * 0.5);
    plumeGeo.translate(0, 0, 8.75);
    const plume = new THREE.Mesh(plumeGeo, plumeMat);
    plume.position.set(xOff, yOff, zOff + 1.88);
    shipRoot.add(plume);
    enginePlumes.push({ plume, coreGlow });
  });

  // Attitude + Retro-Brake RCS Jets
  const rcsMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xdbeeff,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const rcsGeo = trackGeo(new THREE.ConeGeometry(0.18, 2.4, 8));
  const rcsJets = {
    pitchDown: new THREE.Mesh(rcsGeo, trackMat(rcsMat.clone())),
    pitchUp: new THREE.Mesh(rcsGeo, trackMat(rcsMat.clone())),
    rollLeft: new THREE.Mesh(rcsGeo, trackMat(rcsMat.clone())),
    rollRight: new THREE.Mesh(rcsGeo, trackMat(rcsMat.clone())),
    retroPort: new THREE.Mesh(rcsGeo, trackMat(rcsMat.clone())),
    retroStbd: new THREE.Mesh(rcsGeo, trackMat(rcsMat.clone())),
  };
  rcsJets.pitchDown.position.set(0, 0.95, -12.4);
  rcsJets.pitchUp.position.set(0, -0.95, -12.4);
  rcsJets.pitchUp.rotation.x = Math.PI;
  rcsJets.rollLeft.position.set(WING_HALF_SPAN - 0.5, 0.2, 8.2);
  rcsJets.rollRight.position.set(-(WING_HALF_SPAN - 0.5), 0.2, 8.2);
  rcsJets.retroPort.position.set(-1.35, 0.1, -11.8);
  rcsJets.retroPort.rotation.x = -Math.PI * 0.5;
  rcsJets.retroStbd.position.set(1.35, 0.1, -11.8);
  rcsJets.retroStbd.rotation.x = -Math.PI * 0.5;
  Object.values(rcsJets).forEach((m) => shipRoot.add(m));

  // 5. Layer 1: Tight Conformal Bow-Shock Plasma Sheath
  const plasmaUniforms = {
    uTime: { value: 0 },
    uHeat: { value: 0 },
  };
  const plasmaSheathMat = trackMat(new THREE.ShaderMaterial({
    uniforms: plasmaUniforms,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      varying vec3 vLocalP;
      varying vec3 vNormalW;
      varying vec3 vViewW;
      uniform float uTime;
      uniform float uHeat;
      void main() {
        vUv = uv;
        vLocalP = position;
        vec3 p = position;
        float ripple = sin(p.z * 0.9 - uTime * 24.0 + abs(p.x) * 0.7) * 0.12 * uHeat;
        p += normal * (ripple + 0.10 * uHeat);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewW = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 vUv;
      varying vec3 vLocalP;
      varying vec3 vNormalW;
      varying vec3 vViewW;
      uniform float uTime;
      uniform float uHeat;

      float pHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float pNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(pHash(i), pHash(i + vec2(1.0, 0.0)), u.x),
          mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        if (uHeat < 0.015) discard;

        float edgeFade =
          smoothstep(0.0, 0.22, vUv.x) *
          smoothstep(1.0, 0.78, vUv.x) *
          smoothstep(1.0, 0.12, vUv.y);

        float noseFocus = smoothstep(8.5, -16.2, vLocalP.z);
        float flowX = vLocalP.x * 0.45;
        float flowZ = vLocalP.z * 0.26 - uTime * 14.5;
        float n1 = pNoise(vec2(flowX, flowZ));
        float n2 = pNoise(vec2(flowX * 2.5 + 3.1, flowZ * 1.9 - uTime * 16.0));
        float turbulence = n1 * 0.60 + n2 * 0.40;

        float ndotv = abs(dot(normalize(vNormalW), normalize(vViewW)));
        float fresnel = pow(1.0 - ndotv, 1.75);
        float bowWave = smoothstep(0.32, 0.0, vUv.y) * 1.05;

        float intensity = (bowWave + 0.85 * fresnel) * edgeFade * (0.48 + 0.85 * turbulence) * (0.35 + 0.65 * noseFocus) * uHeat;

        vec3 colCrimson = vec3(0.84, 0.12, 0.02);
        vec3 colOrange  = vec3(1.0, 0.42, 0.06);
        vec3 colGold    = vec3(1.0, 0.78, 0.28);
        vec3 colWhite   = vec3(1.0, 0.97, 0.84);

        float t = clamp(intensity * 1.55 + bowWave * 0.42 * uHeat, 0.0, 1.0);
        vec3 col = mix(colCrimson, colOrange, smoothstep(0.0, 0.34, t));
        col = mix(col, colGold, smoothstep(0.32, 0.68, t));
        col = mix(col, colWhite, smoothstep(0.66, 1.0, t));

        float alpha = clamp(intensity * 1.12, 0.0, 0.88);
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col * (1.42 + uHeat * 0.85), alpha);
        #include <logdepthbuf_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  }));

  const shockGeo = trackGeo(buildBowShockGeometry());
  const shockMesh = new THREE.Mesh(shockGeo, plasmaSheathMat);
  shockMesh.renderOrder = 6;
  shipRoot.add(shockMesh);

  // Layer 2: Wind-Sheared Swept Plasma Ribbons streaming off nose, roots, & wingtips
  const plasmaRibbonsMat = trackMat(new THREE.ShaderMaterial({
    uniforms: plasmaUniforms,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      varying vec3 vLocalP;
      uniform float uTime;
      uniform float uHeat;
      void main() {
        vUv = uv;
        vLocalP = position;
        vec3 p = position;
        float flutter = sin(p.z * 0.45 - uTime * 22.0 + p.x) * 0.25 * uv.y * uHeat;
        p.y += flutter;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 vUv;
      varying vec3 vLocalP;
      uniform float uTime;
      uniform float uHeat;

      float rHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float rNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(rHash(i), rHash(i + vec2(1.0, 0.0)), u.x),
          mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        if (uHeat < 0.015) discard;
        float widthFade = sin(vUv.x * 3.14159);
        float lengthFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.18, vUv.y);

        float streaky1 = rNoise(vec2(vUv.x * 5.8 + vLocalP.x * 0.25, vLocalP.z * 0.14 - uTime * 18.0));
        float streaky2 = rNoise(vec2(vUv.x * 11.2, vLocalP.z * 0.24 - uTime * 24.0));
        float wisps = smoothstep(0.25, 0.88, streaky1 * 0.65 + streaky2 * 0.35);

        float intensity = widthFade * lengthFade * wisps * uHeat;
        vec3 colCrimson = vec3(0.82, 0.12, 0.03);
        vec3 colOrange = vec3(1.0, 0.44, 0.07);
        vec3 colGold = vec3(1.0, 0.82, 0.34);

        vec3 col = mix(colCrimson, colOrange, smoothstep(0.0, 0.48, intensity * 1.4));
        col = mix(col, colGold, smoothstep(0.45, 0.92, intensity * 1.4));

        float alpha = clamp(intensity * 0.85, 0.0, 0.72);
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col * 1.45, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  }));

  const ribbonGeo = trackGeo(buildPlasmaRibbonsGeometry());
  const ribbonMesh = new THREE.Mesh(ribbonGeo, plasmaRibbonsMat);
  ribbonMesh.renderOrder = 5;
  shipRoot.add(ribbonMesh);

  // Sparks (540) & Ground-Effect Dust Particles (320)
  const SPARK_COUNT = 540;
  const sparkPos = new Float32Array(SPARK_COUNT * 3);
  const sparkVel = new Float32Array(SPARK_COUNT * 3);
  const sparkLife = new Float32Array(SPARK_COUNT);
  const sparkMax = new Float32Array(SPARK_COUNT);
  for (let i = 0; i < SPARK_COUNT; i++) {
    sparkLife[i] = Math.random();
    sparkMax[i] = 0.4 + Math.random() * 0.9;
  }
  const sparkGeo = trackGeo(new THREE.BufferGeometry());
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('aLife', new THREE.BufferAttribute(sparkLife, 1));
  const sparkMat = trackMat(new THREE.ShaderMaterial({
    uniforms: {
      uHeat: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float aLife;
      varying float vLife;
      uniform float uPixelRatio;
      void main() {
        vLife = aLife;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((240.0 / max(8.0, -mv.z)) * (0.4 + aLife * 0.8) * uPixelRatio, 1.5, 16.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying float vLife;
      uniform float uHeat;
      void main() {
        if (uHeat < 0.02) discard;
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.0, d) * vLife * uHeat;
        vec3 col = mix(vec3(0.85, 0.16, 0.06), vec3(1.0, 0.86, 0.52), vLife);
        gl_FragColor = vec4(col * 1.6, a);
        #include <logdepthbuf_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  sparkPoints.renderOrder = 8;
  scene.add(sparkPoints);

  const DUST_COUNT = 320;
  const dustPos = new Float32Array(DUST_COUNT * 3);
  const dustVel = new Float32Array(DUST_COUNT * 3);
  const dustLife = new Float32Array(DUST_COUNT);
  const dustGeo = trackGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aLife', new THREE.BufferAttribute(dustLife, 1));
  const dustMat = trackMat(new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float aLife;
      varying float vLife;
      uniform float uPixelRatio;
      void main() {
        vLife = aLife;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((1900.0 / max(15.0, -mv.z)) * (1.25 - aLife * 0.6) * uPixelRatio, 3.0, 48.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying float vLife;
      void main() {
        if (vLife <= 0.01) discard;
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float alpha = smoothstep(0.5, 0.08, d) * sin(vLife * 3.14159) * 0.34;
        gl_FragColor = vec4(0.76, 0.42, 0.25, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  }));
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  dustPoints.renderOrder = 5;
  scene.add(dustPoints);

  disposables?.trackObject3D?.(scene);

  // Reusable local temporaries (zero per-frame allocations)
  const shipPos = new THREE.Vector3();
  const shipVel = new THREE.Vector3();
  const shipQuat = new THREE.Quaternion();
  const aftDir = new THREE.Vector3();
  const sideDir = new THREE.Vector3();
  const downDir = new THREE.Vector3();
  const spawnTmp = new THREE.Vector3();
  const desiredOffset = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  const camLocalPos = new THREE.Vector3(24, 17, 46);
  const camLookLocal = new THREE.Vector3(-4, -14, -58);
  const camUpTmp = new THREE.Vector3();
  const worldUpVec = new THREE.Vector3(0, 1, 0);
  const shakeVec = new THREE.Vector3();
  const carbonCoolColor = new THREE.Color(0x7a1204);
  const carbonHotColor = new THREE.Color(0xff5518);

  let camFov = 48;
  let sparkCursor = 0;
  let lastResetEpoch = null;
  let disposed = false;

  function resetParticles() {
    sparkLife.fill(0);
    sparkPos.fill(0);
    sparkVel.fill(0);
    dustLife.fill(0);
    dustPos.fill(0);
    dustVel.fill(0);
    sparkCursor = 0;
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.aLife.needsUpdate = true;
    dustGeo.attributes.position.needsUpdate = true;
    dustGeo.attributes.aLife.needsUpdate = true;
  }

  function emitImpactSparks(hitLocalPt, normalVec, impactSpeed) {
    if (disposed || !hitLocalPt || !normalVec) return;
    const burst = 48;
    const baseSpd = clamp(55 + Number(impactSpeed ?? 0) * 0.9, 55, 240);
    const hx = Number(hitLocalPt.x ?? 0);
    const hy = Number(hitLocalPt.y ?? 0);
    const hz = Number(hitLocalPt.z ?? 0);
    const nx = Number(normalVec.x ?? 0);
    const ny = Number(normalVec.y ?? 1);
    const nz = Number(normalVec.z ?? 0);

    for (let k = 0; k < burst; k++) {
      const idx = (sparkCursor + k) % SPARK_COUNT;
      sparkLife[idx] = 0.85 + Math.random() * 0.15;
      sparkMax[idx] = 0.45 + Math.random() * 0.55;
      sparkPos[idx * 3] = hx + (Math.random() - 0.5) * 2.2;
      sparkPos[idx * 3 + 1] = hy + (Math.random() - 0.5) * 1.4;
      sparkPos[idx * 3 + 2] = hz + (Math.random() - 0.5) * 2.2;
      sparkVel[idx * 3] = nx * baseSpd + (Math.random() - 0.5) * 90;
      sparkVel[idx * 3 + 1] = ny * baseSpd + Math.random() * 65;
      sparkVel[idx * 3 + 2] = nz * baseSpd + (Math.random() - 0.5) * 90;
    }
    sparkCursor = (sparkCursor + burst) % SPARK_COUNT;
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.aLife.needsUpdate = true;
  }

  function syncSize(width, height) {
    if (disposed) return;
    const w = Math.max(1, Number(width) || hostContainer?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280));
    const h = Math.max(1, Number(height) || hostContainer?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    const pr = Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2);
    starMat.uniforms.uPixelRatio.value = pr;
    sparkMat.uniforms.uPixelRatio.value = pr;
    dustMat.uniforms.uPixelRatio.value = pr;
  }

  function render(snapshot, dt = 0.016) {
    if (disposed || !snapshot) return;

    shipPos.set(Number(snapshot.pos?.x ?? 0), Number(snapshot.pos?.y ?? 0), Number(snapshot.pos?.z ?? 0));
    shipVel.set(Number(snapshot.vel?.x ?? 0), Number(snapshot.vel?.y ?? 0), Number(snapshot.vel?.z ?? 0));
    shipQuat.set(
      Number(snapshot.quat?.x ?? 0),
      Number(snapshot.quat?.y ?? 0),
      Number(snapshot.quat?.z ?? 0),
      Number(snapshot.quat?.w ?? 1)
    );

    const heat = clamp(Number(snapshot.heat ?? 0), 0, 1);
    const throttle = Number(snapshot.throttle ?? 0.42);
    const boostBurn = Boolean(snapshot.boostBurn);
    const airbrakeActive = Boolean(snapshot.airbrakeActive);
    const pitchCmd = Number(snapshot.pitchCmd ?? 0);
    const rollCmd = Number(snapshot.rollCmd ?? 0);
    const phase = Number(snapshot.phase ?? 1);
    const camMode = String(snapshot.camMode ?? 'CHASE');
    const agl = Number(snapshot.agl ?? 0);
    const dynQ = Number(snapshot.dynQ ?? 0);
    const impactShake = Number(snapshot.impactShake ?? 0);
    const shieldFlash = Number(snapshot.shieldFlash ?? 0);
    const handCamYaw = Number(snapshot.handCamYaw ?? 0);
    const handCamPitch = Number(snapshot.handCamPitch ?? 0);
    const simTime = Number(snapshot.t ?? 0);
    const manualMode = Boolean(snapshot.manualMode);
    const paused = Boolean(snapshot.paused);
    const resetEpoch = Number(snapshot.resetEpoch ?? 0);

    if (lastResetEpoch === null || resetEpoch !== lastResetEpoch) {
      lastResetEpoch = resetEpoch;
      resetParticles();
      if (phase === 1) {
        camLocalPos.set(24, 17, 46).applyQuaternion(shipQuat);
        camLookLocal.set(-4, -14, -58).applyQuaternion(shipQuat);
        camFov = 48;
      } else if (phase === 2) {
        camLocalPos.set(20, 12, 30).applyQuaternion(shipQuat);
        camLookLocal.set(-2, -3, -18).applyQuaternion(shipQuat);
        camFov = 54 + heat * 6;
      } else {
        camLocalPos.set(0, 8.2, 29).applyQuaternion(shipQuat);
        camLookLocal.set(0, 2.4, -55).applyQuaternion(shipQuat);
        camFov = 54;
      }
    }

    shipRoot.position.set(0, 0, 0);
    shipRoot.quaternion.copy(shipQuat);

    leftWing.elevonPivot.rotation.x = pitchCmd * 0.36 + rollCmd * 0.28;
    rightWing.elevonPivot.rotation.x = pitchCmd * 0.36 - rollCmd * 0.28;

    const rcsActivity = phase === 1 ? 0.35 : 0.0;
    rcsJets.pitchDown.material.opacity = clamp(pitchCmd < -0.1 ? 0.65 : rcsActivity, 0, 0.75);
    rcsJets.pitchUp.material.opacity = clamp(pitchCmd > 0.1 ? 0.65 : 0, 0, 0.75);
    rcsJets.rollLeft.material.opacity = clamp(rollCmd > 0.1 ? 0.65 : 0, 0, 0.75);
    rcsJets.rollRight.material.opacity = clamp(rollCmd < -0.1 ? 0.65 : 0, 0, 0.75);
    rcsJets.retroPort.material.opacity = airbrakeActive ? 0.85 : 0.0;
    rcsJets.retroStbd.material.opacity = airbrakeActive ? 0.85 : 0.0;

    // Dynamic hull thermal glow driven strictly by snapshot.heat
    darkCarbonMat.emissive.lerpColors(carbonCoolColor, carbonHotColor, heat);
    darkCarbonMat.emissiveIntensity = clamp(heat * 1.45, 0, 1.45);
    whiteHullMat.emissive.setHex(0xff5c1c);
    whiteHullMat.emissiveIntensity = clamp(Math.max(0, heat - 0.25) * 0.35, 0, 0.26);

    const boostVisual = manualMode && boostBurn ? 1.65 : 1.0;
    const effThrottle = clamp((phase === 2 ? Math.max(throttle, 0.42) : throttle) * boostVisual, 0.04, 1.65);
    plumeUniforms.uThrottle.value = effThrottle;
    plumeUniforms.uBoost.value = boostBurn ? 1.0 : 0.0;
    if (!paused) {
      plumeUniforms.uTime.value += dt;
    }
    enginePlumes.forEach(({ plume, coreGlow }) => {
      const sLen = 0.24 + effThrottle * 1.08;
      plume.scale.set(0.68 + effThrottle * 0.38, 0.68 + effThrottle * 0.38, sLen);
      coreGlow.scale.setScalar(0.58 + effThrottle * 0.45);
    });

    if (!paused) {
      plasmaUniforms.uTime.value += dt;
    }
    plasmaUniforms.uHeat.value = heat;
    plasmaLight.position.set(0, -4, -12).applyQuaternion(shipQuat);
    plasmaLight.intensity = heat * 20.0;

    sparkMat.uniforms.uHeat.value = Math.max(heat, shieldFlash);
    const speed = shipVel.length();

    if (!paused) {
      const sPosAttr = sparkGeo.attributes.position;
      const sLifeAttr = sparkGeo.attributes.aLife;
      aftDir.set(0, 0, 1).applyQuaternion(shipQuat);
      sideDir.set(1, 0, 0).applyQuaternion(shipQuat);
      downDir.set(0, -1, 0).applyQuaternion(shipQuat);

      for (let i = 0; i < SPARK_COUNT; i++) {
        sparkLife[i] -= dt / sparkMax[i];
        if (sparkLife[i] <= 0 && heat > 0.03) {
          sparkLife[i] = 1.0;
          const spreadX = (Math.random() - 0.5) * 20.0;
          const noseZ = -15.5 + Math.random() * 16.0;
          spawnTmp.set(spreadX, -0.9 + (Math.random() - 0.5) * 1.1, noseZ).applyQuaternion(shipQuat);
          sparkPos[i * 3] = spawnTmp.x;
          sparkPos[i * 3 + 1] = spawnTmp.y;
          sparkPos[i * 3 + 2] = spawnTmp.z;

          const spd = 85 + Math.random() * 165 * (0.4 + heat);
          sparkVel[i * 3] = aftDir.x * spd + sideDir.x * (Math.random() - 0.5) * 24 + downDir.x * (Math.random() - 0.5) * 12;
          sparkVel[i * 3 + 1] = aftDir.y * spd + sideDir.y * (Math.random() - 0.5) * 24 + downDir.y * (Math.random() - 0.5) * 12;
          sparkVel[i * 3 + 2] = aftDir.z * spd + sideDir.z * (Math.random() - 0.5) * 24 + downDir.z * (Math.random() - 0.5) * 12;
        } else {
          sparkPos[i * 3] += sparkVel[i * 3] * dt;
          sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
          sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
        }
      }
      sPosAttr.needsUpdate = true;
      sLifeAttr.needsUpdate = true;

      const dPosAttr = dustGeo.attributes.position;
      const dLifeAttr = dustGeo.attributes.aLife;
      const dustIntensity = agl < 420 ? clamp(1.0 - agl / 420, 0, 1) * clamp(speed / 160, 0.2, 1.2) : 0;

      for (let i = 0; i < DUST_COUNT; i++) {
        if (dustLife[i] > 0) {
          dustLife[i] -= dt * 0.55;
          dustPos[i * 3] += (dustVel[i * 3] - shipVel.x * 0.4) * dt;
          dustPos[i * 3 + 1] += (dustVel[i * 3 + 1] - shipVel.y * 0.4) * dt;
          dustPos[i * 3 + 2] += (dustVel[i * 3 + 2] - shipVel.z * 0.4) * dt;
        } else if (dustIntensity > 0.04 && Math.random() < dustIntensity * 0.32) {
          dustLife[i] = 1.0;
          dustPos[i * 3] = (Math.random() - 0.5) * 56;
          dustPos[i * 3 + 1] = -agl + 4 + Math.random() * 14;
          dustPos[i * 3 + 2] = 12 + Math.random() * 42;
          dustVel[i * 3] = (Math.random() - 0.5) * 35;
          dustVel[i * 3 + 1] = 12 + Math.random() * 26 * dustIntensity;
          dustVel[i * 3 + 2] = 35 + Math.random() * 45;
        }
      }
      dPosAttr.needsUpdate = true;
      dLifeAttr.needsUpdate = true;
    }

    const lowAltMix = smoothstep(52000, 11000, shipPos.y);
    terrainUniforms.uShipXZ.value.set(shipPos.x, shipPos.z);
    terrainUniforms.uShipAlt.value = shipPos.y;
    terrainUniforms.uLowAltMix.value = lowAltMix;

    for (let k = 0; k < terrainRings.length; k++) {
      const r = terrainRings[k];
      const snap = r.step * 2.0;
      r.mat.uniforms.uRingSnap.value.set(
        Math.floor(shipPos.x / snap) * snap,
        Math.floor(shipPos.z / snap) * snap
      );
    }

    const planetCenterY = -(R_MARS + shipPos.y);
    planetBaseMesh.position.set(0, planetCenterY, 0);
    planetBaseMat.uniforms.uPlanetCenter.value.set(0, planetCenterY, 0);
    planetBaseMat.uniforms.uShipXZ.value.set(shipPos.x, shipPos.z);
    planetBaseMat.uniforms.uLowAltMix.value = lowAltMix;

    atmosMesh.position.set(0, planetCenterY, 0);
    atmosMat.uniforms.uPlanetCenter.value.set(0, planetCenterY, 0);
    atmosMat.uniforms.uLowAltMix.value = lowAltMix;
    starMat.uniforms.uFade.value = mix(1.0, 0.18, lowAltMix);

    let targetFov = 48;
    if (phase === 1 && camMode === 'CHASE') {
      desiredOffset.set(24 + handCamYaw * 24, 17 + handCamPitch * 14, 46).applyQuaternion(shipQuat);
      desiredLook.set(-4, -14, -58).applyQuaternion(shipQuat);
      targetFov = 48;
    } else if (phase === 2 && camMode === 'CHASE') {
      desiredOffset.set(20 + handCamYaw * 22, 12 + handCamPitch * 12, 30).applyQuaternion(shipQuat);
      desiredLook.set(-2, -3, -18).applyQuaternion(shipQuat);
      targetFov = 54 + heat * 6;
    } else if (phase === 3 && camMode === 'CHASE') {
      const u = clamp((simTime - 32.0) / 12.0, 0, 1);
      const s = u * u * (3 - 2 * u);
      desiredOffset.set(
        mix(20 + handCamYaw * 18, 0, s),
        mix(12 + handCamPitch * 10, 8.8, s),
        mix(30, 31, s)
      ).applyQuaternion(shipQuat);
      desiredLook.set(0, mix(-3, 2.2, s), -42).applyQuaternion(shipQuat);
      targetFov = mix(58, 56, s);
    } else if (camMode === 'WING') {
      desiredOffset.set(16.5, 4.4, 16.5).applyQuaternion(shipQuat);
      desiredLook.set(0, 0.4, -18).applyQuaternion(shipQuat);
      targetFov = 56;
    } else if (camMode === 'ORBITAL') {
      desiredOffset.set(34, 22, 54);
      desiredLook.set(0, -4, -30).applyQuaternion(shipQuat);
      targetFov = 48;
    } else if (camMode === 'NOSE') {
      desiredOffset.set(0, 2.1, -9.2).applyQuaternion(shipQuat);
      desiredLook.set(0, 1.5, -140).applyQuaternion(shipQuat);
      targetFov = 64;
    } else {
      const speedNorm = clamp((speed - 180) / 700, 0, 1);
      const lagBack = 29 + speedNorm * 7.5 + (boostBurn ? 5.2 : 0);
      desiredOffset.set(-rollCmd * 3.2, 8.2 - pitchCmd * 2.0, lagBack).applyQuaternion(shipQuat);
      desiredLook.set(0, 2.4, -55).applyQuaternion(shipQuat);
      targetFov = 54 + speedNorm * 12 + (boostBurn ? 6.5 : 0);
    }

    const camSpring = phase === 4 ? 6.8 : 2.8;
    const camDt = clamp(dt, 0, 0.05);
    camLocalPos.lerp(desiredOffset, 1.0 - Math.exp(-camDt * camSpring));
    camLookLocal.lerp(desiredLook, 1.0 - Math.exp(-camDt * (camSpring + 2.0)));
    camFov = mix(camFov, targetFov, 1.0 - Math.exp(-camDt * 4.5));

    const shakeMag = paused
      ? 0
      : heat * 0.40 +
        clamp(dynQ / 24000, 0, 0.35) +
        (manualMode && boostBurn ? 0.22 : 0) +
        impactShake;
    const tNow = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.032;
    const sx = (Math.sin(tNow * 1.7) + Math.cos(tNow * 3.1)) * 0.5 * shakeMag;
    const sy = (Math.cos(tNow * 2.1) + Math.sin(tNow * 3.9)) * 0.5 * shakeMag;
    shakeVec.set(sx, sy, 0);

    camera.position.copy(camLocalPos).add(shakeVec);
    if (phase === 4 && camMode === 'CHASE') {
      camUpTmp.set(0, 1, 0).applyQuaternion(shipQuat);
      camera.up.lerp(camUpTmp, 1.0 - Math.exp(-camDt * 5.0));
    } else {
      camera.up.lerp(worldUpVec, 1.0 - Math.exp(-camDt * 3.5));
    }
    camera.lookAt(camLookLocal);
    if (Math.abs(camera.fov - camFov) > 0.05) {
      camera.fov = camFov;
      camera.updateProjectionMatrix();
    }

    renderer.render(scene, camera);

    if (!trackedShadowMap && sunLight.shadow?.map) {
      trackedShadowMap = sunLight.shadow.map;
      disposables?.trackDisposable?.(trackedShadowMap);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    if (sunLight.shadow?.map) {
      disposables?.trackDisposable?.(sunLight.shadow.map);
      sunLight.shadow.map.dispose?.();
      sunLight.shadow.map = null;
    }

    scene.traverse((obj) => {
      if (obj.geometry) trackedGeometries.add(obj.geometry);
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m && trackedMaterials.add(m));
        } else {
          trackedMaterials.add(obj.material);
        }
      }
    });

    trackedGeometries.forEach((geo) => geo?.dispose?.());
    trackedMaterials.forEach((mat) => mat?.dispose?.());
    trackedTextures.forEach((tex) => tex?.dispose?.());
    trackedGeometries.clear();
    trackedMaterials.clear();
    trackedTextures.clear();

    renderer.renderLists?.dispose?.();
    renderer.dispose();
  }

  return {
    render,
    emitImpactSparks,
    syncSize,
    resetParticles,
    dispose,
  };
}
