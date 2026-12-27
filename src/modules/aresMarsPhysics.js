/**
 * Pure deterministic 60Hz flight physics, terrain elevation, entry profile,
 * 5-point collision, and telemetry snapshot builder for ARES-4 Mars Exploration.
 * Zero DOM or WebGL dependencies — runs identically in browser and Node.js.
 */

import { Vector3, Quaternion, Euler, MathUtils } from 'three';
import { ARES_CONSTANTS, freezeTelemetrySnapshot } from './aresMarsContract.js';

const COLLISION_POINTS = ARES_CONSTANTS.COLLISION_POINT_TUPLES.map(
  ([x, y, z]) => new Vector3(x, y, z)
);

const eulerTmp = new Euler(0, 0, 0, 'YXZ');
const qTarget = new Quaternion();
const dqTmp = new Quaternion();
const eulerStepTmp = new Euler(0, 0, 0, 'YXZ');
const forwardVec = new Vector3();
const upVec = new Vector3();
const rightVec = new Vector3();
const relVel = new Vector3();
const contactLocalTmp = new Vector3();
const targetPosTmp = new Vector3();
const targetVelTmp = new Vector3();
const accelTmp = new Vector3();
const alignedVelTmp = new Vector3();

function fract(x) {
  return x - Math.floor(x);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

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

function valueNoise2(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return mix(mix(a, b, ux), mix(c, d, ux), uy);
}

function fbm4(x, y) {
  let v = 0;
  let amp = 0.5;
  let px = x;
  let py = y;
  for (let i = 0; i < 4; i++) {
    v += amp * valueNoise2(px, py);
    const nx = px * 1.92 - py * 0.54 + 17.3;
    const ny = px * 0.54 + py * 1.92 + 31.7;
    px = nx;
    py = ny;
    amp *= 0.5;
  }
  return v;
}

function ridgedFbm(x, y) {
  let sum = 0;
  let amp = 0.55;
  let weight = 1.0;
  let px = x;
  let py = y;
  for (let i = 0; i < 4; i++) {
    let n = 1.0 - Math.abs(valueNoise2(px, py) * 2.0 - 1.0);
    n = n * n * weight;
    weight = clamp(n * 1.85, 0.2, 1.0);
    sum += n * amp;
    const nx = px * 2.04 + py * 0.36 + 11.4;
    const ny = -px * 0.36 + py * 2.04 + 23.1;
    px = nx;
    py = ny;
    amp *= 0.48;
  }
  return sum;
}

function craterLayerJS(x, z, cellSize, depthScale) {
  const gx = x / cellSize;
  const gz = z / cellSize;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  let h = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cz = iz + dz;
      const seed = hash2(cx * 1.31 + 7.1, cz * 1.73 + 3.9);
      if (seed < 0.44) continue;
      const ox = cx + 0.2 + 0.6 * hash2(cx + 19.2, cz + 5.7);
      const oz = cz + 0.2 + 0.6 * hash2(cx + 2.3, cz + 41.1);
      const r = 0.14 + 0.29 * hash2(cx + 13.7, cz + 29.4);
      const d = Math.hypot(gx - ox, gz - oz) / r;
      if (d < 1.6) {
        const bowl = d < 1.0 ? Math.pow(d, 2.2) - 1.0 : 0.0;
        const rim = Math.exp(-Math.pow((d - 1.01) / 0.14, 2.0)) * 0.30;
        const peak = d < 0.24 ? (1.0 - d / 0.24) * 0.18 * smoothstep(0.22, 0.36, r) : 0.0;
        h += (bowl + rim + peak) * depthScale * r;
      }
    }
  }
  return h;
}

