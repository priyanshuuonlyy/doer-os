/**
 * Doer OS - 7-Band Parametric EQ & Spatial Soundstage Engine (WebAudio DSP)
 * Provides a wide, Dolby-Atmos-inspired immersive surround feel for local
 * WebAudio Synth and CORS-enabled MP3 streams using native browser nodes:
 *   Input -> 7x BiquadFilterNode -> DynamicsCompressor -> Dry + Stereo Haas/Convolver Wet -> Output
 * Zero external dependencies. Note: not a licensed/certified Dolby Atmos decoder.
 */

export const EQ_STORAGE_KEY = 'doer-spatial-eq';

export const EQ_BANDS = [
  { id: '60', freq: 60, label: '60', type: 'lowshelf', q: 0.7 },
  { id: '170', freq: 170, label: '170', type: 'peaking', q: 1.0 },
  { id: '400', freq: 400, label: '400', type: 'peaking', q: 1.0 },
  { id: '1k', freq: 1000, label: '1k', type: 'peaking', q: 1.0 },
  { id: '2.5k', freq: 2500, label: '2.5k', type: 'peaking', q: 1.0 },
  { id: '6k', freq: 6000, label: '6k', type: 'peaking', q: 1.0 },
  { id: '12k', freq: 12000, label: '12k', type: 'highshelf', q: 0.7 },
];

export const EQ_PRESETS = [
  {
    id: 'spatial-cinema',
    label: 'Spatial 3D',
    gains: [4.5, 2.5, -1.0, 0.5, 2.5, 4.0, 5.0],
    spatialDepth: 52,
  },
  {
    id: 'flat',
    label: 'Flat',
    gains: [0, 0, 0, 0, 0, 0, 0],
    spatialDepth: 0,
  },
  {
    id: 'deep-bass',
    label: 'Deep Bass',
    gains: [7.0, 5.0, 1.5, -0.5, 0.5, 2.0, 2.5],
    spatialDepth: 28,
  },
  {
    id: 'vocal-clarity',
    label: 'Focus',
    gains: [-1.5, 0, 1.5, 3.5, 4.0, 2.0, 1.5],
    spatialDepth: 22,
  },
  {
    id: 'night-cosmos',
    label: 'Night',
    gains: [3.0, 2.0, 0.5, -1.0, -1.5, 1.5, 2.5],
    spatialDepth: 68,
  },
  {
    id: 'concert-hall',
    label: 'Hall',
    gains: [3.5, 1.5, -0.5, 0.0, 2.0, 4.5, 5.5],
    spatialDepth: 82,
  },
];

export const DEFAULT_EQ_STATE = {
  enabled: true,
  preset: 'spatial-cinema',
  gains: [...EQ_PRESETS[0].gains],
  spatialDepth: EQ_PRESETS[0].spatialDepth,
};

function clampGain(db) {
  const n = Number(db);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-12, Math.min(12, Math.round(n * 2) / 2));
}

function clampDepth(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function buildCosmicImpulseBuffer(audioCtx, durationSec = 2.1, decay = 2.8) {
  const rate = audioCtx.sampleRate || 44100;
  const length = Math.max(1024, Math.floor(rate * durationSec));
  const impulse = audioCtx.createBuffer(2, length, rate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    // Decorrelated gentle early reflections + smooth exponential stereo tail
    let seed = ch === 0 ? 133791 : 975313;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 1073741823 - 1;
    };
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const env = Math.pow(1 - t, decay) * (1 - Math.exp(-i / (rate * 0.018)));
      // Light low-pass softening toward end of tail for warm cinema hall feel
      const warm = 0.65 + 0.35 * (1 - t);
      data[i] = rand() * env * warm * 0.45;
    }
  }
  return impulse;
}

export function createSpatialEqEngine(audioCtx, outputNode) {
  if (!audioCtx || !outputNode) return null;

  const inputGain = audioCtx.createGain();
  inputGain.gain.value = 1.0;

  // 7-band parametric filter chain
  const filters = EQ_BANDS.map((band) => {
    const node = audioCtx.createBiquadFilter();
    node.type = band.type;
    node.frequency.value = band.freq;
    node.Q.value = band.q;
    node.gain.value = 0;
    return node;
  });

  // Soft glue limiter to prevent clipping when bass/air shelves are boosted
  const compressor = audioCtx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 24;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.16;

  // Wire series EQ chain
  inputGain.connect(filters[0]);
  for (let i = 0; i < filters.length - 1; i += 1) {
    filters[i].connect(filters[i + 1]);
  }
  filters[filters.length - 1].connect(compressor);

  // Dry path
  const dryGain = audioCtx.createGain();
  dryGain.gain.value = 1.0;
  compressor.connect(dryGain);
  dryGain.connect(outputNode);

  // Spatializer wet path: subtle stereo Haas micro-delay + cosmic room impulse convolver
  const splitter = audioCtx.createChannelSplitter(2);
  const merger = audioCtx.createChannelMerger(2);
  const delayL = audioCtx.createDelay(0.05);
  const delayR = audioCtx.createDelay(0.05);
  delayL.delayTime.value = 0.007;
  delayR.delayTime.value = 0.011;

  const convolver = audioCtx.createConvolver();
  convolver.normalize = true;
  try {
    convolver.buffer = buildCosmicImpulseBuffer(audioCtx, 2.0, 2.8);
  } catch {
    // Graceful fallback without convolver buffer
  }

  const wetGain = audioCtx.createGain();
  wetGain.gain.value = 0.0;

  // Slight crossfeed between channels creates an expansive headphone surround stage
  compressor.connect(splitter);
  splitter.connect(delayL, 0);
  splitter.connect(delayR, 1);
  delayL.connect(merger, 0, 1);
  delayR.connect(merger, 0, 0);
  merger.connect(convolver);
  convolver.connect(wetGain);
  wetGain.connect(outputNode);

  let enabled = true;
  let currentGains = [...DEFAULT_EQ_STATE.gains];
  let currentDepth = DEFAULT_EQ_STATE.spatialDepth;

  const syncNodes = () => {
    const now = audioCtx.currentTime || 0;
    filters.forEach((filter, idx) => {
      const targetGain = enabled ? clampGain(currentGains[idx] ?? 0) : 0;
      filter.gain.setTargetAtTime(targetGain, now, 0.025);
    });
    const wet = enabled ? (clampDepth(currentDepth) / 100) * 0.42 : 0;
    const dry = enabled ? 1 - (clampDepth(currentDepth) / 100) * 0.14 : 1;
    wetGain.gain.setTargetAtTime(wet, now, 0.04);
    dryGain.gain.setTargetAtTime(dry, now, 0.04);
  };

  syncNodes();

  return {
    inputNode: inputGain,
    applyState(nextState = {}) {
      if (typeof nextState.enabled === 'boolean') enabled = nextState.enabled;
      if (Array.isArray(nextState.gains)) {
        currentGains = EQ_BANDS.map((_, i) => clampGain(nextState.gains[i] ?? 0));
      }
      if (nextState.spatialDepth !== undefined) {
        currentDepth = clampDepth(nextState.spatialDepth);
      }
      syncNodes();
    },
    dispose() {
      try {
        inputGain.disconnect();
        filters.forEach((f) => f.disconnect());
        compressor.disconnect();
        dryGain.disconnect();
        splitter.disconnect();
        delayL.disconnect();
        delayR.disconnect();
        merger.disconnect();
        convolver.disconnect();
        wetGain.disconnect();
      } catch {
        // Ignore teardown disconnects
      }
    },
  };
}
