/**
 * Doer OS - Router Agent
 * Lightweight intent classification, semantic caching layer,
 * and tiered model routing (system_action -> cache_hit -> simple -> complex/research).
 */
import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  computeTextSimilarity,
  estimateTokens,
  maskPII,
  normalizeText,
} from './piiMasker.js';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'backend', 'src', 'data');
const CACHE_FILE_NAME = 'semantic_cache.json';
const DEFAULT_SIMILARITY_THRESHOLD = 0.86;
const DEFAULT_INVALIDATION_THRESHOLD = 0.72;
const DEFAULT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_CACHE_ENTRIES = 200;

/**
 * Heuristically identifies zero-token local system commands.
 * Preserved identically for backwards compatibility with agentRouter.js tests.
 */
export function parseSystemIntent(input = '') {
  const normalized = `${input}`.toLowerCase().trim();

  if (/^open\s+(dashboard|home|settings|research|media|memory|pages|legal|analytics|admin-health)/.test(normalized)) {
    const match = normalized.match(/^open\s+([\w-]+)/);
    return {
      intent: 'OPEN_PAGE',
      target: match[1].toUpperCase(),
      confidence: 1.0,
    };
  }

  if (/^(hide|show|toggle)\s+sidebar/.test(normalized)) {
    const action = normalized.startsWith('hide')
      ? 'HIDE'
      : normalized.startsWith('show')
        ? 'SHOW'
        : 'TOGGLE';
    return {
      intent: 'TOGGLE_SIDEBAR',
      action,
      confidence: 1.0,
    };
  }

  if (/^(play|pause|resume|next|previous|stop)\s*(music|song|track)?/.test(normalized)) {
    const action = normalized.split(' ')[0].toUpperCase();
    return {
      intent: 'MEDIA_CONTROL',
      action,
      confidence: 0.95,
    };
  }

  return null;
}

/**
 * Tiered routing heuristic: sends simple queries to small/local models
 * and complex/research queries to the primary cloud model tier.
 */
export function classifyQueryTier(input = '', mode = 'chat') {
  const normalized = `${input}`.toLowerCase().trim();
  if (!normalized) return { tier: 'empty', modelHint: 'none' };

  if (mode === 'research' || /\b(research|latest|news|compare|benchmark|cite|sources)\b/i.test(normalized)) {
    return { tier: 'research', modelHint: 'primary' };
  }

  const wordCount = normalized.split(/\s+/).filter(Boolean).length;
  const isComplex =
    normalized.length > 180 ||
    wordCount > 30 ||
    /\b(architect|architecture|algorithm|debug|refactor|implement|write code|sql|python|javascript|explain in detail|step by step|design|strategy|prove|derive|analyze|multi-step|lora|pipeline)\b/i.test(
      normalized,
    );

  if (isComplex) {
    return { tier: 'complex', modelHint: 'primary' };
  }

  return { tier: 'simple', modelHint: 'ollama' };
}

