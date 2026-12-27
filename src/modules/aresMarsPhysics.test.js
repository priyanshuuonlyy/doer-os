import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three';
import { ARES_CONSTANTS, TELEMETRY_SNAPSHOT_KEYS } from './aresMarsContract.js';
import {
  marsHeightJS,
  getTerrainNormalJS,
  sampleEntryProfile,
  createAresPhysicsState,
  jumpToPhase,
  scrubToProgress,
  stepPhysics,
  createTelemetrySnapshot,
} from './aresMarsPhysics.js';
import { createDisposablesRegistry } from './aresMarsDisposables.js';

function test(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// 1. 60Hz Deterministic Replay
test('60Hz deterministic replay produces bit-for-bit identical flight state', () => {
  const runFlight = () => {
    const sim = createAresPhysicsState({ autoLoop: false });
    jumpToPhase(sim, 4);

    for (let frame = 0; frame < 240; frame++) {
      if (frame === 10) sim.keys['KeyW'] = true;
      if (frame === 45) {
        sim.keys['KeyW'] = false;
        sim.keys['KeyD'] = true;
        sim.keys['ShiftLeft'] = true;
      }
      if (frame === 110) {
        sim.keys['KeyD'] = false;
        sim.keys['KeyQ'] = true;
        sim.keys['Space'] = true;
      }
      if (frame === 160) {
        sim.keys['KeyQ'] = false;
        sim.keys['Space'] = false;
        sim.keys['ShiftLeft'] = false;
        sim.keys['KeyS'] = true;
      }
      if (frame === 200) {
        sim.keys['KeyS'] = false;
      }
      stepPhysics(sim, ARES_CONSTANTS.FIXED_DT);
    }
    return createTelemetrySnapshot(sim);
  };

  const snapA = runFlight();
  const snapB = runFlight();

  assert.equal(snapA.pos.x, snapB.pos.x);
  assert.equal(snapA.pos.y, snapB.pos.y);
  assert.equal(snapA.pos.z, snapB.pos.z);
  assert.equal(snapA.vel.x, snapB.vel.x);
  assert.equal(snapA.vel.y, snapB.vel.y);
  assert.equal(snapA.vel.z, snapB.vel.z);
  assert.equal(snapA.quat.x, snapB.quat.x);
  assert.equal(snapA.quat.y, snapB.quat.y);
  assert.equal(snapA.quat.z, snapB.quat.z);
  assert.equal(snapA.quat.w, snapB.quat.w);
  assert.equal(snapA.mach, snapB.mach);
  assert.equal(snapA.agl, snapB.agl);
});

// 2. Phase 1 -> 2 -> 3 -> 4 entry profile progression & auto-handoff at t >= 44.0
test('Entry profile progresses cleanly through Phases 1 -> 2 -> 3 -> 4 with auto-handoff at t >= 44.0', () => {
  assert.equal(sampleEntryProfile(0).phase, 1);
  assert.equal(sampleEntryProfile(15).phase, 2);
  assert.equal(sampleEntryProfile(35).phase, 3);

  const sim = createAresPhysicsState({ autoLoop: false });
  const observedPhases = [sim.phase];
  const onPhaseChange = (p) => observedPhases.push(p);

  const totalFrames = Math.ceil((ARES_CONSTANTS.ENTRY_DURATION + 0.5) / ARES_CONSTANTS.FIXED_DT);
  for (let i = 0; i < totalFrames; i++) {
    stepPhysics(sim, ARES_CONSTANTS.FIXED_DT, { onPhaseChange });
  }

  assert.deepEqual(observedPhases, [1, 2, 3, 4]);
  assert.equal(sim.phase, 4);
  assert.equal(sim.manualMode, true);
  assert.equal(sim.autoBlend, 0);
  assert.ok(sim.t >= ARES_CONSTANTS.ENTRY_DURATION);
});

// 3. 5-point solid body terrain collision (gentle recovery + hard hull breach respawn)
test('5-point solid body terrain collision triggers gentle recovery and hard hull breach respawn', () => {
  // 3a. Gentle impact via wingtip / body contact
  const simGentle = createAresPhysicsState({ autoLoop: false });
  jumpToPhase(simGentle, 4);
  const gx = simGentle.pos.x;
  const gz = simGentle.pos.z;
  const groundGentle = marsHeightJS(gx, gz);
  simGentle.pos.y = groundGentle + 2.0; // Below clearance (3.5) + keel offset (-0.95)
  simGentle.vel.set(0, -60, -260);

  let impactEvent = null;
  stepPhysics(simGentle, ARES_CONSTANTS.FIXED_DT, {
    onImpact: (evt) => {
      impactEvent = evt;
    },
  });

  assert.ok(impactEvent, 'Expected onImpact callback on terrain penetration');
  assert.ok(impactEvent.impactSpeed < ARES_CONSTANTS.BREACH_VN_THRESHOLD);
  assert.equal(simGentle.breachResetTimer, 0);
  assert.ok(simGentle.recoveryTimer > 0, 'Expected recoveryTimer > 0 after gentle impact');
  assert.ok(simGentle.vel.y >= 44, 'Expected upward velocity recovery >= 44 m/s');

  // 3b. Hard impact (vn >= 175) -> breachResetTimer = 1.5 -> respawn at safeGround + 680 after 1.5s
  const simBreach = createAresPhysicsState({ autoLoop: false });
  jumpToPhase(simBreach, 4);
  const bx = simBreach.pos.x;
  const bz = simBreach.pos.z;
  const groundBreach = marsHeightJS(bx, bz);
  const normal = getTerrainNormalJS(bx, bz);
  simBreach.pos.y = groundBreach + 1.0;
  // Project strong velocity directly opposite terrain normal so vn >= 175
  simBreach.vel.copy(normal).multiplyScalar(-260);

  let breachAlert = '';
  stepPhysics(simBreach, ARES_CONSTANTS.FIXED_DT, {
    onAlert: (msg) => {
      breachAlert = msg;
    },
  });

  assert.equal(simBreach.breachResetTimer, ARES_CONSTANTS.BREACH_RESET_SEC);
  assert.match(breachAlert, /HULL BREACH/);

  // Step 1.5s (90 fixed steps) to complete emergency canyon reset
  let restoredAlert = '';
  const epochBeforeRespawn = simBreach.resetEpoch;
  for (let i = 0; i < 90; i++) {
    stepPhysics(simBreach, ARES_CONSTANTS.FIXED_DT, {
      onAlert: (msg) => {
        restoredAlert = msg;
      },
    });
  }

  const canyonX =
    Math.sin(simBreach.pos.z * 0.000038) * 11500.0 +
    Math.sin(simBreach.pos.z * 0.00011) * 3200.0;
  const safeGround = marsHeightJS(canyonX, simBreach.pos.z);

  assert.equal(simBreach.breachResetTimer, 0);
  assert.ok(Math.abs(simBreach.pos.x - canyonX) < 1e-6);
  assert.ok(Math.abs(simBreach.pos.y - (safeGround + 680)) < 1e-6);
  assert.equal(simBreach.vel.x, 0);
  assert.equal(simBreach.vel.y, 8);
  assert.equal(simBreach.vel.z, -320);
  assert.equal(simBreach.throttle, 0.58);
  assert.equal(simBreach.minContactAgl, 680);
  assert.equal(simBreach.resetEpoch, epochBeforeRespawn + 1);
  assert.match(restoredAlert, /HULL INTEGRITY RESTORED/);

  // 3c. Wingtip collision point (starboard wingtip rolled down)
  const simWing = createAresPhysicsState({ autoLoop: false });
  jumpToPhase(simWing, 4);
  simWing.quat.setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI * 0.5);
  // Starboard wingtip at (+11.2, -0.35, 8.8) rotated -90 deg around Z -> local y is -11.2
  const wingWx = simWing.pos.x - 0.35;
  const wingWz = simWing.pos.z + 8.8;
  const wingGround = marsHeightJS(wingWx, wingWz);
  simWing.pos.y = wingGround + 11.5; // Center is 11.5m above ground, but wingtip is only ~0.3m above ground (< 3.5 clearance)
  simWing.vel.set(0, -30, -240);
  let wingImpact = null;
  stepPhysics(simWing, ARES_CONSTANTS.FIXED_DT, {
    onImpact: (evt) => {
      wingImpact = evt;
    },
  });
  assert.ok(wingImpact, 'Expected wingtip collision to trigger impact');
  assert.ok(simWing.recoveryTimer > 0, 'Expected recoveryTimer > 0 after wingtip impact');
});

