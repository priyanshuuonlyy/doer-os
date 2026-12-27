/**
 * Doer OS - Client-side Feedback, Live RAG Buffer & Admin Health Telemetry
 * Keeps interaction logs anonymized (PII-masked), syncs asynchronously to
 * backend /api/assistant/feedback and Firestore (when signed in), and maintains
 * a local JSONL-compatible buffer so doerweb.web.app works offline too.
 */
import { addDoc, collection } from 'firebase/firestore';
import { auth as firebaseAuth, firestore } from '../firebase.js';
import { hasBackendApi } from './apiAvailability.js';

const FEEDBACK_BUFFER_KEY = 'doer_feedback_buffer';
const LOCAL_RAG_KEY = 'doer_local_rag_memory';
const HEALTH_METRICS_KEY = 'doer_health_metrics';
const NOTEBOOK_CONFIG_KEY = 'doer_notebook_model_config';
const MAX_LOCAL_ITEMS = 250;
const DEFAULT_LORA_THRESHOLD = 500;
const DEFAULT_COLAB_URL = 'https://colab.research.google.com/drive/1wjSKoI2teJ4nWgv8SvPCmF3oGkMyP1Iv';
const DEFAULT_DRIVE_HUB_URL = 'https://drive.google.com/drive/folders/1ih6SsCU2kKU23hyEPI-moNrfvYLhLipB';

function resolveApiBaseUrl() {
  try {
    const raw = (import.meta.env?.VITE_API_BASE_URL || '').trim();
    if (!raw) return '';
    if (import.meta.env?.PROD) {
      const parsed = new URL(raw);
      if (['localhost', '127.0.0.1', '::1'].includes(parsed.hostname)) {
        return '';
      }
    }
    return raw.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function maskClientPII(text = '') {
  if (typeof text !== 'string') return '';
  let out = text;
  out = out.replace(/([?&](?:api_?key|token|access_token|secret|password|auth)=)[^&\s]+/gi, '$1[REDACTED]');
  out = out.replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, '$1[REDACTED_TOKEN]');
  out = out.replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{16,})\b/g, '[REDACTED_TOKEN]');
  out = out.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]');
  out = out.replace(/\b(?:\d[ -]*?){13,19}\b/g, (m) => {
    const digits = m.replace(/\D/g, '');
    return digits.length >= 13 && digits.length <= 19 ? '[REDACTED_CARD]' : m;
  });
  out = out.replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_ID]');
  out = out.replace(/\b\d{4}[\s-]\d{4}[\s-]\d{4}\b/g, '[REDACTED_ID]');
  out = out.replace(/(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\b\d{3,5}[\s.-]?\d{3,5}[\s.-]?\d{2,4}\b/g, (m) => {
    const digits = m.replace(/\D/g, '');
    return digits.length >= 10 && digits.length <= 15 ? '[REDACTED_PHONE]' : m;
  });
  out = out.replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, (m) => {
    const octets = m.split('.').map(Number);
    return octets.every((n) => n >= 0 && n <= 255) ? '[REDACTED_IP]' : m;
  });
  return out;
}

function readJsonStorage(key, fallback) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function createDefaultHealthMetrics() {
  return {
    totalLoggedInteractions: 0,
    thumbsUp: 0,
    thumbsDown: 0,
    correctionsCount: 0,
    totalRequests: 0,
    cacheHits: 0,
    cacheMisses: 0,
    cacheTokensSaved: 0,
    pruningTokensSaved: 0,
    estimatedTokensSaved: 0,
    memoryCount: 0,
    lastMemoryUpdateAt: null,
    lastLoraUpdateAt: null,
    tierCounts: {
      system_action: 0,
      cache_hit: 0,
      simple: 0,
      complex: 0,
      research: 0,
    },
  };
}

export function recordLocalHealthEvent({
  cacheHit = false,
  tokensSaved = 0,
  routeTier = 'chat',
  memoryCount = null,
  memoryUpdatedAt = null,
} = {}) {
  const current = { ...createDefaultHealthMetrics(), ...readJsonStorage(HEALTH_METRICS_KEY, {}) };
  const tierCounts = { ...createDefaultHealthMetrics().tierCounts, ...(current.tierCounts || {}) };
  const safeSaved = Math.max(0, Math.round(Number(tokensSaved || 0)));

  current.totalRequests += 1;
  current.totalLoggedInteractions += 1;
  if (cacheHit) {
    current.cacheHits += 1;
    current.cacheTokensSaved += safeSaved;
  } else {
    current.cacheMisses += 1;
    current.pruningTokensSaved += safeSaved;
  }
  current.estimatedTokensSaved += safeSaved;

  if (routeTier && Object.prototype.hasOwnProperty.call(tierCounts, routeTier)) {
    tierCounts[routeTier] += 1;
  }
  current.tierCounts = tierCounts;

  if (typeof memoryCount === 'number' && memoryCount > current.memoryCount) {
    current.memoryCount = memoryCount;
  }
  if (memoryUpdatedAt) {
    current.lastMemoryUpdateAt = memoryUpdatedAt;
  }

  writeJsonStorage(HEALTH_METRICS_KEY, current);
}

