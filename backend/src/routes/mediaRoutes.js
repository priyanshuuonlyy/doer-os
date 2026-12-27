import express, { Router } from 'express';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import {
  buildSmartPlaylist,
  getRelatedTracks,
  searchMediaTracks,
} from '../services/mediaSearchService.js';
import { searchEmbeddableYouTube } from '../connectors/youtubeConnector.js';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SHAZAMIO_SCRIPT_PATH = path.resolve(__dirname, '../../scripts/identify_song_shazamio.py');

const router = Router();
const identifyJsonParser = express.json({ limit: '2mb' });

async function runShazamioIdentify(buffer, ext = 'wav') {
  const safeExt = ['wav', 'mp3', 'ogg', 'm4a', 'mp4', 'webm'].includes(ext) ? ext : 'wav';
  const tmpFile = path.join(os.tmpdir(), `doer-id-${crypto.randomBytes(8).toString('hex')}.${safeExt}`);
  await fs.writeFile(tmpFile, buffer);
  try {
    const pyBin = process.env.PYTHON_BIN || 'python';
    const { stdout } = await execFileAsync(pyBin, [SHAZAMIO_SCRIPT_PATH, tmpFile], {
      timeout: 20000,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
    });
    const lastLine = `${stdout || ''}`.trim().split(/\r?\n/).filter(Boolean).pop() || '';
    if (!lastLine) {
      return { ok: false, provider: 'shazamio', message: 'Empty output from shazamio helper.' };
    }
    return JSON.parse(lastLine);
  } finally {
    await fs.unlink(tmpFile).catch(() => {});
  }
}

async function runGeminiAudioIdentify(buffer, mimeType = 'audio/wav') {
  const apiKey = `${process.env.GEMINI_API_KEY || ''}`.trim();
  if (!apiKey || apiKey.length < 16) return null;

  const model = `${process.env.GEMINI_AUDIO_MODEL || 'gemini-2.5-flash'}`.trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = [
    'Listen carefully to this short microphone audio clip.',
    'The user may be playing a song, singing lyrics, whistling, or humming a melody.',
    'Return ONLY strict JSON with these keys:',
    '{"matched": boolean, "title": string, "artist": string, "lyricsSnippet": string, "confidence": "high"|"medium"|"low", "note": string}',
    'Rules:',
    '- Set matched=true ONLY if you genuinely recognize a real song or clear sung lyrics (confidence high or medium).',
    '- If the clip is silence, background noise, a pure test tone, speech unrelated to a song, or you are unsure, set matched=false with empty title/artist.',
    '- Never guess randomly.',
  ].join('\n');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 16000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: mimeType || 'audio/wav',
                  data: buffer.toString('base64'),
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      let detail = `Gemini audio fallback returned HTTP ${res.status}.`;
      if (res.status === 403) {
        detail =
          'Gemini audio fallback blocked (403 PERMISSION_DENIED on generativelanguage.googleapis.com). Create a free key at aistudio.google.com/apikey or enable Generative Language API on your existing key in DOER_OS/.env.';
      }
      return {
        ok: false,
        provider: 'gemini-audio',
        message: detail,
      };
    }

    const payload = await res.json();
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      const m = text.match(/\{[\s\S]*\}/);
      if (m) parsed = JSON.parse(m[0]);
    }

    if (!parsed?.matched || !`${parsed.title || ''}`.trim()) {
      return {
        ok: false,
        provider: 'gemini-audio',
        message:
          parsed?.note ||
          'No song match heard from audio or humming. Try humming clearly for 6 seconds or sing a few words.',
      };
    }

    return {
      ok: true,
      provider: 'gemini-audio',
      match: {
        title: `${parsed.title}`.trim(),
        artist: `${parsed.artist || ''}`.trim(),
        album: 'Gemini Audio Match',
        lyricsSnippet: `${parsed.lyricsSnippet || ''}`.trim(),
        confidence: parsed.confidence || 'medium',
        coverUrl: '',
      },
    };
  } catch (err) {
    clearTimeout(timeoutId);
    return {
      ok: false,
      provider: 'gemini-audio',
      message: err?.message || 'Gemini audio fallback failed.',
    };
  }
}

async function attachEmbeddableYouTube(match) {
  const query = `${match.title} ${match.artist || ''}`.trim();
  let track = null;
  try {
    const ytRes = await searchEmbeddableYouTube(query, { maxResults: 3 });
    const first = Array.isArray(ytRes?.items) ? ytRes.items[0] : null;
    if (first?.id) {
      track = {
        ...first,
        title: match.title || first.title,
        artist: match.artist || first.channelTitle || 'Identified Track',
        album: match.album || 'Audio Match',
        coverUrl: match.coverUrl || first.thumbnail,
        thumbnail: match.coverUrl || first.thumbnail,
      };
    }
  } catch {
    // Return recognized metadata cleanly even if YouTube search fails
  }
  return { query, track };
}

