/**
 * Offline Web Audio API procedural synthesizer for Doer OS ("Interstellar Synth Deck").
 * Generates zero-CORS, zero-network 432Hz / 528Hz binaural deep-space ambient pads
 * routed directly through BackgroundAudioProvider's shared AnalyserNode so spectrum bars,
 * planet aura ripples, and guide stars react to real audio frequencies.
 */

const PRESETS = {
  'synth-interstellar-432': {
    subFreq: 54,
    binauralLeft: 108,
    binauralRight: 110,
    harmonics: [
      { freq: 162, type: 'triangle', gain: 0.14, detune: -4 },
      { freq: 216, type: 'sine', gain: 0.16, detune: 2 },
      { freq: 324, type: 'triangle', gain: 0.075, detune: 5 },
      { freq: 432, type: 'sine', gain: 0.065, detune: -3, shimmer: true },
    ],
    lfoRate: 0.065,
    noiseGain: 0.032,
  },
  'synth-solar-wind': {
    subFreq: 66,
    binauralLeft: 132,
    binauralRight: 134.5,
    harmonics: [
      { freq: 198, type: 'triangle', gain: 0.13, detune: 3 },
      { freq: 264, type: 'sine', gain: 0.15, detune: -3 },
      { freq: 396, type: 'sine', gain: 0.08, detune: 6 },
      { freq: 528, type: 'triangle', gain: 0.06, detune: -5, shimmer: true },
    ],
    lfoRate: 0.085,
    noiseGain: 0.044,
  },
};

function createPinkBrownNoiseBuffer(ctx, seconds = 3) {
  const sampleRate = ctx.sampleRate || 44100;
  const length = sampleRate * seconds;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;

  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    lastOut = (lastOut + 0.025 * white) / 1.025;
    // Crossfade loop seam cleanly at edges
    const edgeFade =
      i < 2048
        ? i / 2048
        : i > length - 2048
          ? (length - i) / 2048
          : 1;
    data[i] = lastOut * 2.4 * edgeFade;
  }
  return buffer;
}