function appendLocalFeedback(entry) {
  const buffer = readJsonStorage(FEEDBACK_BUFFER_KEY, []);
  const next = Array.isArray(buffer) ? [...buffer, entry].slice(-MAX_LOCAL_ITEMS) : [entry];
  writeJsonStorage(FEEDBACK_BUFFER_KEY, next);

  const metrics = { ...createDefaultHealthMetrics(), ...readJsonStorage(HEALTH_METRICS_KEY, {}) };
  metrics.totalLoggedInteractions += 1;
  if (entry.rating === 'up') metrics.thumbsUp += 1;
  if (entry.rating === 'down') metrics.thumbsDown += 1;

  if (entry.correction) {
    metrics.correctionsCount += 1;
    const ragList = readJsonStorage(LOCAL_RAG_KEY, []);
    const nextRag = [
      ...(Array.isArray(ragList) ? ragList : []),
      {
        query: entry.query,
        content: entry.correction,
        source: 'user_correction',
        timestamp: entry.timestamp,
      },
    ].slice(-MAX_LOCAL_ITEMS);
    writeJsonStorage(LOCAL_RAG_KEY, nextRag);
    metrics.memoryCount = nextRag.length;
    metrics.lastMemoryUpdateAt = entry.timestamp;
  }

  writeJsonStorage(HEALTH_METRICS_KEY, metrics);
}