router.get('/related', async (req, res) => {
  const videoId = `${req.query?.videoId ?? ''}`.trim();
  const genre = `${req.query?.genre ?? 'Study'}`.trim();
  const seedTitle = `${req.query?.seedTitle ?? ''}`.trim();

  try {
    const payload = await getRelatedTracks(videoId, genre, seedTitle);
    res.json(payload);
  } catch (error) {
    res.status(502).json({
      error: error.message ?? 'Related tracks fetch failed.',
    });
  }
});

router.post('/smart-playlist', async (req, res) => {
  try {
    const payload = await buildSmartPlaylist(req.body ?? {});
    res.json(payload);
  } catch (error) {
    res.status(502).json({
      error: error.message ?? 'Smart playlist generation failed.',
    });
  }
});

router.post('/search', async (req, res) => {
  const query = `${req.body?.query ?? ''}`.trim();
  const mode = `${req.body?.mode ?? 'music'}`.trim();

  try {
    const payload = await searchMediaTracks(query, mode);
    res.json(payload);
  } catch (error) {
    res.status(502).json({
      error: error.message ?? 'Media search failed.',
    });
  }
});

/**
 * Shazam-style audio fingerprinting endpoint.
 * - Uses AudD Music Recognition API when AUDD_API_TOKEN is set in .env.
 * - Otherwise uses open-source local `shazamio` (Python, zero API key required!).
 * Resolves any matched song to an embeddable YouTube track. Never fabricates matches.
 */
router.post('/identify', identifyJsonParser, async (req, res) => {
  const audioBase64 = `${req.body?.audioBase64 ?? ''}`.trim();
  const mimeType = `${req.body?.mimeType ?? 'audio/wav'}`.trim();

  if (!audioBase64 || audioBase64.length < 128) {
    return res.status(400).json({
      ok: false,
      provider: 'validation',
      message: 'Audio sample is empty or too short. Hold closer to the music and retry.',
    });
  }

  const buffer = Buffer.from(audioBase64, 'base64');
  const ext = mimeType.includes('wav')
    ? 'wav'
    : mimeType.includes('mp4')
      ? 'mp4'
      : mimeType.includes('ogg')
        ? 'ogg'
        : mimeType.includes('mpeg')
          ? 'mp3'
          : 'webm';

  const rawAuddToken = `${process.env.AUDD_API_TOKEN || ''}`.trim();
  const auddToken = /^(none|disabled|skip|n\/?a|unused|unset|placeholder)$/i.test(rawAuddToken)
    ? ''
    : rawAuddToken;
  if (!auddToken) {
    try {
      const shazResult = await runShazamioIdentify(buffer, ext);
      if (shazResult?.ok && shazResult?.match?.title) {
        const { query, track } = await attachEmbeddableYouTube(shazResult.match);
        return res.json({
          ok: true,
          provider: 'shazamio',
          match: shazResult.match,
          track,
          query,
        });
      }

      // Experimental humming / sung-lyrics fallback via Gemini 2.5 Flash (uses existing GEMINI_API_KEY)
      const geminiResult = await runGeminiAudioIdentify(buffer, mimeType);
      if (geminiResult?.ok && geminiResult?.match?.title) {
        const { query, track } = await attachEmbeddableYouTube(geminiResult.match);
        return res.json({
          ok: true,
          provider: 'gemini-audio',
          match: geminiResult.match,
          track,
          query,
        });
      }

      return res.status(200).json({
        ok: false,
        provider: geminiResult?.provider || 'shazamio',
        message:
          geminiResult?.message ||
          shazResult?.message ||
          'No exact song match heard. Try humming clearly or singing a few words.',
      });
    } catch (error) {
      return res.status(502).json({
        ok: false,
        provider: 'shazamio',
        message: error?.message || 'Local shazamio recognition failed.',
      });
    }
  }

  try {
    const form = new FormData();
    form.append('api_token', auddToken);
    form.append('return', 'apple_music,spotify');
    form.append('file', new Blob([buffer], { type: mimeType || 'audio/wav' }), `clip.${ext}`);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 14000);
    const auddRes = await fetch('https://api.audd.io/', {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const auddData = await auddRes.json();
    if (auddData?.status === 'error') {
      return res.status(502).json({
        ok: false,
        provider: 'audd',
        message: auddData?.error?.error_message || 'Audio recognition API returned an error.',
      });
    }

    const rawMatch = auddData?.result;
    if (!rawMatch?.title) {
      return res.status(200).json({
        ok: false,
        provider: 'audd',
        message: 'No exact song match heard. Try again closer to the speaker or speak the title.',
      });
    }

    const match = {
      title: rawMatch.title,
      artist: rawMatch.artist || '',
      album: rawMatch.album || '',
      releaseDate: rawMatch.release_date || '',
      coverUrl:
        rawMatch.spotify?.album?.images?.[0]?.url ||
        rawMatch.apple_music?.artwork?.url?.replace('{w}x{h}', '600x600') ||
        '',
    };
    const { query, track } = await attachEmbeddableYouTube(match);

    return res.json({
      ok: true,
      provider: 'audd',
      match,
      track,
      query,
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      provider: 'audd',
      message: error?.message || 'Audio identification request failed.',
    });
  }
});

export default router;
