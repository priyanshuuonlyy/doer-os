/**
 * Immutable Interface Contract & Single Source of Truth for ARES-4 Mars Exploration.
 * Shared across Physics (Agent B), Visuals & HUD (Agent A), and Verification (Agent C).
 */

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const key of Object.keys(obj)) {
      deepFreeze(obj[key]);
    }
  }
  return obj;
}

export const ARES_CONSTANTS = deepFreeze({
  R_MARS: 620000,
  MARS_G: 3.721,
  RHO_SURFACE: 0.020,
  SCALE_HEIGHT: 11100,
  SUN_DIR_TUPLE: [0.84, 0.24, -0.49],
  ENTRY_DURATION: 44.0,
  AUTO_LOOP_IDLE_SEC: 16.0,
  FIXED_DT: 1.0 / 60.0,
  CAM_MODES: ['CHASE', 'WING', 'ORBITAL', 'NOSE'],
  WING_HALF_SPAN: 11.2,
  CLEARANCE: 3.5,
  BREACH_VN_THRESHOLD: 175,
  BREACH_RESET_SEC: 1.5,
  RECOVERY_SEC: 2.2,
  IMPACT_COOLDOWN_SEC: 0.55,
  ALERT_DURATION_SEC: 3.2,
  COLLISION_POINT_TUPLES: [
    [0, -0.75, -15.4],
    [0, -0.95, 0.0],
    [0, -0.85, 10.6],
    [-11.2, -0.35, 8.8],
    [11.2, -0.35, 8.8],
  ],
  PHASE_DESCRIPTIONS: {
    1: 'PHASE 1 · HIGH-ORBIT APPROACH & DE-ORBIT BURN',
    2: 'PHASE 2 · UPPER-ATMOSPHERE ENTRY & PLASMA SHEATH',
    3: 'PHASE 3 · PLASMA DISSIPATION & FLIGHT TRANSITION',
    4: 'PHASE 4 · SOLO CHASE-CAM OVER VALLES MARINERIS',
  },
  FLIGHT_KEY_CODES: [
    'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Space',
  ],
});

export const TELEMETRY_SNAPSHOT_KEYS = Object.freeze([
  't',
  'phase',
  'phaseDescription',
  'paused',
  'autoLoop',
  'manualMode',
  'autoBlend',
  'soloIdleTimer',
  'camMode',
  'camModeIndex',
  'isScrubbing',
  'altitude',
  'agl',
  'minContactAgl',
  'speed',
  'mach',
  'hullTemp',
  'heat',
  'gLoad',
  'dynQ',
  'throttle',
  'boostBurn',
  'airbrakeActive',
  'recoveryTimer',
  'breachResetTimer',
  'impactShake',
  'shieldFlash',
  'pitchCmd',
  'rollCmd',
  'yawCmd',
  'rollDeg',
  'pitchDeg',
  'alertMessage',
  'alertVisible',
  'proxState',
  'modeBadge',
  'scrubPct',
  'scrubLabel',
  'spaceMode',
  'pos',
  'vel',
  'quat',
  'handCamYaw',
  'handCamPitch',
  'resetEpoch',
]);

/**
 * Returns a deeply frozen telemetry snapshot matching TELEMETRY_SNAPSHOT_KEYS.
 * Nested pos, vel, quat, and modeBadge objects are also frozen so consumers
 * cannot mutate physics state.
 */
