/**
 * Doer OS - Firebase Cloud Functions API (doerweb.web.app)
 * Lightweight low-token multi-agent gateway backed by Firestore.
 * Deploy via: firebase deploy --only functions,hosting,firestore:rules
 * (Requires Blaze plan & `npm --prefix functions install` before deploying functions.)
 */
import express from 'express';
import cors from 'cors';
import admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const app = express();
app.use(cors({ origin: true }));
app.use(express.json({ limit: '1mb' }));

const SIMILARITY_THRESHOLD = 0.86;
const MAX_CACHE_ENTRIES = 120;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_LORA_THRESHOLD = 500;

const semanticCache = [];
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'how', 'i',
  'in', 'is', 'it', 'me', 'my', 'of', 'on', 'or', 'please', 'that', 'the',
  'this', 'to', 'what', 'when', 'where', 'who', 'why', 'with', 'you', 'your',
  'hai', 'hain', 'ka', 'ke', 'ki', 'ko', 'kya', 'mein', 'se', 'aur',
]);

function maskPII(text = '') {
  if (typeof text !== 'string') return '';
  return text
    .replace(/([?&](?:api_?key|token|access_token|secret|password|auth)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, '$1[REDACTED_TOKEN]')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,})\b/g, '[REDACTED_TOKEN]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_ID]')
    .replace(/\b\d{4}[\s-]\d{4}[\s-]\d{4}\b/g, '[REDACTED_ID]')
    .replace(/\b(?:\d[ -]*?){13,19}\b/g, (m) => (m.replace(/\D/g, '').length >= 13 ? '[REDACTED_CARD]' : m))
    .replace(/(?:\+\d{1,3}[\s.-]?)?\b\d{3,5}[\s.-]?\d{3,5}[\s.-]?\d{2,4}\b/g, (m) => {
      const len = m.replace(/\D/g, '').length;
      return len >= 10 && len <= 15 ? '[REDACTED_PHONE]' : m;
    })
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[REDACTED_IP]');
}

function estimateTokens(text = '') {
  const s = `${text}`.trim();
  return s ? Math.max(1, Math.ceil(s.length / 4)) : 0;
}

function normalizeText(text = '') {
  return `${text}`
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function similarity(a = '', b = '') {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  const toks = (s) => {
    const raw = s.split(' ').filter(Boolean);
    const filtered = raw.filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
    return filtered.length ? filtered : raw;
  };
  const tf = (arr) => {
    const m = new Map();
    arr.forEach((t) => m.set(t, (m.get(t) || 0) + 1));
    return m;
  };
  const tfa = tf(toks(na));
  const tfb = tf(toks(nb));
  let dot = 0;
  let ma = 0;
  let mb = 0;
  for (const [k, v] of tfa.entries()) {
    ma += v * v;
    if (tfb.has(k)) dot += v * tfb.get(k);
  }
  for (const v of tfb.values()) mb += v * v;
  return ma && mb ? dot / (Math.sqrt(ma) * Math.sqrt(mb)) : 0;
}

function rollingSummary(history = []) {
  if (!Array.isArray(history) || !history.length) return '';
  return history
    .filter((h) => h && typeof h.content === 'string' && h.content.trim())
    .slice(-3)
    .map((h) => `${h.role === 'assistant' ? 'Doer' : 'User'}: ${maskPII(h.content.trim()).slice(0, 140)}`)
    .join(' ');
}

function classifyTier(input = '') {
  const text = `${input}`.trim();
  if (/^(open|hide|show|toggle|play|pause|stop)\b/i.test(text) && text.length < 40) return 'simple';
  if (/\b(research|latest|news|compare|sources)\b/i.test(text)) return 'research';
  if (text.length > 180 || /\b(architect|code|debug|python|javascript|lora|pipeline|analyze)\b/i.test(text)) {
    return 'complex';
  }
  return 'simple';
}

async function retrieveTop2RagCorrections(query) {
  try {
    const snap = await db.collection('rag_corrections').orderBy('timestamp', 'desc').limit(40).get();
    const scored = [];
    snap.forEach((doc) => {
      const data = doc.data();
      const score = Math.max(similarity(query, data.query || ''), similarity(query, data.correction || '') * 0.9);
      if (score >= 0.18 && data.correction) {
        scored.push({ content: `${data.correction}`.slice(0, 360), score, verified: true });
      }
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 2);
  } catch {
    return [];
  }
}

async function updateHealthCounters({ interactionInc = 0, upInc = 0, downInc = 0, correctionInc = 0, cacheHit = null, tokensSaved = 0, memoryUpdatedAt = null }) {
  try {
    const ref = db.collection('system_health').doc('metrics');
    const inc = admin.firestore.FieldValue.increment;
    const patch = {
      updatedAt: new Date().toISOString(),
    };
    if (interactionInc) patch.totalLoggedInteractions = inc(interactionInc);
    if (upInc) patch.thumbsUp = inc(upInc);
    if (downInc) patch.thumbsDown = inc(downInc);
    if (correctionInc) patch.correctionsCount = inc(correctionInc);
    if (cacheHit === true) {
      patch.cacheHits = inc(1);
      patch.totalRequests = inc(1);
      if (tokensSaved > 0) patch.cacheTokensSaved = inc(tokensSaved);
    } else if (cacheHit === false) {
      patch.cacheMisses = inc(1);
      patch.totalRequests = inc(1);
      if (tokensSaved > 0) patch.pruningTokensSaved = inc(tokensSaved);
    }
    if (tokensSaved > 0) patch.estimatedTokensSaved = inc(tokensSaved);
    if (memoryUpdatedAt) patch.lastMemoryUpdateAt = memoryUpdatedAt;
    await ref.set(patch, { merge: true });
  } catch {
    // Non-blocking telemetry update
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'doerweb-functions' });
});