export function createInterstellarSynth() {
  let ctx = null;
  let destinationNode = null;
  let masterGain = null;
  let filterNode = null;
  let shimmerGain = null;
  let noiseGainNode = null;
  let activeNodes = [];
  let isRunning = false;
  let currentPresetId = 'synth-interstellar-432';
  let targetVolume = 0.6;
  let warmth = 64; // 0..100
  let resonance = 48; // 0..100

  function computeCutoff(w) {
    // Exponential feel from deep 190Hz velvet sub-pad up to 1550Hz bright nebula
    const norm = Math.max(0, Math.min(1, w / 100));
    return 190 * Math.pow(8.15, norm);
  }

  function computeQ(r) {
    const norm = Math.max(0, Math.min(1, r / 100));
    return 0.75 + norm * 6.4;
  }

  function computeShimmerLevel(r) {
    const norm = Math.max(0, Math.min(1, r / 100));
    return 0.45 + norm * 1.15;
  }

  function teardownGraph() {
    activeNodes.forEach((node) => {
      try {
        node.stop?.();
      } catch {
        // Ignore already-stopped oscillator
      }
      try {
        node.disconnect?.();
      } catch {
        // Ignore disconnect error
      }
    });
    activeNodes = [];
    filterNode = null;
    shimmerGain = null;
    noiseGainNode = null;
  }

  function buildGraph(presetId) {
    if (!ctx || !destinationNode) return;
    teardownGraph();

    const preset = PRESETS[presetId] || PRESETS['synth-interstellar-432'];
    const now = ctx.currentTime;

    if (!masterGain) {
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.connect(destinationNode);
    }

    filterNode = ctx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.setValueAtTime(computeCutoff(warmth), now);
    filterNode.Q.setValueAtTime(computeQ(resonance), now);
    filterNode.connect(masterGain);
    activeNodes.push(filterNode);

    // Slow breathing LFO on filter cutoff for organic cosmic drift
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(preset.lfoRate, now);
    lfoGain.gain.setValueAtTime(115, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filterNode.frequency);
    lfo.start(now);
    activeNodes.push(lfo, lfoGain);

    // Sub fundamental voice
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(preset.subFreq, now);
    subGain.gain.setValueAtTime(0.24, now);
    subOsc.connect(subGain);
    subGain.connect(filterNode);
    subOsc.start(now);
    activeNodes.push(subOsc, subGain);

    // Binaural left & right drone voices
    const makePannedVoice = (freq, panValue) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.2, now);

      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(panValue, now);
        osc.connect(gain);
        gain.connect(panner);
        panner.connect(filterNode);
        activeNodes.push(panner);
      } else {
        osc.connect(gain);
        gain.connect(filterNode);
      }
      osc.start(now);
      activeNodes.push(osc, gain);
    };

    makePannedVoice(preset.binauralLeft, -0.36);
    makePannedVoice(preset.binauralRight, 0.36);

    // Shimmer group gain controlled by Resonance
    shimmerGain = ctx.createGain();
    shimmerGain.gain.setValueAtTime(computeShimmerLevel(resonance), now);
    shimmerGain.connect(filterNode);
    activeNodes.push(shimmerGain);

    preset.harmonics.forEach((voice) => {
      const osc = ctx.createOscillator();
      const vGain = ctx.createGain();
      osc.type = voice.type;
      osc.frequency.setValueAtTime(voice.freq, now);
      if (voice.detune) {
        osc.detune.setValueAtTime(voice.detune, now);
      }
      vGain.gain.setValueAtTime(voice.gain, now);
      osc.connect(vGain);
      vGain.connect(voice.shimmer ? shimmerGain : filterNode);
      osc.start(now);
      activeNodes.push(osc, vGain);
    });

    // Soft filtered cosmic stardust wind
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = createPinkBrownNoiseBuffer(ctx, 3);
    noiseSource.loop = true;

    const noiseBand = ctx.createBiquadFilter();
    noiseBand.type = 'bandpass';
    noiseBand.frequency.setValueAtTime(340, now);
    noiseBand.Q.setValueAtTime(1.4, now);

    noiseGainNode = ctx.createGain();
    noiseGainNode.gain.setValueAtTime(
      preset.noiseGain * (0.65 + (resonance / 100) * 0.8),
      now,
    );

    noiseSource.connect(noiseBand);
    noiseBand.connect(noiseGainNode);
    noiseGainNode.connect(filterNode);
    noiseSource.start(now);
    activeNodes.push(noiseSource, noiseBand, noiseGainNode);
  }

  return {
    attach(audioContext, targetNode) {
      ctx = audioContext;
      destinationNode = targetNode || audioContext?.destination || null;
    },

    async start(presetId = currentPresetId) {
      if (!ctx) return false;
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // Browser may require direct gesture; ignore gracefully
        }
      }
      if (!isRunning || presetId !== currentPresetId) {
        currentPresetId = presetId;
        buildGraph(currentPresetId);
        isRunning = true;
      }
      if (masterGain && ctx) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(Math.max(0.0001, targetVolume * 0.42), now, 0.28);
      }
      return true;
    },

    stop() {
      if (!isRunning || !ctx || !masterGain) {
        isRunning = false;
        return;
      }
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.0001, now, 0.14);
      isRunning = false;
      window.setTimeout(() => {
        if (!isRunning) {
          teardownGraph();
        }
      }, 480);
    },

    setVolume(vol01) {
      targetVolume = Math.max(0, Math.min(1, vol01));
      if (isRunning && masterGain && ctx) {
        masterGain.gain.setTargetAtTime(
          Math.max(0.0001, targetVolume * 0.42),
          ctx.currentTime,
          0.08,
        );
      }
    },

    setWarmth(nextWarmth) {
      warmth = Math.max(0, Math.min(100, Number(nextWarmth) || 0));
      if (filterNode && ctx) {
        filterNode.frequency.setTargetAtTime(computeCutoff(warmth), ctx.currentTime, 0.1);
      }
    },

    setResonance(nextResonance) {
      resonance = Math.max(0, Math.min(100, Number(nextResonance) || 0));
      if (filterNode && ctx) {
        filterNode.Q.setTargetAtTime(computeQ(resonance), ctx.currentTime, 0.1);
      }
      if (shimmerGain && ctx) {
        shimmerGain.gain.setTargetAtTime(
          computeShimmerLevel(resonance),
          ctx.currentTime,
          0.12,
        );
      }
      if (noiseGainNode && ctx) {
        const preset = PRESETS[currentPresetId] || PRESETS['synth-interstellar-432'];
        noiseGainNode.gain.setTargetAtTime(
          preset.noiseGain * (0.65 + (resonance / 100) * 0.8),
          ctx.currentTime,
          0.12,
        );
      }
    },

    getParams() {
      return { warmth, resonance };
    },

    dispose() {
      isRunning = false;
      teardownGraph();
      try {
        masterGain?.disconnect?.();
      } catch {
        // Ignore
      }
      masterGain = null;
    },
  };
}
