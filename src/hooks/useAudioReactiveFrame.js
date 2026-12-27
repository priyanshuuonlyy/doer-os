/**
 * Doer OS - Zero-Rerender 60fps Audio Reactivity Engine
 * Reads real FFT bins from WebAudio AnalyserNode (Synth / MP3) or synthesizes
 * smooth musical BPM-locked envelopes for cross-origin YouTube streams.
 * Writes normalized CSS custom properties directly onto a target DOM ref
 * (--react-bass, --react-mid, --react-treble, --react-energy, --react-beat,
 *  --react-bar-1 .. --react-bar-4) so the entire main view reacts with ZERO React re-renders.
 */

import { useEffect, useRef } from 'react';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function useAudioReactiveFrame({
  targetRef,
  analyserNode = null,
  activeSource = 'synth',
  isPlaying = false,
  bpm = 96,
  seedKey = 'orbit',
}) {
  const reactiveRef = useRef({
    bass: 0,
    mid: 0,
    treble: 0,
    energy: 0,
    beat: 0,
    phase: 0,
    spectrum: new Float32Array(24),
  });

  const stateRef = useRef({ analyserNode, activeSource, isPlaying, bpm, seedKey });
  stateRef.current = { analyserNode, activeSource, isPlaying, bpm, seedKey };

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    let rafId = 0;
    let lastTime = performance.now();
    let fftBuf = null;
    let seedHash = 0;

    const recomputeSeed = (str) => {
      let h = 2166136261;
      const s = String(str || 'orbit');
      for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      seedHash = (h >>> 0) % 997;
    };

    recomputeSeed(stateRef.current.seedKey);

    const setCssVars = (el, r) => {
      if (!el || !el.style) return;
      el.style.setProperty('--react-bass', r.bass.toFixed(3));
      el.style.setProperty('--react-mid', r.mid.toFixed(3));
      el.style.setProperty('--react-treble', r.treble.toFixed(3));
      el.style.setProperty('--react-energy', r.energy.toFixed(3));
      el.style.setProperty('--react-beat', r.beat.toFixed(3));
      el.style.setProperty('--react-bar-1', clamp01(0.28 + r.bass * 0.72).toFixed(3));
      el.style.setProperty('--react-bar-2', clamp01(0.32 + r.mid * 0.68).toFixed(3));
      el.style.setProperty('--react-bar-3', clamp01(0.25 + r.treble * 0.75).toFixed(3));
      el.style.setProperty('--react-bar-4', clamp01(0.3 + r.energy * 0.7).toFixed(3));
    };

    let lastSeed = stateRef.current.seedKey;

    const tick = (now) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const s = stateRef.current;
      if (s.seedKey !== lastSeed) {
        lastSeed = s.seedKey;
        recomputeSeed(lastSeed);
      }

      const r = reactiveRef.current;
      const safeBpm = Math.min(180, Math.max(54, Number(s.bpm) || 96));
      const beatOmega = (safeBpm / 60) * Math.PI * 2;
      r.phase += dt * (s.isPlaying ? beatOmega : 0.45);

      let tBass = 0;
      let tMid = 0;
      let tTreble = 0;
      let tBeat = 0;
      let usedFft = false;

      if (
        s.isPlaying &&
        s.activeSource !== 'youtube' &&
        s.analyserNode &&
        typeof s.analyserNode.getByteFrequencyData === 'function' &&
        s.analyserNode.frequencyBinCount > 0
      ) {
        try {
          const bins = s.analyserNode.frequencyBinCount;
          if (!fftBuf || fftBuf.length !== bins) fftBuf = new Uint8Array(bins);
          s.analyserNode.getByteFrequencyData(fftBuf);

          const bassEnd = Math.max(4, Math.floor(bins * 0.14));
          const midEnd = Math.max(bassEnd + 4, Math.floor(bins * 0.48));
          const hiEnd = Math.max(midEnd + 4, Math.floor(bins * 0.85));

          let sumB = 0;
          let sumM = 0;
          let sumH = 0;
          for (let i = 0; i < bassEnd; i += 1) sumB += fftBuf[i];
          for (let i = bassEnd; i < midEnd; i += 1) sumM += fftBuf[i];
          for (let i = midEnd; i < hiEnd; i += 1) sumH += fftBuf[i];

          tBass = clamp01(sumB / (bassEnd * 255) * 1.25);
          const rawMid = clamp01(sumM / ((midEnd - bassEnd) * 255) * 1.35);
          const rawHi = clamp01(sumH / ((hiEnd - midEnd) * 255) * 1.5);
          // Blend gentle harmonic motion when drone/binaural synth pads keep mid/high FFT bins near zero
          tMid = Math.max(rawMid, clamp01(0.18 + (0.5 + 0.5 * Math.sin(r.phase * 1.35)) * 0.34));
          tTreble = Math.max(rawHi, clamp01(0.14 + (0.5 + 0.5 * Math.cos(r.phase * 2.1)) * 0.28));
          tBeat = clamp01(Math.pow(tBass, 1.45) * 1.15);

          if (tBass + tMid + tTreble > 0.02) {
            usedFft = true;
            for (let k = 0; k < r.spectrum.length; k += 1) {
              const idx = Math.min(bins - 1, Math.floor((k / r.spectrum.length) * hiEnd));
              r.spectrum[k] = fftBuf[idx] / 255;
            }
          }
        } catch {
          usedFft = false;
        }
      }

      if (!usedFft) {
        if (s.isPlaying) {
          const p = r.phase;
          const sp = seedHash * 0.017;
          const kick = Math.pow(0.5 + 0.5 * Math.sin(p), 4);
          const offKick = Math.pow(0.5 + 0.5 * Math.sin(p * 0.5 + 1.2 + sp), 3);
          tBass = clamp01(0.24 + kick * 0.62 + offKick * 0.14);
          tMid = clamp01(0.26 + (0.5 + 0.5 * Math.sin(p * 1.5 + sp)) * 0.42 + kick * 0.18);
          tTreble = clamp01(
            0.2 +
              (0.5 + 0.5 * Math.cos(p * 2.5 - sp * 1.3)) * 0.38 +
              (0.5 + 0.5 * Math.sin(p * 3.7)) * 0.24,
          );
          tBeat = clamp01(kick * 0.95);
          for (let k = 0; k < r.spectrum.length; k += 1) {
            const u = k / (r.spectrum.length - 1);
            const env = Math.sin(Math.PI * u);
            const wave = 0.5 + 0.5 * Math.sin(p * (1 + u * 2.2) + k * 0.62 + sp);
            r.spectrum[k] = clamp01((0.18 + kick * (1 - u) * 0.5 + wave * 0.42) * (0.45 + env * 0.55));
          }
        } else {
          // Gentle ambient cosmic idle breath while paused
          const p = r.phase;
          tBass = 0.08 + 0.04 * (0.5 + 0.5 * Math.sin(p));
          tMid = 0.09 + 0.04 * (0.5 + 0.5 * Math.sin(p + 1.1));
          tTreble = 0.07 + 0.03 * (0.5 + 0.5 * Math.cos(p + 0.5));
          tBeat = 0.04;
          for (let k = 0; k < r.spectrum.length; k += 1) {
            r.spectrum[k] = 0.08 + 0.04 * (0.5 + 0.5 * Math.sin(p + k * 0.5));
          }
        }
      }

      const tEnergy = clamp01(tBass * 0.48 + tMid * 0.34 + tTreble * 0.18);
      const attack = s.isPlaying ? 1 - Math.exp(-16 * dt) : 1 - Math.exp(-5 * dt);
      const release = 1 - Math.exp(-6.5 * dt);

      r.bass += (tBass - r.bass) * (tBass > r.bass ? attack : release);
      r.mid += (tMid - r.mid) * (tMid > r.mid ? attack : release);
      r.treble += (tTreble - r.treble) * (tTreble > r.treble ? attack : release);
      r.energy += (tEnergy - r.energy) * (tEnergy > r.energy ? attack : release);
      r.beat += (tBeat - r.beat) * (tBeat > r.beat ? attack : release);

      setCssVars(targetRef?.current, r);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [targetRef]);

  return reactiveRef;
}

export default useAudioReactiveFrame;