export async function submitAssistantFeedback({
  query = '',
  contextUsed = [],
  response = '',
  rating = null,
  correction = null,
  routeTier = 'chat',
  cacheHit = false,
  tokensSaved = 0,
} = {}) {
  const timestamp = new Date().toISOString();
  const cleanContext = Array.isArray(contextUsed)
    ? contextUsed.map((c) => maskClientPII(`${c}`.trim()).slice(0, 400)).filter(Boolean).slice(0, 5)
    : [];
  const cleanCorrection =
    correction && `${correction}`.trim() ? maskClientPII(`${correction}`.trim()).slice(0, 4000) : null;
  const safeRating =
    rating === 'up' || rating === 'down' || rating === 'neutral'
      ? rating
      : cleanCorrection
        ? 'down'
        : null;

  // Strictly anonymized payload (no userId, email, or name)
  const payload = {
    query: maskClientPII(`${query}`.trim()).slice(0, 1000),
    context_used: cleanContext,
    response: maskClientPII(`${response}`.trim()).slice(0, 4000),
    rating: safeRating,
    correction: cleanCorrection,
    timestamp,
    routeTier: `${routeTier || 'chat'}`.slice(0, 40),
    cacheHit: Boolean(cacheHit),
    tokensSaved: Math.max(0, Math.min(100000, Math.round(Number(tokensSaved || 0)))),
  };

  if (!payload.query && !payload.response) {
    return { accepted: false, error: 'Missing query/response' };
  }

  appendLocalFeedback(payload);

  let backendSynced = false;
  let memoryIndexed = Boolean(cleanCorrection);
  let firestoreSynced = false;

  const apiBase = resolveApiBaseUrl();
  const backendPromise = hasBackendApi(apiBase)
    ? fetch(`${apiBase}/api/assistant/feedback`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then(async (res) => {
          const ct = res.headers?.get?.('content-type') || '';
          if (res.ok && (!ct || ct.includes('application/json'))) {
            const data = await res.json().catch(() => ({}));
            backendSynced = true;
            if (typeof data.memoryIndexed === 'boolean') {
              memoryIndexed = data.memoryIndexed || Boolean(cleanCorrection);
            }
          }
        })
        .catch(() => {
          // Backend offline or static hosting mode; local buffer & Firestore still keep feedback
        })
    : Promise.resolve();

  let firestorePromise = Promise.resolve();
  if (firestore && firebaseAuth?.currentUser) {
    firestorePromise = (async () => {
      try {
        if (payload.query && payload.response) {
          await addDoc(collection(firestore, 'interaction_logs'), payload);
        }
        if (cleanCorrection && payload.query) {
          await addDoc(collection(firestore, 'rag_corrections'), {
            query: payload.query,
            correction: cleanCorrection,
            context_used: cleanContext,
            timestamp,
            source: 'user_correction',
          });
        }
        firestoreSynced = true;
      } catch {
        // Ignore rule/network issues gracefully so UI stays responsive
      }
    })();
  }

  await Promise.allSettled([backendPromise, firestorePromise]);

  return {
    accepted: true,
    memoryIndexed,
    backendSynced,
    firestoreSynced,
    timestamp,
  };
}

export async function fetchAdminHealthMetrics() {
  const localMetrics = {
    ...createDefaultHealthMetrics(),
    ...readJsonStorage(HEALTH_METRICS_KEY, {}),
  };
  const localRag = readJsonStorage(LOCAL_RAG_KEY, []);
  const localBuffer = readJsonStorage(FEEDBACK_BUFFER_KEY, []);
  const importedNotebookCfg = readJsonStorage(NOTEBOOK_CONFIG_KEY, null);

  let publicNotebookStatus = null;
  try {
    const statusRes = await fetch('./notebook_status.json', { cache: 'no-store' });
    const statusCt = statusRes.headers?.get?.('content-type') || '';
    if (statusRes.ok && (!statusCt || statusCt.includes('application/json'))) {
      publicNotebookStatus = await statusRes.json();
    }
  } catch {
    publicNotebookStatus = null;
  }

  const activeNotebook = (() => {
    if (importedNotebookCfg && publicNotebookStatus) {
      const impTs = importedNotebookCfg.lastSyncedAt || importedNotebookCfg.lastLoraUpdateAt || '';
      const pubTs = publicNotebookStatus.lastSyncedAt || publicNotebookStatus.lastLoraUpdateAt || '';
      return impTs >= pubTs ? importedNotebookCfg : publicNotebookStatus;
    }
    return importedNotebookCfg || publicNotebookStatus || null;
  })();

  const lookups = localMetrics.cacheHits + localMetrics.cacheMisses;
  const localHitRate = lookups > 0 ? Number(((localMetrics.cacheHits / lookups) * 100).toFixed(1)) : 0;

  const fallbackSnapshot = {
    ok: true,
    source: activeNotebook ? 'notebook-synced' : 'local-buffer',
    timestamp: new Date().toISOString(),
    totalLoggedInteractions: Math.max(localMetrics.totalLoggedInteractions, Array.isArray(localBuffer) ? localBuffer.length : 0),
    thumbsUp: localMetrics.thumbsUp,
    thumbsDown: localMetrics.thumbsDown,
    correctionsCount: localMetrics.correctionsCount,
    cacheHitRate: localHitRate,
    cacheHits: localMetrics.cacheHits,
    cacheMisses: localMetrics.cacheMisses,
    cacheEntries: 0,
    totalRequests: localMetrics.totalRequests,
    estimatedTokensSaved: localMetrics.estimatedTokensSaved,
    cacheTokensSaved: localMetrics.cacheTokensSaved,
    pruningTokensSaved: localMetrics.pruningTokensSaved,
    memoryCount: Math.max(localMetrics.memoryCount, Array.isArray(localRag) ? localRag.length : 0),
    correctionMemoryCount: Array.isArray(localRag) ? localRag.length : localMetrics.correctionsCount,
    lastMemoryUpdateAt: localMetrics.lastMemoryUpdateAt,
    lastLoraUpdateAt: activeNotebook?.lastLoraUpdateAt || localMetrics.lastLoraUpdateAt,
    activeLoraAdapter: activeNotebook?.activeAdapter || 'base-model (no adapter promoted)',
    loraStatus: activeNotebook?.status || 'collecting_samples',
    loraSampleCount: Math.max(
      localMetrics.thumbsUp + localMetrics.correctionsCount,
      Number(activeNotebook?.sampleCount || 0),
    ),
    loraThreshold: Number(activeNotebook?.loraThreshold || DEFAULT_LORA_THRESHOLD),
    tierCounts: localMetrics.tierCounts,
    safety: {
      piiMaskingEnabled: true,
      rollbackReady: true,
      hasBackupAdapter: Boolean(activeNotebook?.backupAdapter),
      scaleMode: 'RAG + Semantic Cache + Feedback Logging',
    },
    notebookBridge: {
      colabUrl: activeNotebook?.colabUrl || DEFAULT_COLAB_URL,
      driveHubUrl: activeNotebook?.driveHubUrl || DEFAULT_DRIVE_HUB_URL,
      baseModel: activeNotebook?.baseModel || 'Qwen/Qwen2.5-1.5B-Instruct',
      metrics: activeNotebook?.metrics || null,
      lastNotebookSyncAt: activeNotebook?.lastSyncedAt || activeNotebook?.lastLoraUpdateAt || null,
      datasets: Array.isArray(activeNotebook?.datasets) ? activeNotebook.datasets : [],
    },
  };

  try {
    const apiBase = resolveApiBaseUrl();
    if (!hasBackendApi(apiBase)) {
      return {
        ...fallbackSnapshot,
        localBufferedCount: Array.isArray(localBuffer) ? localBuffer.length : 0,
      };
    }
    const fetchOpts = { headers: { Accept: 'application/json' } };
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      fetchOpts.signal = AbortSignal.timeout(4000);
    }
    const res = await fetch(`${apiBase}/api/admin-health`, fetchOpts);
    const ct = res.headers?.get?.('content-type') || '';
    if (!res.ok || (ct && !ct.includes('application/json'))) return fallbackSnapshot;
    const data = await res.json();
    if (!data || typeof data !== 'object' || !data.ok) return fallbackSnapshot;
    return {
      ...fallbackSnapshot,
      ...data,
      source: 'backend-api',
      localBufferedCount: Array.isArray(localBuffer) ? localBuffer.length : 0,
    };
  } catch {
    return {
      ...fallbackSnapshot,
      localBufferedCount: Array.isArray(localBuffer) ? localBuffer.length : 0,
    };
  }
}