app.get('/api/admin-health', async (_req, res) => {
  try {
    const [metricsDoc, ragCountSnap] = await Promise.all([
      db.collection('system_health').doc('metrics').get(),
      db.collection('rag_corrections').count().get().catch(() => null),
    ]);
    const m = metricsDoc.exists ? metricsDoc.data() : {};
    const hits = Number(m.cacheHits || 0);
    const misses = Number(m.cacheMisses || 0);
    const lookups = hits + misses;
    const memoryCount = ragCountSnap ? ragCountSnap.data().count : Number(m.correctionsCount || 0);
    const loraSampleCount = Number(m.thumbsUp || 0) + Number(m.correctionsCount || 0);

    res.json({
      ok: true,
      timestamp: new Date().toISOString(),
      totalLoggedInteractions: Number(m.totalLoggedInteractions || 0),
      thumbsUp: Number(m.thumbsUp || 0),
      thumbsDown: Number(m.thumbsDown || 0),
      correctionsCount: Number(m.correctionsCount || 0),
      cacheHitRate: lookups > 0 ? Number(((hits / lookups) * 100).toFixed(1)) : 0,
      cacheHits: hits,
      cacheMisses: misses,
      cacheEntries: semanticCache.length,
      totalRequests: Number(m.totalRequests || lookups),
      estimatedTokensSaved: Number(m.estimatedTokensSaved || 0),
      cacheTokensSaved: Number(m.cacheTokensSaved || 0),
      pruningTokensSaved: Number(m.pruningTokensSaved || 0),
      memoryCount,
      correctionMemoryCount: memoryCount,
      lastMemoryUpdateAt: m.lastMemoryUpdateAt || null,
      lastLoraUpdateAt: m.lastLoraUpdateAt || null,
      activeLoraAdapter: m.activeLoraAdapter || 'base-model (no adapter promoted)',
      loraStatus: loraSampleCount >= DEFAULT_LORA_THRESHOLD ? 'ready_to_train' : 'collecting_samples',
      loraSampleCount,
      loraThreshold: DEFAULT_LORA_THRESHOLD,
      safety: {
        piiMaskingEnabled: true,
        rollbackReady: true,
        hasBackupAdapter: Boolean(m.backupAdapter),
        scaleMode: 'RAG + Semantic Cache + Feedback Logging',
      },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/assistant/chat', async (req, res) => {
  const { input = '', history = [], language = 'en-IN', mode = 'chat' } = req.body ?? {};
  const cleanInput = `${input}`.trim();
  if (!cleanInput) {
    res.status(400).json({ error: 'Input is required.' });
    return;
  }

  // 1. Semantic cache lookup
  const now = Date.now();
  for (let i = semanticCache.length - 1; i >= 0; i -= 1) {
    if (semanticCache[i].expiresAt <= now) semanticCache.splice(i, 1);
  }
  const cached = semanticCache.find((entry) => similarity(cleanInput, entry.query) >= SIMILARITY_THRESHOLD);
  if (cached) {
    const saved = cached.estimatedTokens || estimateTokens(cleanInput) + estimateTokens(cached.response.answer);
    void updateHealthCounters({ interactionInc: 1, cacheHit: true, tokensSaved: saved });
    res.json({
      ...cached.response,
      provider: 'semantic-cache',
      meta: { ...(cached.response.meta || {}), cacheHit: true, routeTier: 'cache_hit', tokensSaved: saved },
    });
    return;
  }

  // 2. Top-2 RAG memory + 3-sentence rolling summary
  const summary = rollingSummary(history);
  const top2 = await retrieveTop2RagCorrections(cleanInput);
  const baselineHistoryTokens = history.reduce((sum, h) => sum + estimateTokens(h?.content || ''), 0);
  const pruningSaved = Math.max(0, baselineHistoryTokens - estimateTokens(summary));
  const routeTier = classifyTier(cleanInput);

  const geminiKey = process.env.GEMINI_API_KEY || '';
  if (!geminiKey) {
    res.status(503).json({
      success: false,
      errorType: 'AI_PROVIDER_FAILURE',
      message: 'Configure GEMINI_API_KEY secret on Cloud Functions or enable backend API.',
    });
    return;
  }

  const promptParts = [];
  if (summary) promptParts.push(`[Summary]: ${summary}`);
  if (top2.length) promptParts.push(`[Memory]:\n${top2.map((m) => `- [Verified correction] ${m.content}`).join('\n')}`);
  promptParts.push(`[Query]: ${cleanInput}`);

  try {
    const model = process.env.GEMINI_CHAT_MODEL || 'gemini-2.5-flash';
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: `You are Doer inside Doer OS. Reply concisely in ${language} as JSON: {"answer":"...","insights":[],"followUps":[],"confidence":0.9}` }],
        },
        contents: [{ role: 'user', parts: [{ text: promptParts.join('\n') }] }],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 600 },
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.error?.message || `Gemini HTTP ${response.status}`);
    }
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.trim().replace(/^```[a-z]*\s*/i, '').replace(/```$/i, '').trim();
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = { answer: cleaned, confidence: 0.85, insights: [], followUps: [] };
    }
    const contextUsed = top2.map((m) => `[Correction] ${m.content}`);

    const contract = {
      contractVersion: 'doer.chat.v1',
      mode,
      provider: 'gemini',
      model,
      answer: `${parsed.answer || ''}`.trim(),
      result: `${parsed.answer || ''}`.trim(),
      confidence: Number(parsed.confidence ?? 0.9),
      insights: Array.isArray(parsed.insights) ? parsed.insights.slice(0, 4) : [],
      followUps: Array.isArray(parsed.followUps) ? parsed.followUps.slice(0, 3) : [],
      sources: [],
      meta: {
        routeTier,
        cacheHit: false,
        contextUsed,
        memoryHits: top2.length,
        pruningTokensSaved: pruningSaved,
        tokensSaved: pruningSaved,
      },
    };

    const estimated = estimateTokens(promptParts.join('\n')) + estimateTokens(contract.answer);
    semanticCache.push({
      query: maskPII(cleanInput),
      response: contract,
      estimatedTokens: estimated,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
    if (semanticCache.length > MAX_CACHE_ENTRIES) semanticCache.shift();

    void db.collection('interaction_logs').add({
      query: maskPII(cleanInput).slice(0, 1000),
      context_used: contextUsed,
      response: maskPII(contract.answer).slice(0, 4000),
      rating: null,
      correction: null,
      timestamp: new Date().toISOString(),
      routeTier,
      cacheHit: false,
      tokensSaved: pruningSaved,
    }).catch(() => {});
    void updateHealthCounters({ interactionInc: 1, cacheHit: false, tokensSaved: pruningSaved });

    res.json(contract);
  } catch (err) {
    res.status(503).json({ success: false, errorType: 'AI_PROVIDER_FAILURE', message: err.message });
  }
});