export function createRouterAgent({
  dataDir = process.env.DOER_AGENTS_DATA_DIR || DEFAULT_DATA_DIR,
  similarityThreshold = DEFAULT_SIMILARITY_THRESHOLD,
  ttlMs = DEFAULT_CACHE_TTL_MS,
  maxEntries = DEFAULT_MAX_CACHE_ENTRIES,
  persistCache = true,
} = {}) {
  const cacheFilePath = path.join(dataDir, CACHE_FILE_NAME);
  let loaded = false;
  let entries = [];
  let writeQueue = Promise.resolve();
  let lastCacheUpdateAt = null;

  const stats = {
    totalRequests: 0,
    cacheHits: 0,
    cacheMisses: 0,
    cacheTokensSaved: 0,
    tierCounts: {
      system_action: 0,
      cache_hit: 0,
      simple: 0,
      complex: 0,
      research: 0,
    },
  };

  async function ensureLoaded() {
    if (loaded) return;
    loaded = true;
    if (!persistCache) return;

    try {
      const raw = await fs.readFile(cacheFilePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.entries)) {
        const now = Date.now();
        entries = parsed.entries.filter((e) => e && e.query && e.response && (!e.expiresAt || e.expiresAt > now));
      }
      if (parsed?.stats && typeof parsed.stats === 'object') {
        stats.totalRequests = Number(parsed.stats.totalRequests || 0);
        stats.cacheHits = Number(parsed.stats.cacheHits || 0);
        stats.cacheMisses = Number(parsed.stats.cacheMisses || 0);
        stats.cacheTokensSaved = Number(parsed.stats.cacheTokensSaved || 0);
        if (parsed.stats.tierCounts) {
          stats.tierCounts = { ...stats.tierCounts, ...parsed.stats.tierCounts };
        }
      }
      if (parsed?.lastCacheUpdateAt) {
        lastCacheUpdateAt = parsed.lastCacheUpdateAt;
      }
    } catch (err) {
      if (err.code !== 'ENOENT') {
        console.warn('[RouterAgent] Failed to load semantic cache:', err.message);
      }
    }
  }

  function schedulePersist() {
    if (!persistCache) return Promise.resolve();
    const payload = JSON.stringify(
      {
        entries: entries.slice(-maxEntries),
        stats,
        lastCacheUpdateAt,
      },
      null,
      2,
    );
    writeQueue = writeQueue.then(async () => {
      await fs.mkdir(dataDir, { recursive: true });
      await fs.writeFile(cacheFilePath, payload, 'utf8');
    });
    return writeQueue;
  }

  function pruneExpired() {
    const now = Date.now();
    entries = entries.filter((e) => !e.expiresAt || e.expiresAt > now);
    if (entries.length > maxEntries) {
      entries.sort((a, b) => (b.lastHitAt || b.createdAt) - (a.lastHitAt || a.createdAt));
      entries = entries.slice(0, maxEntries);
    }
  }

  /**
   * Finds the highest-similarity cached response for an incoming query.
   */
  async function lookupCache(query = '', { language = 'en-IN', mode = 'chat' } = {}) {
    await ensureLoaded();
    pruneExpired();

    const cleanedQuery = `${query}`.trim();
    if (!cleanedQuery) return null;

    let bestMatch = null;
    let bestScore = 0;

    for (const entry of entries) {
      if (entry.mode && entry.mode !== mode) continue;
      if (entry.language && language && entry.language !== language) continue;

      const similarity = computeTextSimilarity(cleanedQuery, entry.query);
      if (similarity >= similarityThreshold && similarity > bestScore) {
        bestScore = similarity;
        bestMatch = entry;
      }
    }

    if (!bestMatch) return null;

    bestMatch.hitCount = (bestMatch.hitCount || 0) + 1;
    bestMatch.lastHitAt = Date.now();

    return {
      entry: bestMatch,
      similarity: bestScore,
      tokensSaved: Math.max(bestMatch.estimatedTokens || 0, estimateTokens(cleanedQuery) + estimateTokens(bestMatch.response?.answer || '')),
    };
  }

  /**
   * Stores a validated, PII-masked response in the semantic cache.
   */
  async function storeCache({
    query = '',
    response = null,
    language = 'en-IN',
    mode = 'chat',
    estimatedTokens = 0,
  } = {}) {
    await ensureLoaded();
    const cleanedQuery = maskPII(`${query}`.trim());
    const answerText = `${response?.answer || ''}`.trim();

    if (!cleanedQuery || !answerText || response?.success === false || response?.isFallback) {
      return null;
    }

    const now = Date.now();
    const sanitizedResponse = {
      ...response,
      answer: maskPII(answerText),
      result: maskPII(answerText),
      input: cleanedQuery,
    };

    const normQuery = normalizeText(cleanedQuery);
    const existingIdx = entries.findIndex(
      (e) => e.mode === mode && e.language === language && normalizeText(e.query) === normQuery,
    );

    const record = {
      id: existingIdx >= 0 ? entries[existingIdx].id : `cache_${crypto.randomBytes(6).toString('hex')}`,
      query: cleanedQuery,
      language,
      mode,
      response: sanitizedResponse,
      estimatedTokens: Math.max(1, Number(estimatedTokens) || estimateTokens(cleanedQuery) + estimateTokens(answerText)),
      hitCount: existingIdx >= 0 ? entries[existingIdx].hitCount : 0,
      createdAt: now,
      lastHitAt: now,
      expiresAt: now + ttlMs,
    };

    if (existingIdx >= 0) {
      entries[existingIdx] = record;
    } else {
      entries.push(record);
    }

    pruneExpired();
    lastCacheUpdateAt = new Date(now).toISOString();
    await schedulePersist();
    return record;
  }

  /**
   * Invalidates stale cached responses similar to a query that received a user correction.
   */
  async function invalidateCacheForQuery(query = '', threshold = DEFAULT_INVALIDATION_THRESHOLD) {
    await ensureLoaded();
    const cleanedQuery = `${query}`.trim();
    if (!cleanedQuery) return 0;

    const before = entries.length;
    entries = entries.filter((entry) => computeTextSimilarity(cleanedQuery, entry.query) < threshold);
    const removed = before - entries.length;

    if (removed > 0) {
      lastCacheUpdateAt = new Date().toISOString();
      await schedulePersist();
    }
    return removed;
  }

  /**
   * Main routing decision before memory retrieval or LLM invocation.
   */
  async function route({ input = '', language = 'en-IN', mode = 'chat', skipCache = false } = {}) {
    await ensureLoaded();

    if (!input?.trim()) {
      return {
        routeType: 'empty',
        tier: 'empty',
        modelHint: 'none',
        cacheHit: false,
        systemIntent: null,
        response: {
          contractVersion: 'doer.chat.v1',
          mode: 'chat',
          provider: 'system',
          answer: 'Please say or type something so I can help.',
          confidence: 1.0,
          insights: ['Empty input intercepted'],
          followUps: [],
          sources: [],
          meta: {
            routeTier: 'empty',
            cacheHit: false,
            tokensSaved: 0,
          },
        },
      };
    }

    stats.totalRequests += 1;

    // 1. Zero-token system intent bypass
    const systemIntent = parseSystemIntent(input);
    if (systemIntent) {
      const saved = estimateTokens(input) + 120;
      stats.cacheTokensSaved += saved;
      stats.tierCounts.system_action = (stats.tierCounts.system_action || 0) + 1;
      await schedulePersist();

      return {
        routeType: 'system_action',
        tier: 'system_action',
        modelHint: 'none',
        cacheHit: false,
        systemIntent,
        tokensSaved: saved,
        response: {
          contractVersion: 'doer.chat.v1',
          mode: 'chat',
          provider: 'system',
          answer: `Executing command: ${systemIntent.intent} (${systemIntent.target || systemIntent.action})`,
          result: 'SUCCESS',
          actionPayload: systemIntent,
          confidence: systemIntent.confidence,
          insights: ['Action bypass route active'],
          followUps: [],
          sources: [],
          meta: {
            routeTier: 'system_action',
            cacheHit: false,
            tokensSaved: saved,
            contextUsed: [],
          },
        },
      };
    }

    // 2. Semantic cache lookup (skipCache when regenerating or immediately after correction)
    if (!skipCache) {
      const cached = await lookupCache(input, { language, mode });
      if (cached) {
        stats.cacheHits += 1;
        stats.cacheTokensSaved += cached.tokensSaved;
        stats.tierCounts.cache_hit = (stats.tierCounts.cache_hit || 0) + 1;
        await schedulePersist();

        return {
          routeType: 'cache_hit',
          tier: 'cache_hit',
          modelHint: 'cache',
          cacheHit: true,
          similarity: cached.similarity,
          tokensSaved: cached.tokensSaved,
          response: {
            ...cached.entry.response,
            input: `${input}`.trim(),
            provider: 'semantic-cache',
            meta: {
              ...(cached.entry.response.meta || {}),
              routeTier: 'cache_hit',
              cacheHit: true,
              cacheSimilarity: cached.similarity,
              tokensEstimated: 0,
              tokensSaved: cached.tokensSaved,
            },
          },
        };
      }
    }

    stats.cacheMisses += 1;
    const { tier, modelHint } = classifyQueryTier(input, mode);
    stats.tierCounts[tier] = (stats.tierCounts[tier] || 0) + 1;
    await schedulePersist();

    return {
      routeType: 'llm',
      tier,
      modelHint,
      cacheHit: false,
      systemIntent: null,
      response: null,
    };
  }

  async function getStats() {
    await ensureLoaded();
    pruneExpired();
    const lookups = stats.cacheHits + stats.cacheMisses;
    const cacheHitRate = lookups > 0 ? Number(((stats.cacheHits / lookups) * 100).toFixed(1)) : 0;

    return {
      totalRequests: stats.totalRequests,
      cacheHits: stats.cacheHits,
      cacheMisses: stats.cacheMisses,
      cacheHitRate,
      cacheEntries: entries.length,
      cacheTokensSaved: stats.cacheTokensSaved,
      lastCacheUpdateAt,
      tierCounts: { ...stats.tierCounts },
      similarityThreshold,
      cacheFilePath,
    };
  }

  return {
    getStats,
    invalidateCacheForQuery,
    lookupCache,
    parseSystemIntent,
    route,
    storeCache,
    cacheFilePath,
  };
}