// 4. Hull breach & replay reset hygiene
test('jumpToPhase(1) resets all transient flight, thermal, and key state cleanly', () => {
  const sim = createAresPhysicsState({ autoLoop: false });
  jumpToPhase(sim, 2);
  // Step during peak plasma so heat & temp climb
  for (let i = 0; i < 120; i++) {
    stepPhysics(sim, ARES_CONSTANTS.FIXED_DT);
  }
  assert.ok(sim.heat > 0.2, 'Expected Phase 2 plasma heat buildup');

  // Inject dirty transient state and held keys
  sim.shieldFlash = 0.9;
  sim.impactShake = 1.8;
  sim.recoveryTimer = 1.4;
  sim.breachResetTimer = 0.8;
  sim.pitchCmd = 0.75;
  sim.rollCmd = -0.6;
  sim.yawCmd = 0.4;
  sim.keys['KeyW'] = true;
  sim.keys['Space'] = true;

  const epochBefore = sim.resetEpoch;
  jumpToPhase(sim, 1);

  assert.equal(sim.phase, 1);
  assert.equal(sim.heat, 0);
  assert.equal(sim.shieldFlash, 0);
  assert.equal(sim.impactShake, 0);
  assert.equal(sim.recoveryTimer, 0);
  assert.equal(sim.breachResetTimer, 0);
  assert.equal(sim.pitchCmd, 0);
  assert.equal(sim.rollCmd, 0);
  assert.equal(sim.yawCmd, 0);
  assert.equal(Object.keys(sim.keys).length, 0);
  assert.equal(sim.resetEpoch, epochBefore + 1);
});

