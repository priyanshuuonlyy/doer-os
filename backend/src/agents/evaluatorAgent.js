/**
 * Doer OS - Evaluator & Logger Agent (Async / Offline-safe)
 * Buffers anonymized, PII-masked interactions and user feedback/corrections to JSONL.
 * Immediately indexes user corrections into RAG memory and invalidates stale semantic cache entries.
 */
import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { maskPII } from './piiMasker.js';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'backend', 'src', 'data');
const LOG_FILE_NAME = 'interaction_logs.jsonl';

function normalizeRating(rating) {
  if (rating === null || rating === undefined || rating === '') return null;
  const val = `${rating}`.toLowerCase().trim();
  if (val === 'up' || val === '1' || val === 'positive' || val === 'thumbs_up') return 'up';
  if (val === 'down' || val === '-1' || val === 'negative' || val === 'thumbs_down') return 'down';
  if (val === 'neutral' || val === '0') return 'neutral';
  return null;
}

export function createEvaluatorAgent({
  dataDir = process.env.DOER_AGENTS_DATA_DIR || DEFAULT_DATA_DIR,
  memoryAgent = null,
  routerAgent = null,
} = {}) {
  const logFilePath = path.join(dataDir, LOG_FILE_NAME);
  let loaded = false;
  let writeQueue = Promise.resolve();

  const metrics = {
    totalLogged: 0,
    thumbsUp: 0,
    thumbsDown: 0,
    correctionsCount: 0,
    pruningTokensSaved: 0,
    cacheTokensSaved: 0,
    estimatedTokensSaved: 0,
    lastInteractionAt: null,
    lastFeedbackAt: null,
  };

  function applyEntryToMetrics(entry) {
    metrics.totalLogged += 1;
    if (entry.rating === 'up') metrics.thumbsUp += 1;
    if (entry.rating === 'down') metrics.thumbsDown += 1;
    if (entry.correction && `${entry.correction}`.trim()) metrics.correctionsCount += 1;

    const saved = Math.max(0, Number(entry.tokensSaved || 0));
    if (entry.cacheHit) {
      metrics.cacheTokensSaved += saved;
    } else {
      metrics.pruningTokensSaved += saved;
    }
    metrics.estimatedTokensSaved += saved;

    if (entry.timestamp) {
      if (!metrics.lastInteractionAt || entry.timestamp > metrics.lastInteractionAt) {
        metrics.lastInteractionAt = entry.timestamp;
      }
      if ((entry.rating || entry.correction) && (!metrics.lastFeedbackAt || entry.timestamp > metrics.lastFeedbackAt)) {
        metrics.lastFeedbackAt = entry.timestamp;
      }
    }
  }

  async function ensureLoaded() {
    if (loaded) return;
    loaded = true;
    try {
      const raw = await fs.readFile(logFilePath, 'utf8');
      const lines = raw.split(/\r?\n/).filter((line) => line.trim());
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line);
          if (parsed && typeof parsed === 'object') {
            applyEntryToMetrics(parsed);
          }
        } catch {
          // Ignore malformed log lines
        }
      }
    } catch (err) {
      if (err.code !== 'ENOENT') {
        console.warn('[EvaluatorAgent] Failed to read interaction_logs.jsonl:', err.message);
      }
    }
  }

  function buildAnonymizedEntry(payload = {}) {
    const cleanContext = Array.isArray(payload.context_used ?? payload.contextUsed)
      ? (payload.context_used ?? payload.contextUsed)
          .map((item) => maskPII(`${item}`.trim()).slice(0, 500))
          .filter(Boolean)
          .slice(0, 5)
      : payload.context_used || payload.contextUsed
        ? [maskPII(`${payload.context_used ?? payload.contextUsed}`.trim()).slice(0, 500)]
        : [];

    const rawCorrection = payload.correction ?? '';
    const cleanCorrection = `${rawCorrection}`.trim()
      ? maskPII(`${rawCorrection}`.trim()).slice(0, 4000)
      : null;

    return {
      id: `log_${crypto.randomBytes(6).toString('hex')}`,
      query: maskPII(`${payload.query ?? ''}`.trim()).slice(0, 1000),
      context_used: cleanContext,
      response: maskPII(`${payload.response ?? ''}`.trim()).slice(0, 4000),
      rating: normalizeRating(payload.rating),
      correction: cleanCorrection,
      routeTier: `${payload.routeTier || 'chat'}`.slice(0, 40),
      cacheHit: Boolean(payload.cacheHit),
      tokensSaved: Math.max(0, Math.min(100000, Math.round(Number(payload.tokensSaved || 0)))),
      timestamp: payload.timestamp || new Date().toISOString(),
      anonymized: true,
    };
  }

  /**
   * Queues an asynchronous JSONL write without blocking the chat response path.
   */
  async function logInteractionAsync(payload = {}) {
    await ensureLoaded();
    const entry = buildAnonymizedEntry(payload);
    if (!entry.query && !entry.response) {
      return null;
    }

    applyEntryToMetrics(entry);

    writeQueue = writeQueue.then(async () => {
      await fs.mkdir(dataDir, { recursive: true });
      await fs.appendFile(logFilePath, `${JSON.stringify(entry)}\n`, 'utf8');
    });

    await writeQueue;
    return entry;
  }

  /**
   * Records explicit user feedback (thumbs up/down and optional correction text).
   * When a correction is supplied, immediately indexes it into RAG memory and
   * invalidates matching semantic cache entries so future turns return the fix.
   */
  async function recordFeedback(payload = {}) {
    await ensureLoaded();
    const entry = await logInteractionAsync({
      ...payload,
      rating: payload.rating ?? (payload.correction ? 'down' : null),
    });

    if (!entry) {
      return {
        accepted: false,
        error: 'Feedback requires a query or response.',
      };
    }

    let memoryIndexed = false;
    let indexedMemory = null;
    let cacheInvalidated = 0;

    if (entry.correction && memoryAgent) {
      indexedMemory = await memoryAgent.indexCorrection({
        query: entry.query,
        correction: entry.correction,
        contextUsed: entry.context_used,
        source: 'user_correction',
        timestamp: entry.timestamp,
      });
      memoryIndexed = Boolean(indexedMemory);
    }

    if (entry.correction && routerAgent && entry.query) {
      cacheInvalidated = await routerAgent.invalidateCacheForQuery(entry.query);
    }

    return {
      accepted: true,
      entry,
      memoryIndexed,
      indexedMemoryId: indexedMemory?.id || null,
      cacheInvalidated,
    };
  }

  async function getMetrics() {
    await ensureLoaded();
    return {
      totalLoggedInteractions: metrics.totalLogged,
      thumbsUp: metrics.thumbsUp,
      thumbsDown: metrics.thumbsDown,
      correctionsCount: metrics.correctionsCount,
      pruningTokensSaved: metrics.pruningTokensSaved,
      cacheTokensSaved: metrics.cacheTokensSaved,
      estimatedTokensSaved: metrics.estimatedTokensSaved,
      lastInteractionAt: metrics.lastInteractionAt,
      lastFeedbackAt: metrics.lastFeedbackAt,
      logFilePath,
    };
  }

  return {
    getMetrics,
    logInteractionAsync,
    recordFeedback,
    logFilePath,
  };
}