export function marsHeightJS(x, z) {
  const wx = fbm4(x * 0.000045 + 3.1, z * 0.000045 + 7.4) - 0.5;
  const wz = fbm4(x * 0.000045 + 11.7, z * 0.000045 + 2.3) - 0.5;
  const px = x + wx * 4200.0;
  const pz = z + wz * 4200.0;

  const macro = fbm4(px * 0.000018, pz * 0.000018) * 1900.0;
  const ridges = ridgedFbm(px * 0.000085, pz * 0.000085) * 1850.0;
  const mesasRaw = fbm4(px * 0.00024 + 4.1, pz * 0.00024 - 2.3);
  const mesas =
    Math.floor(mesasRaw * 5.0) * 105.0 +
    smoothstep(0.42, 0.70, fract(mesasRaw * 5.0)) * 105.0;

  const chasmCenter = Math.sin(z * 0.000038) * 11500.0 + Math.sin(z * 0.00011) * 3200.0;
  const distChasm = Math.abs(x - chasmCenter);
  const chasmWidth = 6400.0 + fbm4(z * 0.00009, x * 0.00009) * 3800.0;
  const wallLin = smoothstep(chasmWidth * 0.32, chasmWidth, distChasm);
  const chasmWall =
    (Math.floor(wallLin * 4.0) + smoothstep(0.35, 0.72, fract(wallLin * 4.0))) / 4.0;
  const chasmCarve = -(1.0 - chasmWall) * 2850.0;

  const branchCenter = chasmCenter + Math.sin(z * 0.00008 + 1.4) * 14000.0 + 13500.0;
  const branchLin = smoothstep(1250.0, 4400.0, Math.abs(x - branchCenter));
  const branchWall =
    (Math.floor(branchLin * 3.0) + smoothstep(0.36, 0.74, fract(branchLin * 3.0))) / 3.0;
  const branchCarve = -(1.0 - branchWall) * 1350.0;

  const faultCenter = chasmCenter - 14200.0 + Math.cos(z * 0.000075) * 4800.0;
  const faultWall = smoothstep(900.0, 3100.0, Math.abs(x - faultCenter));
  const faultCarve = -(1.0 - faultWall) * 920.0;

  const craters =
    craterLayerJS(x, z, 28000.0, 1650.0) +
    craterLayerJS(x, z, 6500.0, 580.0) +
    craterLayerJS(x, z, 1400.0, 145.0);

  const detail = (fbm4(px * 0.0018, pz * 0.0018) - 0.5) * 155.0;
  return macro + ridges + mesas + chasmCarve + branchCarve + faultCarve + craters + detail;
}

export function getTerrainNormalJS(x, z) {
  const eps = 4.0;
  const hL = marsHeightJS(x - eps, z);
  const hR = marsHeightJS(x + eps, z);
  const hD = marsHeightJS(x, z - eps);
  const hU = marsHeightJS(x, z + eps);
  return new Vector3(hL - hR, 2.0 * eps, hD - hU).normalize();
}

export function getMarsDensity(altMeters) {
  return ARES_CONSTANTS.RHO_SURFACE * Math.exp(-Math.max(0, altMeters) / ARES_CONSTANTS.SCALE_HEIGHT);
}

export function getMarsSoundSpeed(altMeters) {
  return 244.0 - 0.00055 * Math.min(Math.max(0, altMeters), 70000.0);
}

export function sampleEntryProfile(timeSec) {
  const s = clamp(timeSec / ARES_CONSTANTS.ENTRY_DURATION, 0, 1);
  let alt;
  let speed;
  let pitchRad;
  let throttle;
  let phase;

  if (timeSec < 14.0) {
    const u = timeSec / 14.0;
    const ease = u * u * (3 - 2 * u);
    alt = mix(120000, 80000, ease);
    speed = mix(3560, 3380, u);
    pitchRad = mix(-0.08, -0.30, smoothstep(0.15, 0.85, u));
    throttle = u > 0.12 && u < 0.72 ? 0.82 : 0.18;
    phase = 1;
  } else if (timeSec < 32.0) {
    const u = (timeSec - 14.0) / 18.0;
    const ease = Math.pow(u, 0.92);
    alt = mix(80000, 35000, ease);
    speed = mix(3380, 1480, smoothstep(0.0, 1.0, u));
    pitchRad = mix(-0.30, 0.42, smoothstep(0.0, 0.35, u)) - smoothstep(0.75, 1.0, u) * 0.22;
    throttle = 0.22;
    phase = 2;
  } else {
    const u = clamp((timeSec - 32.0) / 12.0, 0, 1);
    const ease = 1.0 - Math.pow(1.0 - u, 1.65);
    alt = mix(35000, 5600, ease);
    speed = mix(1480, 420, smoothstep(0.0, 1.0, u));
    pitchRad = mix(0.20, -0.05, smoothstep(0.0, 1.0, u));
    throttle = mix(0.24, 0.56, smoothstep(0.35, 1.0, u));
    phase = 3;
  }

  const zPos = -timeSec * 2150;
  const canyonX = Math.sin(zPos * 0.000038) * 11500.0 + Math.sin(zPos * 0.00011) * 3200.0;
  const nextZ = zPos - 1000;
  const nextX = Math.sin(nextZ * 0.000038) * 11500.0 + Math.sin(nextZ * 0.00011) * 3200.0;
  const headingYaw = Math.atan2(-(nextX - canyonX), 1000);
  const bankRoll = clamp(headingYaw * 0.65, -0.28, 0.28);

  return { alt, speed, pitchRad, throttle, phase, zPos, canyonX, headingYaw, bankRoll, s };
}

export function clearAllKeys(sim) {
  if (!sim || !sim.keys) return;
  for (const key of Object.keys(sim.keys)) {
    delete sim.keys[key];
  }
}