// 5. Timeline scrub hygiene
test('scrubToProgress resets transient state, computes instant telemetry, and handles >= 99.5 handoff', () => {
  const sim = createAresPhysicsState({ autoLoop: false });
  sim.shieldFlash = 0.7;
  sim.impactShake = 1.2;
  sim.pitchCmd = 0.5;
  const epoch0 = sim.resetEpoch;

  scrubToProgress(sim, 50); // t = 22s -> Phase 2
  assert.equal(sim.phase, 2);
  assert.equal(sim.manualMode, false);
  assert.equal(sim.shieldFlash, 0);
  assert.equal(sim.impactShake, 0);
  assert.equal(sim.pitchCmd, 0);
  assert.ok(sim.heat > 0, 'Instant telemetry at Phase 2 scrub should reflect plasma heating');
  assert.equal(sim.resetEpoch, epoch0 + 1);

  scrubToProgress(sim, 0);
  assert.equal(sim.phase, 1);
  assert.equal(sim.heat, 0);

  scrubToProgress(sim, 99.6);
  assert.equal(sim.phase, 4);
  assert.equal(sim.manualMode, true);
});

// 6. Frozen telemetry snapshot contract
test('createTelemetrySnapshot returns deeply frozen object with exact TELEMETRY_SNAPSHOT_KEYS', () => {
  const sim = createAresPhysicsState({ autoLoop: true });
  const snap = createTelemetrySnapshot(sim);

  assert.equal(Object.isFrozen(snap), true);
  assert.equal(Object.isFrozen(snap.pos), true);
  assert.equal(Object.isFrozen(snap.vel), true);
  assert.equal(Object.isFrozen(snap.quat), true);
  assert.equal(Object.isFrozen(snap.modeBadge), true);
  assert.deepEqual(Object.keys(snap), [...TELEMETRY_SNAPSHOT_KEYS]);
});

// 7. createDisposablesRegistry() zero-leak teardown
test('createDisposablesRegistry tracks and disposes all resources idempotently with zero leaks', () => {
  const registry = createDisposablesRegistry();

  const origRaf = globalThis.requestAnimationFrame;
  const origCancelRaf = globalThis.cancelAnimationFrame;
  let rafSeq = 100;
  const cancelledRafs = [];
  globalThis.requestAnimationFrame = () => ++rafSeq;
  globalThis.cancelAnimationFrame = (id) => cancelledRafs.push(id);

  try {
    const rafId = registry.requestAnimationFrame(() => {});
    registry.setTimeout(() => {}, 10000);
    registry.setInterval(() => {}, 10000);

    let removedListenerCount = 0;
    const mockTarget = {
      addEventListener() {},
      removeEventListener() {
        removedListenerCount += 1;
      },
    };
    registry.addEventListener(mockTarget, 'keydown', () => {});

    let disconnectedObserver = false;
    registry.trackResizeObserver({
      disconnect() {
        disconnectedObserver = true;
      },
    });

    let disposedGeo = 0;
    let disposedMat = 0;
    let disposedTex = 0;
    let disposedShadowMap = 0;
    let disposedCustom = 0;
    let disposedRenderLists = 0;
    let disposedRenderer = 0;

    const mockRoot = {
      traverse(cb) {
        cb(this);
        for (const child of this.children) cb(child);
      },
      children: [
        {
          geometry: { dispose: () => { disposedGeo += 1; } },
          material: [
            {
              map: { dispose: () => { disposedTex += 1; } },
              roughnessMap: { dispose: () => { disposedTex += 1; } },
              dispose: () => { disposedMat += 1; },
            },
            {
              normalMap: { dispose: () => { disposedTex += 1; } },
              dispose: () => { disposedMat += 1; },
            },
          ],
        },
        {
          shadow: {
            map: { dispose: () => { disposedShadowMap += 1; } },
          },
        },
      ],
    };
    registry.trackObject3D(mockRoot);
    registry.trackDisposable(() => {
      disposedCustom += 1;
    });
    registry.trackRenderer({
      renderLists: { dispose: () => { disposedRenderLists += 1; } },
      dispose: () => { disposedRenderer += 1; },
    });

    const statsBefore = registry.getStats();
    assert.equal(statsBefore.disposed, false);
    assert.equal(statsBefore.rafs, 1);
    assert.equal(statsBefore.timers, 2);
    assert.equal(statsBefore.listeners, 1);
    assert.equal(statsBefore.observers, 1);
    assert.equal(statsBefore.geometries, 1);
    assert.equal(statsBefore.materials, 2);
    assert.equal(statsBefore.textures, 4); // 3 material maps + 1 shadow.map
    assert.equal(statsBefore.renderers, 1);
    assert.equal(statsBefore.customDisposables, 1);
    assert.equal(statsBefore.totalActive, 14);
    assert.equal(registry.isDisposed(), false);

    registry.dispose();

    const statsAfter = registry.getStats();
    assert.equal(statsAfter.disposed, true);
    assert.equal(statsAfter.totalActive, 0);
    assert.equal(registry.isDisposed(), true);
    assert.deepEqual(cancelledRafs, [rafId]);
    assert.equal(removedListenerCount, 1);
    assert.equal(disconnectedObserver, true);
    assert.equal(disposedGeo, 1);
    assert.equal(disposedMat, 2);
    assert.equal(disposedTex, 3);
    assert.equal(disposedShadowMap, 1);
    assert.equal(disposedCustom, 1);
    assert.equal(disposedRenderLists, 1);
    assert.equal(disposedRenderer, 1);

    // Idempotent second dispose()
    registry.dispose();
    assert.equal(disposedGeo, 1);
    assert.equal(disposedRenderer, 1);
    assert.equal(registry.getStats().totalActive, 0);
  } finally {
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCancelRaf;
  }
});

