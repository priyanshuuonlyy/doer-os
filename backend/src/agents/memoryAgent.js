/**
 * Doer OS - Memory / RAG Agent
 * Lightweight RAG retrieval returning strictly top-2 relevant snippets,
 * instant live indexing of PII-masked user corrections (JSONL),
 * and a zero-token 3-sentence rolling conversation summarizer.
 */
import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getHybridMemories } from '../services/memoryRepository.js';
import {
  computeTextSimilarity,
  estimateTokens,
  maskPII,
  splitIntoSentences,
} from './piiMasker.js';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'backend', 'src', 'data');
const MEMORY_FILE_NAME = 'rag_memory.jsonl';
const MAX_TOP_K = 2;
const MAX_SUMMARY_SENTENCES = 3;
const MAX_SUMMARY_CHARS = 480;
const MIN_RELEVANCE_SCORE = 0.18;
const CORRECTION_BOOST = 0.12;

function truncateSnippet(text = '', maxLen = 360) {
  const cleaned = `${text}`.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 3).trim()}...`;
}

/**
 * Deterministically condenses conversation history into at most 3 concise sentences.
 * Uses zero LLM tokens so every turn stays lean.
 */
export function buildRollingSummary(history = [], maxSentences = MAX_SUMMARY_SENTENCES) {
  if (!Array.isArray(history) || history.length === 0) {
    return '';
  }

  const recentTurns = history
    .filter((entry) => entry && typeof entry.content === 'string' && entry.content.trim())
    .slice(-6);

  if (recentTurns.length === 0) {
    return '';
  }

  const candidates = [];
  const seen = new Set();

  // Walk from newest to oldest to keep the most relevant context, then restore order.
  for (let i = recentTurns.length - 1; i >= 0 && candidates.length < maxSentences; i -= 1) {
    const turn = recentTurns[i];
    const roleLabel = turn.role === 'assistant' ? 'Doer' : 'User';
    const sentences = splitIntoSentences(maskPII(turn.content));
    const coreSentence = truncateSnippet(sentences[0] || turn.content, 150);
    const formatted = `${roleLabel}: ${coreSentence}`.replace(/[.!?।]*$/, '.');
    const dedupeKey = formatted.toLowerCase();

    if (!seen.has(dedupeKey)) {
      seen.add(dedupeKey);
      candidates.unshift(formatted);
    }
  }

  const summary = candidates.slice(-maxSentences).join(' ');
  return summary.length > MAX_SUMMARY_CHARS
    ? `${summary.slice(0, MAX_SUMMARY_CHARS - 3).trim()}...`
    : summary;
}

export function createMemoryAgent({
  dataDir = process.env.DOER_AGENTS_DATA_DIR || DEFAULT_DATA_DIR,
  maxTopK = MAX_TOP_K,
  maxSummarySentences = MAX_SUMMARY_SENTENCES,
  usePostgres = true,
} = {}) {
  const memoryFilePath = path.join(dataDir, MEMORY_FILE_NAME);
  let loaded = false;
  let records = [];
  let lastMemoryUpdateAt = null;
  let writeQueue = Promise.resolve();

  async function ensureLoaded() {
    if (loaded) return;
    loaded = true;
    try {
      const raw = await fs.readFile(memoryFilePath, 'utf8');
      const lines = raw.split(/\r?\n/).filter((line) => line.trim());
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line);
          if (parsed && typeof parsed.content === 'string' && parsed.content.trim()) {
            records.push(parsed);
            if (parsed.timestamp && (!lastMemoryUpdateAt || parsed.timestamp > lastMemoryUpdateAt)) {
              lastMemoryUpdateAt = parsed.timestamp;
            }
          }
        } catch {
          // Skip malformed JSONL lines gracefully
        }
      }
    } catch (err) {
      if (err.code !== 'ENOENT') {
        console.warn('[MemoryAgent] Could not load rag_memory.jsonl:', err.message);
      }
    }
  }

  async function appendRecord(entry) {
    records.push(entry);
    lastMemoryUpdateAt = entry.timestamp;

    writeQueue = writeQueue.then(async () => {
      await fs.mkdir(dataDir, { recursive: true });
      await fs.appendFile(memoryFilePath, `${JSON.stringify(entry)}\n`, 'utf8');
    });

    await writeQueue;
  }

  /**
   * Immediately indexes a verified user correction into the RAG memory store (JSONL + RAM).
   */
  async function indexCorrection({
    query = '',
    correction = '',
    contextUsed = [],
    source = 'user_correction',
    timestamp = new Date().toISOString(),
  } = {}) {
    await ensureLoaded();

    const cleanQuery = maskPII(`${query}`.trim()).slice(0, 1000);
    const cleanCorrection = maskPII(`${correction}`.trim()).slice(0, 4000);

    if (!cleanCorrection) {
      return null;
    }

    const cleanContext = Array.isArray(contextUsed)
      ? contextUsed.map((item) => maskPII(`${item}`.trim()).slice(0, 400)).filter(Boolean).slice(0, 2)
      : [];

    const entry = {
      id: `mem_${crypto.randomBytes(6).toString('hex')}`,
      query: cleanQuery,
      content: cleanCorrection,
      context_used: cleanContext,
      source,
      verified: true,
      timestamp,
    };

    await appendRecord(entry);
    return entry;
  }

  /**
   * Indexes a high-rated general snippet into RAG memory (optional helper for live learning).
   */
  async function indexSnippet({ query = '', content = '', source = 'verified_answer', timestamp = new Date().toISOString() } = {}) {
    await ensureLoaded();

    const cleanContent = maskPII(`${content}`.trim()).slice(0, 2000);
    if (!cleanContent) return null;

    const entry = {
      id: `mem_${crypto.randomBytes(6).toString('hex')}`,
      query: maskPII(`${query}`.trim()).slice(0, 1000),
      content: cleanContent,
      context_used: [],
      source,
      verified: source === 'user_correction',
      timestamp,
    };

    await appendRecord(entry);
    return entry;
  }

  /**
   * Retrieves strictly top-k (default 2) relevant snippets from local RAG memory
   * and (when active) PostgreSQL hybrid memory repository.
   */
  async function retrieveTopK(query = '', { userId = 'default_user', limit = maxTopK, embedding = null } = {}) {
    await ensureLoaded();
    const cappedLimit = Math.max(0, Math.min(limit, maxTopK));
    if (!query?.trim() || cappedLimit === 0) return [];

    const scoredLocal = [];
    for (const item of records) {
      const querySim = item.query ? computeTextSimilarity(query, item.query) : 0;
      const contentSim = computeTextSimilarity(query, item.content);
      const baseScore = Math.max(querySim, contentSim * 0.92);
      const boost = item.source === 'user_correction' || item.verified ? CORRECTION_BOOST : 0;
      const score = Number(Math.min(1, baseScore + (baseScore >= MIN_RELEVANCE_SCORE ? boost : 0)).toFixed(4));

      if (baseScore >= MIN_RELEVANCE_SCORE) {
        scoredLocal.push({
          id: item.id,
          query: item.query || '',
          content: truncateSnippet(item.content),
          source: item.source || 'rag_memory',
          verified: Boolean(item.verified || item.source === 'user_correction'),
          score,
          timestamp: item.timestamp || null,
        });
      }
    }

    // Newer entries win ties so the latest user correction always surfaces first.
    scoredLocal.sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.005) return b.score - a.score;
      return `${b.timestamp || ''}`.localeCompare(`${a.timestamp || ''}`);
    });

    const combined = [...scoredLocal];

    if (usePostgres && embedding && combined.length < cappedLimit) {
      try {
        const dbMemories = await getHybridMemories({
          userId,
          queryText: query,
          embedding,
          limit: cappedLimit,
        });
        for (const row of dbMemories) {
          if (row?.content) {
            combined.push({
              id: row.memory_id || `pg_${combined.length}`,
              query: '',
              content: truncateSnippet(row.content),
              source: row.category || 'pgvector_memory',
              verified: false,
              score: Number(row.hybrid_score ?? 0.5),
              timestamp: null,
            });
          }
        }
      } catch {
        // PostgreSQL is optional; continue seamlessly with local RAG memory
      }
    }

    const deduped = [];
    const seenContent = new Set();
    for (const item of combined) {
      const key = item.content.toLowerCase();
      if (!seenContent.has(key)) {
        seenContent.add(key);
        deduped.push(item);
      }
      if (deduped.length >= cappedLimit) break;
    }

    return deduped;
  }

  /**
   * Builds the low-token context packet: 3-sentence rolling summary + top-2 RAG chunks.
   */
  async function buildPrunedContext({ query = '', history = [], userId = 'default_user', embedding = null } = {}) {
    const rollingSummary = buildRollingSummary(history, maxSummarySentences);
    const memorySnippets = await retrieveTopK(query, { userId, limit: maxTopK, embedding });

    const baselineHistoryTokens = estimateTokens(history);
    const prunedSummaryTokens = estimateTokens(rollingSummary);
    const snippetTokens = memorySnippets.reduce((sum, s) => sum + estimateTokens(s.content), 0);
    const pruningTokensSaved = Math.max(0, baselineHistoryTokens - prunedSummaryTokens);

    return {
      rollingSummary,
      memorySnippets,
      contextUsed: memorySnippets.map((s) =>
        s.verified ? `[Correction] ${s.content}` : s.content,
      ),
      baselineHistoryTokens,
      prunedSummaryTokens,
      snippetTokens,
      pruningTokensSaved,
    };
  }

  async function getStats() {
    await ensureLoaded();
    const correctionCount = records.filter((r) => r.source === 'user_correction' || r.verified).length;
    return {
      memoryCount: records.length,
      correctionCount,
      lastMemoryUpdateAt,
      memoryFilePath,
    };
  }

  return {
    buildRollingSummary: (history) => buildRollingSummary(history, maxSummarySentences),
    buildPrunedContext,
    getStats,
    indexCorrection,
    indexSnippet,
    retrieveTopK,
    memoryFilePath,
  };
}
