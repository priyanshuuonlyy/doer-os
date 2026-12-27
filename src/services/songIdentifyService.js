/**
 * Doer OS - Open-Source Shazam-Style Audio Identification Client
 * Captures a short 6-second microphone snippet as clean 16 kHz mono PCM WAV
 * (zero ffmpeg needed for backend shazamio-core!) and posts it to
 * POST /api/media/identify. Never fabricates matches.
 */

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio clip.'));
    reader.readAsDataURL(blob);
  });
}

function downsampleTo16k(floatChunks, inputRate, targetRate = 16000) {
  const totalLen = floatChunks.reduce((acc, arr) => acc + arr.length, 0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const chunk of floatChunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  if (!inputRate || inputRate <= targetRate) {
    return { samples: merged, sampleRate: inputRate || targetRate };
  }
  const ratio = inputRate / targetRate;
  const outLen = Math.max(1, Math.floor(merged.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(merged.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += merged[j];
      count += 1;
    }
    out[i] = count > 0 ? sum / count : merged[start];
  }
  return { samples: out, sampleRate: targetRate };
}

function encodeWavBlob(samples, sampleRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(off + i, str.charCodeAt(i));
    }
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  let pos = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    pos += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export async function recordAudioSnippet({
  durationMs = 6000,
  onTick,
  signal,
} = {}) {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    throw new Error('Microphone audio capture is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error('WebAudio API is required to record WAV audio for recognition.');
  }

  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }

  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const silentGain = ctx.createGain();
  silentGain.gain.value = 0;

  const chunks = [];
  const start = Date.now();
  let timerId = null;
  let tickId = null;

  const cleanup = () => {
    if (timerId) clearTimeout(timerId);
    if (tickId) clearInterval(tickId);
    try { processor.disconnect(); } catch {}
    try { source.disconnect(); } catch {}
    try { silentGain.disconnect(); } catch {}
    try { ctx.close?.(); } catch {}
    stream.getTracks().forEach((track) => {
      try { track.stop(); } catch {}
    });
  };

  return new Promise((resolve, reject) => {
    let settled = false;

    const finishAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException('Audio recognition cancelled.', 'AbortError'));
    };

    if (signal) {
      if (signal.aborted) {
        finishAbort();
        return;
      }
      signal.addEventListener('abort', finishAbort, { once: true });
    }

    processor.onaudioprocess = (ev) => {
      if (settled) return;
      const input = ev.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(input));
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);

    onTick?.(Math.ceil(durationMs / 1000));
    tickId = setInterval(() => {
      const remainingMs = Math.max(0, durationMs - (Date.now() - start));
      onTick?.(Math.ceil(remainingMs / 1000));
    }, 250);

    timerId = setTimeout(async () => {
      if (settled) return;
      settled = true;
      const sampleRate = ctx.sampleRate || 44100;
      cleanup();
      try {
        if (!chunks.length) {
          reject(new Error('No audio was captured. Hold closer to the speaker and retry.'));
          return;
        }
        const { samples, sampleRate: outRate } = downsampleTo16k(chunks, sampleRate, 16000);
        const blob = encodeWavBlob(samples, outRate);
        const base64 = await blobToBase64(blob);
        resolve({
          blob,
          base64,
          mimeType: 'audio/wav',
        });
      } catch (err) {
        reject(err);
      }
    }, durationMs);
  });
}

export async function identifySongFromAudio({ base64, mimeType = 'audio/wav' }) {
  const apiBase = import.meta.env?.VITE_API_BASE_URL || '';
  const response = await fetch(`${apiBase}/api/media/identify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ audioBase64: base64, mimeType }),
  });

  const contentType = response.headers?.get?.('content-type') || '';
  if (!contentType.includes('application/json')) {
    return {
      ok: false,
      provider: 'offline',
      message: 'Local Doer API is offline. Start npm run api or use the Mic voice search.',
    };
  }

  const data = await response.json();
  if (!response.ok) {
    return {
      ok: false,
      provider: data?.provider || 'error',
      message: data?.message || data?.error || 'Could not identify audio clip.',
    };
  }
  return data;
}
