/**
 * Doer OS - Qwen3-TTS Synthesis Router (/api/voice)
 * Supports:
 *  1. Self-hosted Qwen3-TTS endpoint (`QWEN_TTS_ENDPOINT`, e.g., Google Colab / local GPU server)
 *  2. Alibaba Cloud Model Studio DashScope API (`DASHSCOPE_API_KEY` or `QWEN_API_KEY`, model `qwen3-tts-flash`)
 *  3. Honest `browser-fallback` status when no Qwen3-TTS endpoint/key is configured yet.
 */

import { Router } from 'express';

const router = Router();

const SUPPORTED_QWEN_VOICES = [
  'Elias',
  'Eldric Sage',
  'Cherry',
  'Serena',
  'Ethan',
  'Vivian',
  'Chelsie',
  'Momo',
];

function cleanOptional(value) {
  const trimmed = `${value || ''}`.trim();
  if (!trimmed || /^(none|disabled|skip|n\/?a|unused|unset|placeholder|your-|replace|sk-xxx)/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

function getTtsConfig() {
  const rawEndpoint = cleanOptional(process.env.QWEN_TTS_ENDPOINT);
  const selfHosted = /^https?:\/\//i.test(rawEndpoint) ? rawEndpoint : '';
  const apiKey = cleanOptional(process.env.DASHSCOPE_API_KEY || process.env.QWEN_API_KEY);
  const hasKey = Boolean(apiKey && apiKey.length >= 12);
  const model = `${process.env.QWEN_TTS_MODEL || 'qwen3-tts-flash'}`.trim();
  const dashscopeUrl = `${
    process.env.DASHSCOPE_TTS_URL ||
    'https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation'
  }`.trim();

  const endpointMode = selfHosted
    ? 'self-hosted'
    : hasKey
      ? 'dashscope'
      : 'browser-fallback';

  return { selfHosted, apiKey: hasKey ? apiKey : '', model, dashscopeUrl, endpointMode };
}

router.get('/status', (_req, res) => {
  const cfg = getTtsConfig();
  res.json({
    ok: true,
    qwenConfigured: cfg.endpointMode !== 'browser-fallback',
    endpointMode: cfg.endpointMode,
    model: cfg.model,
    voices: SUPPORTED_QWEN_VOICES,
  });
});

router.post('/tts', async (req, res) => {
  const rawText = `${req.body?.text ?? ''}`.trim();
  const text = rawText.slice(0, 600);
  const requestedVoice = `${req.body?.qwenVoice ?? 'Elias'}`.trim();
  const qwenVoice = SUPPORTED_QWEN_VOICES.includes(requestedVoice) ? requestedVoice : 'Elias';
  const language = `${req.body?.language ?? 'English'}`.trim() || 'English';

  if (!text) {
    return res.status(400).json({ ok: false, message: 'Text is required for TTS.' });
  }

  const cfg = getTtsConfig();

  // Mode 1: Self-hosted / Colab Qwen3-TTS server
  if (cfg.endpointMode === 'self-hosted') {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 16000);
    try {
      const upstream = await fetch(cfg.selfHosted, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ text, speaker: qwenVoice, voice: qwenVoice, language }),
      });
      clearTimeout(timeoutId);
      if (!upstream.ok) {
        return res.status(200).json({
          ok: false,
          provider: 'browser-fallback',
          reason: `Self-hosted Qwen3-TTS returned HTTP ${upstream.status}.`,
        });
      }
      const ct = upstream.headers.get('content-type') || '';
      if (ct.includes('audio/')) {
        const arr = Buffer.from(await upstream.arrayBuffer());
        return res.json({
          ok: true,
          provider: 'qwen3-tts',
          voice: qwenVoice,
          audioBase64: arr.toString('base64'),
          mimeType: ct.split(';')[0] || 'audio/wav',
        });
      }
      const data = await upstream.json();
      if (data?.audioUrl || data?.audioBase64) {
        return res.json({
          ok: true,
          provider: 'qwen3-tts',
          voice: qwenVoice,
          audioUrl: data.audioUrl || null,
          audioBase64: data.audioBase64 || null,
          mimeType: data.mimeType || 'audio/wav',
        });
      }
    } catch (err) {
      clearTimeout(timeoutId);
      return res.status(200).json({
        ok: false,
        provider: 'browser-fallback',
        reason: err?.message || 'Could not reach self-hosted Qwen3-TTS endpoint.',
      });
    }
  }

  // Mode 2: Alibaba Cloud Model Studio DashScope Qwen3-TTS API (`qwen3-tts-flash`)
  if (cfg.endpointMode === 'dashscope') {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 14000);
    try {
      const upstream = await fetch(cfg.dashscopeUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: cfg.model,
          input: {
            text,
            voice: qwenVoice,
            language_type: language,
          },
        }),
      });
      clearTimeout(timeoutId);
      const payload = await upstream.json().catch(() => ({}));
      const audioUrl = payload?.output?.audio?.url || payload?.output?.audio_url || null;
      const audioData = payload?.output?.audio?.data || null;

      if (!upstream.ok || (!audioUrl && !audioData)) {
        return res.status(200).json({
          ok: false,
          provider: 'browser-fallback',
          reason:
            payload?.message ||
            `DashScope Qwen3-TTS returned HTTP ${upstream.status}. Falling back to tuned browser voice.`,
        });
      }

      return res.json({
        ok: true,
        provider: 'qwen3-tts',
        model: cfg.model,
        voice: qwenVoice,
        audioUrl,
        audioBase64: audioData,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      clearTimeout(timeoutId);
      return res.status(200).json({
        ok: false,
        provider: 'browser-fallback',
        reason: err?.message || 'DashScope Qwen3-TTS request failed.',
      });
    }
  }

  // Mode 3: Unconfigured -> honest browser voice fallback
  return res.status(200).json({
    ok: false,
    provider: 'browser-fallback',
    reason:
      'Add DASHSCOPE_API_KEY (or QWEN_API_KEY / QWEN_TTS_ENDPOINT) in DOER_OS/.env to activate Qwen3-TTS neural voices.',
  });
});

export default router;