export function freezeTelemetrySnapshot(raw) {
  const pos = Object.freeze({
    x: Number(raw.pos?.x ?? 0),
    y: Number(raw.pos?.y ?? 0),
    z: Number(raw.pos?.z ?? 0),
  });
  const vel = Object.freeze({
    x: Number(raw.vel?.x ?? 0),
    y: Number(raw.vel?.y ?? 0),
    z: Number(raw.vel?.z ?? 0),
  });
  const quat = Object.freeze({
    x: Number(raw.quat?.x ?? 0),
    y: Number(raw.quat?.y ?? 0),
    z: Number(raw.quat?.z ?? 0),
    w: Number(raw.quat?.w ?? 1),
  });
  const modeBadge = Object.freeze({
    text: String(raw.modeBadge?.text ?? 'ORBITAL AUTO'),
    variant: String(raw.modeBadge?.variant ?? ''),
  });

  const snapshot = {
    t: Number(raw.t ?? 0),
    phase: Number(raw.phase ?? 1),
    phaseDescription: String(raw.phaseDescription ?? ARES_CONSTANTS.PHASE_DESCRIPTIONS[1]),
    paused: Boolean(raw.paused),
    autoLoop: Boolean(raw.autoLoop),
    manualMode: Boolean(raw.manualMode),
    autoBlend: Number(raw.autoBlend ?? 1),
    soloIdleTimer: Number(raw.soloIdleTimer ?? 0),
    camMode: String(raw.camMode ?? ARES_CONSTANTS.CAM_MODES[0]),
    camModeIndex: Number(raw.camModeIndex ?? 0),
    isScrubbing: Boolean(raw.isScrubbing),
    altitude: Number(raw.altitude ?? 0),
    agl: Number(raw.agl ?? 0),
    minContactAgl: Number(raw.minContactAgl ?? 0),
    speed: Number(raw.speed ?? 0),
    mach: Number(raw.mach ?? 0),
    hullTemp: Number(raw.hullTemp ?? 255),
    heat: Number(raw.heat ?? 0),
    gLoad: Number(raw.gLoad ?? 0),
    dynQ: Number(raw.dynQ ?? 0),
    throttle: Number(raw.throttle ?? 0),
    boostBurn: Boolean(raw.boostBurn),
    airbrakeActive: Boolean(raw.airbrakeActive),
    recoveryTimer: Number(raw.recoveryTimer ?? 0),
    breachResetTimer: Number(raw.breachResetTimer ?? 0),
    impactShake: Number(raw.impactShake ?? 0),
    shieldFlash: Number(raw.shieldFlash ?? 0),
    pitchCmd: Number(raw.pitchCmd ?? 0),
    rollCmd: Number(raw.rollCmd ?? 0),
    yawCmd: Number(raw.yawCmd ?? 0),
    rollDeg: Number(raw.rollDeg ?? 0),
    pitchDeg: Number(raw.pitchDeg ?? 0),
    alertMessage: String(raw.alertMessage ?? ''),
    alertVisible: Boolean(raw.alertVisible),
    proxState: String(raw.proxState ?? 'none'),
    modeBadge,
    scrubPct: Number(raw.scrubPct ?? 0),
    scrubLabel: String(raw.scrubLabel ?? 'T+0.0s'),
    spaceMode: String(raw.spaceMode ?? 'Airbrake'),
    pos,
    vel,
    quat,
    handCamYaw: Number(raw.handCamYaw ?? 0),
    handCamPitch: Number(raw.handCamPitch ?? 0),
    resetEpoch: Number(raw.resetEpoch ?? 0),
  };

  return Object.freeze(snapshot);
}

/**
 * Factory Interface Contract (Documentation):
 *
 * 1. createAresMarsVisuals({ canvas, container, disposables })
 *    Returns:
 *      {
 *        render(snapshot, dt): void,
 *        emitImpactSparks(hitLocalPt, normalVec, impactSpeed): void,
 *        syncSize(width, height): void,
 *        resetParticles(): void,
 *        dispose(): void,
 *      }
 *
 * 2. createAresMarsSimulation({ canvas, ui, getHandInput, onPhaseChange, onStateChange, onTelemetry, autoLoop })
 *    Returns:
 *      {
 *        jumpToPhase(phaseNum): void,
 *        scrubToProgress(pct): void,
 *        showAlert(msg): void,
 *        setScrubbing(val): void,
 *        setAutoLoop(val): boolean,
 *        togglePause(): boolean,
 *        cycleCamera(): string,
 *        toggleAudio(): boolean,
 *        getTelemetrySnapshot(): ReadonlySnapshot,
 *        getDiagnostics(): { disposed: boolean, disposables: object, resetEpoch: number },
 *        dispose(): void,
 *      }
 */
export const VISUALS_INTERFACE_DOC = Object.freeze({
  visualsFactory: 'createAresMarsVisuals({ canvas, container, disposables })',
  visualsMethods: Object.freeze(['render', 'emitImpactSparks', 'syncSize', 'resetParticles', 'dispose']),
  simulationFactory: 'createAresMarsSimulation({ canvas, ui, getHandInput, onPhaseChange, onStateChange, onTelemetry, autoLoop })',
  simulationMethods: Object.freeze([
    'jumpToPhase',
    'scrubToProgress',
    'showAlert',
    'setScrubbing',
    'setAutoLoop',
    'togglePause',
    'cycleCamera',
    'toggleAudio',
    'getTelemetrySnapshot',
    'getDiagnostics',
    'dispose',
  ]),
});