// 8. Static parity check with public/ares4-mars-entry.html
test('public/ares4-mars-entry.html maintains 1:1 constants, lifecycle disposables, and physics parity', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const htmlPath = path.resolve(__dirname, '../../public/ares4-mars-entry.html');
  const enginePath = path.resolve(__dirname, './aresMarsEngine.js');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const engineSrc = fs.readFileSync(enginePath, 'utf8');

  const expectedSnippets = [
    'const R_MARS = 620000;',
    'const MARS_G = 3.721;',
    'const RHO_SURFACE = 0.020;',
    'const SCALE_HEIGHT = 11100;',
    'const ENTRY_DURATION = 44.0;',
    'const AUTO_LOOP_IDLE_SEC = 16.0;',
    'const FIXED_DT = 1.0 / 60.0;',
    'const WING_HALF_SPAN = 11.2;',
    'const ALERT_DURATION_SEC = 3.2;',
    'createDisposablesRegistry',
    'resetTransientFlightState',
    'recomputeDerivedTelemetry',
    'hud-idle',
    'Math.max(0, Math.min(',
    'const speed = sim.vel.length();',
    'sunLight.shadow?.map',
    'trackedShadowMap',
    'pagehide',
    'beforeunload',
  ];

  for (const snippet of expectedSnippets) {
    assert.ok(html.includes(snippet), `Missing parity snippet in ares4-mars-entry.html: ${snippet}`);
  }

  assert.ok(engineSrc.includes("'pagehide'"), 'Missing pagehide listener in aresMarsEngine.js');
  assert.ok(engineSrc.includes("'beforeunload'"), 'Missing beforeunload listener in aresMarsEngine.js');
});

// 9. Negative dt guard & Phase 3 -> 4 minContactAgl freshness
test('stepPhysics clamps negative dt to 0 and refreshes minContactAgl on Phase 3->4 handoff', () => {
  const sim = createAresPhysicsState({ autoLoop: false });
  const posBefore = sim.pos.clone();
  const velBefore = sim.vel.clone();
  stepPhysics(sim, -0.5);
  assert.ok(Math.abs(sim.pos.x - posBefore.x) < 1e-9);
  assert.ok(Math.abs(sim.pos.y - posBefore.y) < 1e-9);
  assert.ok(Math.abs(sim.pos.z - posBefore.z) < 1e-9);
  assert.equal(sim.vel.length(), velBefore.length());

  // Simulate stale low minContactAgl from an earlier Phase 4 visit, then scrub to t~43.9s and cross handoff
  sim.minContactAgl = 5.0;
  scrubToProgress(sim, 99.4);
  stepPhysics(sim, ARES_CONSTANTS.ENTRY_DURATION - sim.t + 0.05);
  assert.equal(sim.phase, 4);
  assert.ok(sim.minContactAgl > 1000, `Expected fresh high minContactAgl at handoff, got ${sim.minContactAgl}`);
});