export function resetTransientFlightState(sim, { clearKeys = false } = {}) {
  sim.angVel.set(0, 0, 0);
  sim.pitchCmd = 0;
  sim.rollCmd = 0;
  sim.yawCmd = 0;
  sim.boostBurn = false;
  sim.airbrakeActive = false;
  sim.physAccum = 0;
  sim.recoveryTimer = 0;
  sim.breachResetTimer = 0;
  sim.impactCooldown = 0;
  sim.impactShake = 0;
  sim.shieldFlash = 0;
  sim.proxBeepTimer = 0;
  sim.handCamYaw = 0;
  sim.handCamPitch = 0;
  sim.soloIdleTimer = 0;
  if (clearKeys) {
    clearAllKeys(sim);
  }
  sim.resetEpoch += 1;
}

export function recomputeDerivedTelemetry(sim, { instant = false, dt = ARES_CONSTANTS.FIXED_DT } = {}) {
  const groundY = marsHeightJS(sim.pos.x, sim.pos.z);
  sim.agl = sim.manualMode
    ? Math.min(Math.max(0, sim.pos.y - groundY), sim.minContactAgl)
    : Math.max(0, sim.pos.y - groundY);

  const speed = sim.vel.length();
  const rho = getMarsDensity(sim.pos.y);
  const soundSpeed = getMarsSoundSpeed(sim.pos.y);
  sim.mach = speed / soundSpeed;
  sim.dynQ = 0.5 * rho * speed * speed;

  let targetHeat = 0;
  if (!sim.manualMode) {
    const entryEnvelope =
      smoothstep(84000, 62000, sim.pos.y) * smoothstep(22000, 42000, sim.pos.y);
    const speedTerm = Math.pow(clamp((speed - 900) / 2400, 0, 1.3), 1.6);
    targetHeat = clamp(entryEnvelope * (0.28 + 0.95 * speedTerm), 0, 1.0);
  } else {
    targetHeat = clamp((sim.mach - 3.6) * 0.22 * (rho / ARES_CONSTANTS.RHO_SURFACE), 0, 0.55);
  }

  sim.heat = instant ? targetHeat : mix(sim.heat, targetHeat, 1.0 - Math.exp(-dt * 2.6));
  const targetTemp = 250 + sim.heat * 1940 + Math.min(180, sim.mach * 14);
  sim.hullTemp = instant ? targetTemp : mix(sim.hullTemp, targetTemp, 1.0 - Math.exp(-dt * 2.2));

  const targetG =
    sim.phase === 1
      ? 0.12 + sim.throttle * 0.45
      : sim.phase === 2
        ? 0.8 + sim.heat * 4.1
        : sim.phase === 3
          ? 0.9 + sim.heat * 1.4
          : 0.38 + Math.abs(sim.pitchCmd) * 1.9 + sim.throttle * 0.9 + (sim.boostBurn ? 0.95 : 0);

  sim.gLoad = instant ? targetG : mix(sim.gLoad, targetG, 1.0 - Math.exp(-dt * 4.0));
}

export function createAresPhysicsState({ autoLoop = true } = {}) {
  const sim = {
    t: 0,
    paused: false,
    autoLoop: Boolean(autoLoop),
    soloIdleTimer: 0,
    phase: 1,
    manualMode: false,
    autoBlend: 1.0,
    camModeIndex: 0,
    isScrubbing: false,
    boostBurn: false,
    airbrakeActive: false,
    physAccum: 0,
    minContactAgl: 119000,
    recoveryTimer: 0,
    breachResetTimer: 0,
    impactCooldown: 0,
    impactShake: 0,
    shieldFlash: 0,
    proxBeepTimer: 0,

    pos: new Vector3(0, 120000, 0),
    vel: new Vector3(0, -180, -3520),
    quat: new Quaternion(),
    angVel: new Vector3(0, 0, 0),

    throttle: 0.42,
    heat: 0,
    hullTemp: 255,
    gLoad: 0.1,
    dynQ: 0,
    mach: 15.8,
    agl: 119000,

    handCamYaw: 0,
    handCamPitch: 0,

    keys: Object.create(null),
    pitchCmd: 0,
    rollCmd: 0,
    yawCmd: 0,
    alertTimer: 0,
    alertMessage: '',
    resetEpoch: 0,
  };

  jumpToPhase(sim, 1);
  sim.resetEpoch = 0;
  return sim;
}

