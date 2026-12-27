const MAX_PULSES = 12;

function createInitialBusState() {
  return {
    hand: {
      active: false,
      x: 0,
      y: 0,
      normX: 0,
      normY: 0,
      mode: 'no-hand',
      pinching: false,
      pinchRatio: 1,
      landmarks: null,
      updatedAt: 0,
    },
    voice: {
      active: false,
      phase: 'idle',
      level: 0,
      interim: '',
      lastReply: '',
      skydiveOpen: false,
      updatedAt: 0,
    },
    ui: {
      sector: 'chat',
      warpBoost: 0,
    },
    pulses: [],
  };
}

/**
 * Shared zero-re-render 60fps telemetry singleton connecting
 * CosmosStarfield, Gesture tracking, Live Voice, and UI sectors.
 */
export function getCosmicBus() {
  const root = typeof globalThis !== 'undefined' ? globalThis : {};
  if (!root.__doerCosmosBus) {
    root.__doerCosmosBus = createInitialBusState();
  }
  return root.__doerCosmosBus;
}

export function updateCosmicHand(patch = {}) {
  const bus = getCosmicBus();
  Object.assign(bus.hand, patch, { updatedAt: Date.now() });
  return bus.hand;
}

export function updateCosmicVoice(patch = {}) {
  const bus = getCosmicBus();
  Object.assign(bus.voice, patch, { updatedAt: Date.now() });
  return bus.voice;
}

export function updateCosmicUi(patch = {}) {
  const bus = getCosmicBus();
  Object.assign(bus.ui, patch);
  return bus.ui;
}

export function emitCosmicPulse({
  x = typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
  y = typeof window !== 'undefined' ? window.innerHeight * 0.46 : 360,
  color = '56, 189, 248',
  kind = 'pulse',
  label = '',
} = {}) {
  const bus = getCosmicBus();
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  bus.pulses.push({
    x,
    y,
    color,
    kind,
    label,
    bornAt: now,
  });
  if (bus.pulses.length > MAX_PULSES) {
    bus.pulses.splice(0, bus.pulses.length - MAX_PULSES);
  }
}