export function buildLocalFeedbackJsonl() {
  const buffer = readJsonStorage(FEEDBACK_BUFFER_KEY, []);
  if (!Array.isArray(buffer) || buffer.length === 0) return '';
  return buffer.map((item) => JSON.stringify(item)).join('\n') + '\n';
}

export function buildChatMlTrainingJsonl() {
  const buffer = readJsonStorage(FEEDBACK_BUFFER_KEY, []);
  const rag = readJsonStorage(LOCAL_RAG_KEY, []);
  const systemPrompt =
    'You are Doer, the website-operator and research AI inside Doer OS (https://doerweb.web.app).';
  const rows = [];
  const seen = new Set();

  const pushPair = (q, a) => {
    const cleanQ = maskClientPII(`${q || ''}`.trim());
    const cleanA = maskClientPII(`${a || ''}`.trim());
    if (cleanQ.length < 4 || cleanA.length < 8) return;
    const key = `${cleanQ.toLowerCase()}||${cleanA.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push(
      JSON.stringify({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: cleanQ },
          { role: 'assistant', content: cleanA },
        ],
      }),
    );
  };

  if (Array.isArray(buffer)) {
    for (const item of buffer) {
      if (item?.correction && `${item.correction}`.trim()) {
        pushPair(item.query, item.correction);
      } else if (item?.rating === 'up') {
        pushPair(item.query, item.response);
      }
    }
  }
  if (Array.isArray(rag)) {
    for (const mem of rag) {
      pushPair(mem?.query, mem?.content);
    }
  }

  return { count: rows.length, jsonl: rows.length ? `${rows.join('\n')}\n` : '' };
}

export async function importNotebookModelConfig(rawConfig) {
  if (!rawConfig || typeof rawConfig !== 'object' || !`${rawConfig.activeAdapter || ''}`.trim()) {
    return { ok: false, error: 'Invalid config: activeAdapter is required.' };
  }

  const normalized = {
    activeAdapter: `${rawConfig.activeAdapter}`.trim().slice(0, 120),
    baseModel: `${rawConfig.baseModel || 'Qwen/Qwen2.5-1.5B-Instruct'}`.trim().slice(0, 120),
    backupAdapter: rawConfig.backupAdapter ? `${rawConfig.backupAdapter}`.trim().slice(0, 120) : null,
    sampleCount: Math.max(0, Math.round(Number(rawConfig.sampleCount || 0))),
    loraThreshold: Math.max(1, Math.round(Number(rawConfig.minSamples || rawConfig.loraThreshold || DEFAULT_LORA_THRESHOLD))),
    metrics: rawConfig.metrics && typeof rawConfig.metrics === 'object'
      ? {
          trainLoss: Number.isFinite(Number(rawConfig.metrics.trainLoss)) ? Number(rawConfig.metrics.trainLoss) : null,
          evalLoss: Number.isFinite(Number(rawConfig.metrics.evalLoss)) ? Number(rawConfig.metrics.evalLoss) : null,
        }
      : null,
    status: `${rawConfig.status || 'promoted'}`.trim().slice(0, 40),
    lastLoraUpdateAt: rawConfig.lastLoraUpdateAt || new Date().toISOString(),
    lastSyncedAt: new Date().toISOString(),
    colabUrl: DEFAULT_COLAB_URL,
    driveHubUrl: DEFAULT_DRIVE_HUB_URL,
  };

  writeJsonStorage(NOTEBOOK_CONFIG_KEY, normalized);

  let backendSynced = false;
  try {
    const apiBase = resolveApiBaseUrl();
    if (hasBackendApi(apiBase)) {
      const res = await fetch(`${apiBase}/api/assistant/notebook-sync`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalized),
      });
      const ct = res.headers?.get?.('content-type') || '';
      if (res.ok && (!ct || ct.includes('application/json'))) {
        backendSynced = true;
      }
    }
  } catch {
    // Offline / static hosting still persists in localStorage
  }

  return { ok: true, config: normalized, backendSynced };
}