export function jumpToPhase(sim, phaseNum, { onPhaseChange, onAlert } = {}) {
  const targetTimes = { 1: 0.0, 2: 15.2, 3: 33.0, 4: ARES_CONSTANTS.ENTRY_DURATION + 0.1 };
  const nextT = targetTimes[phaseNum] ?? 0;
  sim.t = nextT;
  resetTransientFlightState(sim, { clearKeys: phaseNum === 1 });

  let alertMsg = '';
  if (phaseNum < 4) {
    sim.manualMode = false;
    sim.autoBlend = 1.0;
    const prof = sampleEntryProfile(nextT);
    sim.pos.set(prof.canyonX, prof.alt, prof.zPos);
    eulerTmp.set(prof.pitchRad, prof.headingYaw, prof.bankRoll, 'YXZ');
    sim.quat.setFromEuler(eulerTmp);
    forwardVec.set(0, 0, -1).applyQuaternion(sim.quat);
    sim.vel.copy(forwardVec).multiplyScalar(prof.speed);
    sim.throttle = prof.throttle;
    sim.phase = phaseNum;

    if (phaseNum === 1) {
      sim.camModeIndex = 0;
      alertMsg = 'PHASE 1 // HIGH-ORBIT APPROACH & DE-ORBIT BURN';
    } else if (phaseNum === 2) {
      alertMsg = 'PHASE 2 // HYPERSONIC ENTRY PLASMA & PEAK HEATING';
    } else {
      alertMsg = 'PHASE 3 // PLASMA DISSIPATION & FLIGHT HANDOFF';
    }
  } else {
    const zPos = -ARES_CONSTANTS.ENTRY_DURATION * 2150;
    const canyonX = Math.sin(zPos * 0.000038) * 11500.0 + Math.sin(zPos * 0.00011) * 3200.0;
    const groundY = marsHeightJS(canyonX, zPos);
    sim.pos.set(canyonX, groundY + 620, zPos);
    eulerTmp.set(-0.02, 0, 0, 'YXZ');
    sim.quat.setFromEuler(eulerTmp);
    sim.vel.set(0, -4, -340);
    sim.throttle = 0.58;
    sim.manualMode = true;
    sim.autoBlend = 0.0;
    sim.phase = 4;
    sim.minContactAgl = 620;
    sim.camModeIndex = 0;
    alertMsg = 'PHASE 4 // SOLO CHASE-CAM FLIGHT — MANUAL CONTROLS ENGAGED';
  }

  recomputeDerivedTelemetry(sim, { instant: true });
  sim.alertMessage = alertMsg;
  sim.alertTimer = ARES_CONSTANTS.ALERT_DURATION_SEC;
  onAlert?.(alertMsg);
  onPhaseChange?.(sim.phase);
}

export function scrubToProgress(sim, pct, { onPhaseChange, onAlert } = {}) {
  const clamped = clamp(pct, 0, 100);
  if (clamped >= 99.5) {
    jumpToPhase(sim, 4, { onPhaseChange, onAlert });
    return;
  }

  resetTransientFlightState(sim);
  const nextT = (clamped / 100) * ARES_CONSTANTS.ENTRY_DURATION;
  sim.t = nextT;
  sim.manualMode = false;
  sim.autoBlend = nextT > 39.0 ? 1.0 - (nextT - 39.0) / 5.0 : 1.0;

  const prof = sampleEntryProfile(nextT);
  sim.pos.set(prof.canyonX, prof.alt, prof.zPos);
  eulerTmp.set(prof.pitchRad, prof.headingYaw, prof.bankRoll, 'YXZ');
  sim.quat.setFromEuler(eulerTmp);
  forwardVec.set(0, 0, -1).applyQuaternion(sim.quat);
  sim.vel.copy(forwardVec).multiplyScalar(prof.speed);
  sim.throttle = prof.throttle;

  const prevPhase = sim.phase;
  sim.phase = prof.phase;
  recomputeDerivedTelemetry(sim, { instant: true });

  if (sim.phase !== prevPhase) {
    onPhaseChange?.(sim.phase);
  }
}

function setAlert(sim, msg, onAlert) {
  sim.alertMessage = msg;
  sim.alertTimer = ARES_CONSTANTS.ALERT_DURATION_SEC;
  onAlert?.(msg);
}