app.post('/api/assistant/feedback', async (req, res) => {
  const body = req.body ?? {};
  const timestamp = new Date().toISOString();
  const cleanQuery = maskPII(`${body.query || ''}`.trim()).slice(0, 1000);
  const cleanResponse = maskPII(`${body.response || ''}`.trim()).slice(0, 4000);
  const cleanCorrection = body.correction && `${body.correction}`.trim()
    ? maskPII(`${body.correction}`.trim()).slice(0, 4000)
    : null;
  const rating = ['up', 'down', 'neutral'].includes(body.rating) ? body.rating : cleanCorrection ? 'down' : null;
  const contextUsed = Array.isArray(body.context_used ?? body.contextUsed)
    ? (body.context_used ?? body.contextUsed).map((c) => maskPII(`${c}`.trim()).slice(0, 500)).filter(Boolean).slice(0, 5)
    : [];

  if (!cleanQuery || !cleanResponse) {
    res.status(400).json({ accepted: false, error: 'query and response are required.' });
    return;
  }

  try {
    await db.collection('interaction_logs').add({
      query: cleanQuery,
      context_used: contextUsed,
      response: cleanResponse,
      rating,
      correction: cleanCorrection,
      timestamp,
      routeTier: `${body.routeTier || 'chat'}`.slice(0, 40),
      cacheHit: Boolean(body.cacheHit),
      tokensSaved: Math.max(0, Math.min(100000, Math.round(Number(body.tokensSaved || 0)))),
    });

    let memoryIndexed = false;
    if (cleanCorrection) {
      await db.collection('rag_corrections').add({
        query: cleanQuery,
        correction: cleanCorrection,
        context_used: contextUsed,
        timestamp,
        source: 'user_correction',
      });
      memoryIndexed = true;

      for (let i = semanticCache.length - 1; i >= 0; i -= 1) {
        if (similarity(cleanQuery, semanticCache[i].query) >= 0.72) {
          semanticCache.splice(i, 1);
        }
      }
    }

    void updateHealthCounters({
      interactionInc: 1,
      upInc: rating === 'up' ? 1 : 0,
      downInc: rating === 'down' ? 1 : 0,
      correctionInc: cleanCorrection ? 1 : 0,
      memoryUpdatedAt: cleanCorrection ? timestamp : null,
    });

    res.status(202).json({ accepted: true, memoryIndexed, timestamp });
  } catch (err) {
    res.status(500).json({ accepted: false, error: err.message });
  }
});

export const api = onRequest({ region: 'asia-southeast1', cors: true }, app);