export function stepPhysics(
  sim,
  rawDt,
  { getHandInput, onPhaseChange, onAlert, onImpact, onProximityBeep } = {}
) {
  const dt = Math.max(0, rawDt);
  if (sim.alertTimer > 0) {
    sim.alertTimer = Math.max(0, sim.alertTimer - dt);
  }

  const prevPhase = sim.phase;
  const hand = typeof getHandInput === 'function' ? getHandInput() : null;
  const handLive = Boolean(hand?.active && Date.now() - (hand.updatedAt || 0) < 600);

  if (!sim.manualMode && sim.t < ARES_CONSTANTS.ENTRY_DURATION) {
    sim.t += dt;
    sim.boostBurn = false;
    sim.airbrakeActive = false;
    const prof = sampleEntryProfile(sim.t);
    sim.phase = prof.phase;
    sim.autoBlend = sim.t > 39.0 ? clamp(1.0 - (sim.t - 39.0) / 5.0, 0, 1) : 1.0;

    targetPosTmp.set(prof.canyonX, prof.alt, prof.zPos);
    sim.pos.lerp(targetPosTmp, 1.0 - Math.exp(-dt * 4.5));

    eulerTmp.set(prof.pitchRad, prof.headingYaw, prof.bankRoll, 'YXZ');
    qTarget.setFromEuler(eulerTmp);
    sim.quat.slerp(qTarget, 1.0 - Math.exp(-dt * 3.8));

    forwardVec.set(0, 0, -1).applyQuaternion(sim.quat);
    targetVelTmp.copy(forwardVec).multiplyScalar(prof.speed);
    targetVelTmp.y =
      (prof.alt - sim.pos.y) * 1.4 - (sim.phase === 1 ? 180 : sim.phase === 2 ? 2200 : 1200);
    sim.vel.lerp(targetVelTmp, 1.0 - Math.exp(-dt * 4.0));
    sim.throttle = mix(sim.throttle, prof.throttle, 1.0 - Math.exp(-dt * 3.0));

    const targetOrbYaw = handLive ? clamp((hand.yaw ?? -(hand.normX || 0)) * 0.65, -0.75, 0.75) : 0;
    const targetOrbPitch = handLive ? clamp((hand.pitch ?? -(hand.normY || 0)) * 0.45, -0.5, 0.5) : 0;
    sim.handCamYaw = mix(sim.handCamYaw, targetOrbYaw, 1.0 - Math.exp(-dt * 5.0));
    sim.handCamPitch = mix(sim.handCamPitch, targetOrbPitch, 1.0 - Math.exp(-dt * 5.0));

    if (sim.t >= ARES_CONSTANTS.ENTRY_DURATION) {
      sim.manualMode = true;
      sim.autoBlend = 0.0;
      sim.phase = 4;
      sim.soloIdleTimer = 0;
      sim.minContactAgl = Math.max(0, sim.pos.y - marsHeightJS(sim.pos.x, sim.pos.z));
      forwardVec.set(0, 0, -1).applyQuaternion(sim.quat);
      sim.vel.copy(forwardVec).multiplyScalar(390);
      sim.throttle = 0.56;
      setAlert(sim, 'PHASE 4 // SOLO CHASE-CAM — FULL 6-DOF FLIGHT CONTROL ACTIVE', onAlert);
    }
  } else {
    sim.phase = 4;
    sim.manualMode = true;
    sim.autoBlend = 0.0;
    sim.handCamYaw = mix(sim.handCamYaw, 0, 1.0 - Math.exp(-dt * 6.0));
    sim.handCamPitch = mix(sim.handCamPitch, 0, 1.0 - Math.exp(-dt * 6.0));
    sim.impactShake = Math.max(0, sim.impactShake - dt * 2.4);
    sim.shieldFlash = Math.max(0, sim.shieldFlash - dt * 1.8);
    sim.impactCooldown = Math.max(0, sim.impactCooldown - dt);

    const anyFlightKey = ARES_CONSTANTS.FLIGHT_KEY_CODES.some((k) => Boolean(sim.keys[k])) || handLive;
    if (anyFlightKey || sim.recoveryTimer > 0 || sim.breachResetTimer > 0) {
      sim.soloIdleTimer = 0;
    } else if (sim.autoLoop) {
      sim.soloIdleTimer += dt;
      if (sim.soloIdleTimer >= ARES_CONSTANTS.AUTO_LOOP_IDLE_SEC) {
        jumpToPhase(sim, 1, { onPhaseChange });
        setAlert(sim, 'ORBITAL LOOP // RE-ENTERING PHASE 1 AT 120 KM', onAlert);
        return;
      }
    }

    const FIXED_DT = ARES_CONSTANTS.FIXED_DT;
    sim.physAccum = Math.min(sim.physAccum + dt, FIXED_DT * 5);

    while (sim.physAccum + 1e-12 >= FIXED_DT) {
      const pdt = FIXED_DT;
      sim.physAccum = Math.max(0, sim.physAccum - FIXED_DT);

      if (sim.breachResetTimer > 0) {
        sim.breachResetTimer = Math.max(0, sim.breachResetTimer - pdt);
        sim.vel.multiplyScalar(0.95);
        if (sim.breachResetTimer <= 1e-6) {
          const zPos = sim.pos.z;
          const canyonX = Math.sin(zPos * 0.000038) * 11500.0 + Math.sin(zPos * 0.00011) * 3200.0;
          const safeGround = marsHeightJS(canyonX, zPos);
          resetTransientFlightState(sim, { clearKeys: true });
          sim.pos.set(canyonX, safeGround + 680, zPos);
          eulerTmp.set(0.02, 0, 0, 'YXZ');
          sim.quat.setFromEuler(eulerTmp);
          sim.vel.set(0, 8, -320);
          sim.throttle = 0.58;
          sim.minContactAgl = 680;
          recomputeDerivedTelemetry(sim, { instant: true });
          setAlert(sim, 'HULL INTEGRITY RESTORED // CANYON CORRIDOR', onAlert);
        }
        continue;
      }

      let pIn =
        (sim.keys['KeyS'] || sim.keys['ArrowDown'] ? 1 : 0) -
        (sim.keys['KeyW'] || sim.keys['ArrowUp'] ? 1 : 0);
      let rIn =
        (sim.keys['KeyA'] || sim.keys['ArrowLeft'] ? 1 : 0) -
        (sim.keys['KeyD'] || sim.keys['ArrowRight'] ? 1 : 0);
      let yIn =
        (sim.keys['KeyQ'] ? 1 : 0) -
        (sim.keys['KeyE'] ? 1 : 0);

      if (handLive) {
        if (pIn === 0) pIn = clamp(hand.pitch ?? -(hand.normY || 0) * 0.85, -1, 1);
        if (rIn === 0) rIn = clamp(hand.roll ?? -(hand.normX || 0) * 0.95, -1, 1);
        if (yIn === 0) yIn = clamp(hand.yaw ?? 0, -1, 1);
      }

      if (sim.keys['ShiftLeft'] || sim.keys['ShiftRight']) {
        sim.throttle = clamp(sim.throttle + pdt * 0.55, 0, 1);
      }
      if (sim.keys['ControlLeft'] || sim.keys['ControlRight']) {
        sim.throttle = clamp(sim.throttle - pdt * 0.55, 0, 1);
      }

      const handBoost = Boolean(handLive && (hand.boost || hand.pinching));
      const handBrake = Boolean(handLive && hand.airbrake);
      const spaceHeld = Boolean(sim.keys['Space']);

      sim.boostBurn = handBoost || (spaceHeld && sim.throttle > 0.45);
      sim.airbrakeActive = !sim.boostBurn && (handBrake || (spaceHeld && sim.throttle <= 0.45));
      if (sim.boostBurn) sim.throttle = Math.max(sim.throttle, 0.88);

      if (sim.recoveryTimer > 0) {
        sim.recoveryTimer = Math.max(0, sim.recoveryTimer - pdt);
        eulerTmp.setFromQuaternion(sim.quat, 'YXZ');
        const recWeight = clamp(sim.recoveryTimer / 1.4, 0, 1);
        const targetPitchCmd = clamp((0.26 - eulerTmp.x) * 2.8, -1, 1);
        const targetRollCmd = clamp(-eulerTmp.z * 3.0, -1, 1);
        pIn = mix(pIn, targetPitchCmd, recWeight);
        rIn = mix(rIn, targetRollCmd, recWeight);
        sim.throttle = Math.max(sim.throttle, 0.72);
      }

      sim.pitchCmd = mix(sim.pitchCmd, pIn, 1.0 - Math.exp(-pdt * 8.0));
      sim.rollCmd = mix(sim.rollCmd, rIn, 1.0 - Math.exp(-pdt * 8.0));
      sim.yawCmd = mix(sim.yawCmd, yIn, 1.0 - Math.exp(-pdt * 8.0));

      sim.angVel.x = mix(sim.angVel.x, sim.pitchCmd * 1.35, 1.0 - Math.exp(-pdt * 6.5));
      sim.angVel.z = mix(sim.angVel.z, sim.rollCmd * 2.15, 1.0 - Math.exp(-pdt * 7.5));
      sim.angVel.y = mix(sim.angVel.y, sim.yawCmd * 0.85, 1.0 - Math.exp(-pdt * 6.0));

      eulerStepTmp.set(sim.angVel.x * pdt, sim.angVel.y * pdt, sim.angVel.z * pdt, 'YXZ');
      dqTmp.setFromEuler(eulerStepTmp);
      sim.quat.multiply(dqTmp).normalize();

      forwardVec.set(0, 0, -1).applyQuaternion(sim.quat);
      upVec.set(0, 1, 0).applyQuaternion(sim.quat);
      rightVec.set(1, 0, 0).applyQuaternion(sim.quat);

      const speed = Math.max(1.0, sim.vel.length());
      const rho = getMarsDensity(sim.pos.y);
      const effRho = Math.max(rho, 0.006);
      const q = 0.5 * effRho * speed * speed;

      relVel.copy(sim.vel).normalize();
      const aoa = clamp(-relVel.dot(upVec), -0.45, 0.45);
      const liftCoeff = 0.42 + aoa * 2.65;
      const dragCoeff = 0.032 + aoa * aoa * 0.72 + (sim.airbrakeActive ? 0.28 : 0.0);

      const wingArea = 165.0;
      const mass = 26000.0;

      accelTmp.set(0, -ARES_CONSTANTS.MARS_G, 0);
      const maxThrustAccel = sim.boostBurn ? 40.0 : 21.0;
      const effThrottleThrust = sim.airbrakeActive ? Math.min(sim.throttle, 0.14) : sim.throttle;
      accelTmp.addScaledVector(forwardVec, effThrottleThrust * maxThrustAccel);
      if (sim.airbrakeActive) {
        accelTmp.addScaledVector(forwardVec, -18.0);
      }

      const liftAccel = (q * wingArea * liftCoeff) / mass;
      const dragAccel = (q * wingArea * dragCoeff) / mass;
      accelTmp.addScaledVector(upVec, clamp(liftAccel, -18, 28));
      accelTmp.addScaledVector(relVel, -clamp(dragAccel, 0, 34));

      alignedVelTmp.copy(forwardVec).multiplyScalar(speed);
      sim.vel.lerp(alignedVelTmp, clamp(pdt * 1.45, 0, 0.22));
      sim.vel.addScaledVector(accelTmp, pdt);

      const nextSpeed = sim.vel.length();
      if (nextSpeed < 95) sim.vel.setLength(95);
      if (nextSpeed > 1180) sim.vel.setLength(1180);

      sim.pos.addScaledVector(sim.vel, pdt);

      let minAgl = Infinity;
      let maxPen = 0;
      let hitWx = sim.pos.x;
      let hitWz = sim.pos.z;
      let hitTerrainY = 0;
      let hitLocalPt = null;
      const clearance = ARES_CONSTANTS.CLEARANCE;

      for (let ci = 0; ci < COLLISION_POINTS.length; ci++) {
        contactLocalTmp.copy(COLLISION_POINTS[ci]).applyQuaternion(sim.quat);
        const wx = sim.pos.x + contactLocalTmp.x;
        const wy = sim.pos.y + contactLocalTmp.y;
        const wz = sim.pos.z + contactLocalTmp.z;
        const th = marsHeightJS(wx, wz);
        const aglPt = wy - th;
        if (aglPt < minAgl) minAgl = aglPt;
        const pen = th + clearance - wy;
        if (pen > maxPen) {
          maxPen = pen;
          hitWx = wx;
          hitWz = wz;
          hitTerrainY = th;
          hitLocalPt = contactLocalTmp.clone();
        }
      }

      sim.minContactAgl = Math.max(0, minAgl);

      if (maxPen > 0 && hitLocalPt) {
        const n = getTerrainNormalJS(hitWx, hitWz);
        sim.pos.addScaledVector(n, maxPen + 0.6);
        if (sim.pos.y < hitTerrainY + clearance + 1.5) {
          sim.pos.y = hitTerrainY + clearance + 1.5;
        }
        const vn = Math.max(0, -sim.vel.dot(n));
        onImpact?.({ hitLocalPt, normalVec: n, impactSpeed: vn });
        sim.shieldFlash = 1.0;
        sim.impactShake = clamp(0.65 + vn * 0.012, 0.65, 2.2);
        sim.gLoad = Math.min(11.5, sim.gLoad + 2.8 + vn * 0.035);

        if (vn >= ARES_CONSTANTS.BREACH_VN_THRESHOLD) {
          sim.breachResetTimer = ARES_CONSTANTS.BREACH_RESET_SEC;
          sim.vel.multiplyScalar(0.18);
          setAlert(sim, 'HULL BREACH // EMERGENCY CANYON RESET INITIATED', onAlert);
        } else {
          sim.vel.addScaledVector(n, Math.max(32, vn * 1.45));
          if (sim.vel.y < 44) sim.vel.y = 44;
          if (sim.impactCooldown <= 0) {
            sim.recoveryTimer = ARES_CONSTANTS.RECOVERY_SEC;
            sim.impactCooldown = ARES_CONSTANTS.IMPACT_COOLDOWN_SEC;
            setAlert(sim, 'OBSTACLE AVOIDANCE // AUTO-LEVEL RECOVERY ENGAGED', onAlert);
          }
        }
      }

      if (sim.pos.y > 42000) {
        sim.pos.y = 42000;
        if (sim.vel.y > 0) sim.vel.y *= 0.9;
      }
    }

    if (sim.minContactAgl < 80 && sim.breachResetTimer <= 0) {
      sim.proxBeepTimer -= dt;
      if (sim.proxBeepTimer <= 0) {
        onProximityBeep?.(sim.minContactAgl);
        sim.proxBeepTimer = sim.minContactAgl < 35 ? 0.24 : 0.48;
      }
    } else {
      sim.proxBeepTimer = 0;
    }
  }

  if (sim.phase !== prevPhase) {
    if (sim.phase === 2) {
      setAlert(sim, 'PHASE 2 // ATMOSPHERIC ENTRY — PEAK PLASMA HEATING', onAlert);
    } else if (sim.phase === 3) {
      setAlert(sim, 'PHASE 3 // PLASMA DISSIPATION — PREPARING SOLO HANDOFF', onAlert);
    }
    onPhaseChange?.(sim.phase);
  }

  recomputeDerivedTelemetry(sim, { instant: false, dt });
}

export function createTelemetrySnapshot(sim) {
  eulerTmp.setFromQuaternion(sim.quat, 'YXZ');
  const rollDeg = -MathUtils.radToDeg(eulerTmp.z);
  const pitchDeg = MathUtils.radToDeg(eulerTmp.x);

  let proxState = 'none';
  if (sim.breachResetTimer > 0) {
    proxState = 'breach';
  } else if (sim.recoveryTimer > 0) {
    proxState = 'recovery';
  } else if (sim.phase === 4 && sim.agl < 80) {
    proxState = 'proximity';
  }

  let modeBadge;
  if (sim.manualMode) {
    if (sim.breachResetTimer > 0) {
      modeBadge = { text: 'HULL BREACH', variant: 'plasma' };
    } else if (sim.recoveryTimer > 0) {
      modeBadge = { text: 'RECOVERY', variant: 'warm' };
    } else if (sim.boostBurn) {
      modeBadge = { text: 'BOOST BURN', variant: 'plasma' };
    } else if (sim.airbrakeActive) {
      modeBadge = { text: 'AIRBRAKE', variant: 'warm' };
    } else {
      modeBadge = { text: 'SOLO MANUAL', variant: 'manual' };
    }
  } else if (sim.phase === 2) {
    modeBadge = { text: 'PEAK PLASMA', variant: 'plasma' };
  } else {
    modeBadge = { text: 'ORBITAL AUTO', variant: '' };
  }

  const scrubPct = sim.manualMode
    ? 100
    : clamp((sim.t / ARES_CONSTANTS.ENTRY_DURATION) * 100, 0, 100);
  const scrubLabel = sim.manualMode
    ? sim.autoLoop
      ? `LOOP ${Math.max(0, Math.ceil(ARES_CONSTANTS.AUTO_LOOP_IDLE_SEC - sim.soloIdleTimer))}s`
      : 'SOLO LIVE'
    : `T+${sim.t.toFixed(1)}s`;

  const spaceMode = sim.throttle > 0.45 ? 'Boost' : 'Airbrake';

  return freezeTelemetrySnapshot({
    t: sim.t,
    phase: sim.phase,
    phaseDescription: ARES_CONSTANTS.PHASE_DESCRIPTIONS[sim.phase],
    paused: sim.paused,
    autoLoop: sim.autoLoop,
    manualMode: sim.manualMode,
    autoBlend: sim.autoBlend,
    soloIdleTimer: sim.soloIdleTimer,
    camMode: ARES_CONSTANTS.CAM_MODES[sim.camModeIndex],
    camModeIndex: sim.camModeIndex,
    isScrubbing: sim.isScrubbing,
    altitude: sim.pos.y,
    agl: sim.agl,
    minContactAgl: sim.minContactAgl,
    speed: sim.vel.length(),
    mach: sim.mach,
    hullTemp: sim.hullTemp,
    heat: sim.heat,
    gLoad: sim.gLoad,
    dynQ: sim.dynQ,
    throttle: sim.throttle,
    boostBurn: sim.boostBurn,
    airbrakeActive: sim.airbrakeActive,
    recoveryTimer: sim.recoveryTimer,
    breachResetTimer: sim.breachResetTimer,
    impactShake: sim.impactShake,
    shieldFlash: sim.shieldFlash,
    pitchCmd: sim.pitchCmd,
    rollCmd: sim.rollCmd,
    yawCmd: sim.yawCmd,
    rollDeg,
    pitchDeg,
    alertMessage: sim.alertMessage,
    alertVisible: sim.alertTimer > 0,
    proxState,
    modeBadge,
    scrubPct,
    scrubLabel,
    spaceMode,
    pos: { x: sim.pos.x, y: sim.pos.y, z: sim.pos.z },
    vel: { x: sim.vel.x, y: sim.vel.y, z: sim.vel.z },
    quat: { x: sim.quat.x, y: sim.quat.y, z: sim.quat.z, w: sim.quat.w },
    handCamYaw: sim.handCamYaw,
    handCamPitch: sim.handCamPitch,
    resetEpoch: sim.resetEpoch,
  });
}
