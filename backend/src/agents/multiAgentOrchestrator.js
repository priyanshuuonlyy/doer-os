/**
 * Doer OS - Multi-Agent Orchestrator
 * Coordinates Router Agent, Memory/RAG Agent, Response Agent, and Evaluator/Logger Agent.
 * Designed for low-token inference, immediate correction learning, PII safety, and health telemetry.
 */
import { promises as fs } from 'fs';
import path from 'path';
import { createRouterAgent } from './routerAgent.js';
import { createMemoryAgent } from './memoryAgent.js';
import { createResponseAgent } from './responseAgent.js';
import { createEvaluatorAgent } from './evaluatorAgent.js';
import {
  FREE_STUDENT_API_CATALOG,
  aggregateStudentKnowledge,
  fetchNasaApod,
} from '../services/openKnowledgeService.js';
import { env } from '../config/env.js';

const SPACE_NEED_RE = /\b(space|nasa|apod|mars|moon|lunar|jupiter|saturn|venus|mercury|neptune|galaxy|nebula|black hole|supernova|jwst|webb|hubble|cosmos|cosmic|astronomy|asteroid|comet|orbit|rocket|iss|spaceflight|antariksh|mangal|chandra)\b/i;
const NEURO_NEED_RE = /\b(neuro|brain|nerve|nervous|vagus|dopamine|serotonin|cortisol|synapse|sleep|circadian|physiology|body|biology|memory|anxiety|stress|hormone)\b/i;
const PHIL_NEED_RE = /\b(philosophy|philosophical|stoic|stoicism|vedanta|buddhism|consciousness|ethics|epistemology|existential|meaning|mind|kant|plato|aristotle|nietzsche)\b/i;
const RESEARCH_NEED_RE = /\b(research|paper|study|latest|news|compare|quantum|physics|ai|model|algorithm|history|science|theory|what is|how does|explain|define|data|api)\b/i;

function selectLiveKnowledgeSources(input = '', mode = 'chat') {
  const q = `${input}`.trim();
  if (q.length < 6) return { sources: [], includeApod: false };
  const isSpace = SPACE_NEED_RE.test(q);
  const isNeuro = NEURO_NEED_RE.test(q);
  const isPhil = PHIL_NEED_RE.test(q);
  const isResearch = mode === 'research' || RESEARCH_NEED_RE.test(q);

  if (!isSpace && !isNeuro && !isPhil && !isResearch) {
    return { sources: [], includeApod: false };
  }

  const picked = new Set();
  if (isSpace) {
    picked.add('nasa');
    picked.add('spaceflight');
    picked.add('wikipedia');
  }
  if (isNeuro) {
    picked.add('europepmc');
    picked.add('pubmed');
    picked.add('openalex');
    picked.add('wikipedia');
  }
  if (isPhil) {
    picked.add('openalex');
    picked.add('openlibrary');
    picked.add('wikipedia');
    picked.add('wikidata');
  }
  if (isResearch && picked.size === 0) {
    picked.add('openalex');
    picked.add('arxiv');
    picked.add('wikipedia');
    picked.add('openlibrary');
  }

  const includeApod = isSpace && /\b(apod|picture of the day|today|photo|image|daily)\b/i.test(q);
  return { sources: [...picked], includeApod };
}

async function fetchLiveKnowledgeForTurn(input, mode, timeoutMs = 3500) {
  const { sources, includeApod } = selectLiveKnowledgeSources(input, mode);
  if (sources.length === 0) return [];

  const work = (async () => {
    const [aggRes, apodRes] = await Promise.allSettled([
      aggregateStudentKnowledge(input, sources),
      includeApod ? fetchNasaApod() : Promise.resolve(null),
    ]);
    const out = [];
    if (apodRes.status === 'fulfilled' && apodRes.value?.title) {
      out.push({
        source: 'NASA APOD',
        title: apodRes.value.title,
        snippet: apodRes.value.description,
        url: apodRes.value.url,
        imageUrl: apodRes.value.imageUrl,
      });
    }
    if (aggRes.status === 'fulfilled' && Array.isArray(aggRes.value?.results)) {
      out.push(...aggRes.value.results);
    }
    return out.slice(0, 6);
  })();

  try {
    return await Promise.race([
      work,
      new Promise((resolve) => setTimeout(() => resolve([]), timeoutMs)),
    ]);
  } catch {
    return [];
  }
}

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'backend', 'src', 'data');
const DEFAULT_LORA_THRESHOLD = 500;

async function readJsonSafe(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function createMultiAgentSystem(options = {}) {
  const dataDir = options.dataDir || process.env.DOER_AGENTS_DATA_DIR || DEFAULT_DATA_DIR;
  const routerAgent = createRouterAgent({
    dataDir,
    similarityThreshold: options.similarityThreshold,
    ttlMs: options.ttlMs,
    maxEntries: options.maxEntries,
    persistCache: options.persistCache !== false,
  });
  const memoryAgent = createMemoryAgent({
    dataDir,
    maxTopK: options.maxTopK ?? 2,
    maxSummarySentences: options.maxSummarySentences ?? 3,
    usePostgres: options.usePostgres !== false,
  });
  const responseAgent = createResponseAgent({
    modelCaller: options.modelCaller,
  });
  const evaluatorAgent = createEvaluatorAgent({
    dataDir,
    memoryAgent,
    routerAgent,
  });
  const enableLiveKnowledge =
    options.enableLiveKnowledge ??
    (!options.modelCaller && process.env.NODE_ENV !== 'test' && env.liveKnowledgeEnabled);

  async function handleTurn({
    input = '',
    userId = 'default_user',
    sessionId = 'session_1',
    language = 'en-IN',
    mode = 'chat',
    history = [],
    model,
    researchPacket = null,
    skipCache = false,
  } = {}) {
    // 1. Router Agent: empty guard, zero-token system intent, or semantic cache hit
    const routeDecision = await routerAgent.route({ input, language, mode, skipCache });

    if (routeDecision.response) {
      if (routeDecision.routeType === 'cache_hit' || routeDecision.routeType === 'system_action') {
        // Log asynchronously without delaying response delivery
        void evaluatorAgent.logInteractionAsync({
          query: input,
          contextUsed: routeDecision.response.meta?.contextUsed || [],
          response: routeDecision.response.answer,
          routeTier: routeDecision.tier,
          cacheHit: routeDecision.cacheHit,
          tokensSaved: routeDecision.tokensSaved || 0,
        }).catch(() => {});
      }
      return routeDecision.response;
    }

    // 2. Memory / RAG Agent: 3-sentence rolling summary + strictly top-2 relevant snippets
    const [memoryPacket, liveResults] = await Promise.all([
      memoryAgent.buildPrunedContext({
        query: input,
        history,
        userId,
      }),
      enableLiveKnowledge && !researchPacket?.results?.length
        ? fetchLiveKnowledgeForTurn(input, mode)
        : Promise.resolve([]),
    ]);

    // 3. Response Agent: concise prompt builder + live grounded API data + tiered model caller
    const response = await responseAgent.generate({
      input,
      rollingSummary: memoryPacket.rollingSummary,
      memorySnippets: memoryPacket.memorySnippets,
      liveResults,
      routeTier: routeDecision.tier,
      modelHint: routeDecision.modelHint,
      language,
      mode,
      model,
      researchPacket,
      sessionId,
      pruningTokensSaved: memoryPacket.pruningTokensSaved,
    });

    if (response?.success === false) {
      return response;
    }

    // 4. Populate semantic cache (only non-fallback, non-error responses)
    if (!response.isFallback && typeof response.answer === 'string' && response.answer.trim()) {
      void routerAgent.storeCache({
        query: input,
        response,
        language,
        mode,
        estimatedTokens: response.meta?.tokensEstimated || 0,
      }).catch(() => {});
    }

    // 5. Async background evaluation logging (never blocks user response)
    void evaluatorAgent.logInteractionAsync({
      query: input,
      contextUsed: response.meta?.contextUsed || memoryPacket.contextUsed,
      response: response.answer,
      routeTier: routeDecision.tier,
      cacheHit: false,
      tokensSaved: memoryPacket.pruningTokensSaved,
    }).catch(() => {});

    return response;
  }

  async function submitFeedback(payload = {}) {
    return evaluatorAgent.recordFeedback(payload);
  }

  async function getHealthSnapshot() {
    const [routerStats, memoryStats, evalMetrics, loraConfig, exportManifest] = await Promise.all([
      routerAgent.getStats(),
      memoryAgent.getStats(),
      evaluatorAgent.getMetrics(),
      readJsonSafe(path.join(dataDir, 'lora_model_config.json')),
      readJsonSafe(path.join(dataDir, 'training', 'export_manifest.json')),
    ]);

    const combinedTokensSaved = Math.max(
      evalMetrics.estimatedTokensSaved,
      routerStats.cacheTokensSaved + evalMetrics.pruningTokensSaved,
    );

    const loraThreshold = Number(
      exportManifest?.threshold || loraConfig?.minSamples || DEFAULT_LORA_THRESHOLD,
    );
    const loraSampleCount = Number(
      exportManifest?.exportedSamples ??
        evalMetrics.thumbsUp + evalMetrics.correctionsCount,
    );

    return {
      ok: true,
      timestamp: new Date().toISOString(),
      totalLoggedInteractions: evalMetrics.totalLoggedInteractions,
      thumbsUp: evalMetrics.thumbsUp,
      thumbsDown: evalMetrics.thumbsDown,
      correctionsCount: evalMetrics.correctionsCount,
      cacheHitRate: routerStats.cacheHitRate,
      cacheHits: routerStats.cacheHits,
      cacheMisses: routerStats.cacheMisses,
      cacheEntries: routerStats.cacheEntries,
      totalRequests: routerStats.totalRequests,
      estimatedTokensSaved: combinedTokensSaved,
      cacheTokensSaved: routerStats.cacheTokensSaved,
      pruningTokensSaved: evalMetrics.pruningTokensSaved,
      memoryCount: memoryStats.memoryCount,
      correctionMemoryCount: memoryStats.correctionCount,
      lastMemoryUpdateAt: memoryStats.lastMemoryUpdateAt,
      lastLoraUpdateAt: loraConfig?.lastLoraUpdateAt || null,
      activeLoraAdapter: loraConfig?.activeAdapter || 'base-model (no adapter promoted)',
      loraStatus: loraConfig?.status || (loraSampleCount >= loraThreshold ? 'ready_to_train' : 'collecting_samples'),
      loraSampleCount,
      loraThreshold,
      tierCounts: routerStats.tierCounts,
      safety: {
        piiMaskingEnabled: true,
        rollbackReady: true,
        hasBackupAdapter: Boolean(loraConfig?.backupAdapter),
        scaleMode: 'RAG + Semantic Cache + Feedback Logging',
      },
      notebookBridge: {
        colabUrl: 'https://colab.research.google.com/drive/1wjSKoI2teJ4nWgv8SvPCmF3oGkMyP1Iv',
        driveHubUrl: 'https://drive.google.com/drive/folders/1ih6SsCU2kKU23hyEPI-moNrfvYLhLipB',
        baseModel: loraConfig?.baseModel || 'Qwen/Qwen2.5-1.5B-Instruct',
        metrics: loraConfig?.metrics || null,
        lastNotebookSyncAt: loraConfig?.lastSyncedAt || loraConfig?.lastLoraUpdateAt || null,
      },
      externalApis: {
        enabled: Boolean(env.liveKnowledgeEnabled),
        connectedCount: FREE_STUDENT_API_CATALOG.length,
        nasaKeyMode: env.nasaApiKey && env.nasaApiKey !== 'DEMO_KEY' ? 'custom-key' : 'DEMO_KEY',
        apis: FREE_STUDENT_API_CATALOG.map((a) => ({ id: a.id, name: a.name, domain: a.domain })),
      },
    };
  }

  async function importNotebookModelConfig(config = {}) {
    const safeConfig = {
      activeAdapter: `${config.activeAdapter || ''}`.trim().slice(0, 120),
      baseModel: `${config.baseModel || 'Qwen/Qwen2.5-1.5B-Instruct'}`.trim().slice(0, 120),
      backupAdapter: config.backupAdapter ? `${config.backupAdapter}`.trim().slice(0, 120) : null,
      sampleCount: Math.max(0, Math.round(Number(config.sampleCount || 0))),
      minSamples: Math.max(1, Math.round(Number(config.minSamples || DEFAULT_LORA_THRESHOLD))),
      metrics: config.metrics && typeof config.metrics === 'object'
        ? {
            trainLoss: Number.isFinite(Number(config.metrics.trainLoss)) ? Number(config.metrics.trainLoss) : null,
            evalLoss: Number.isFinite(Number(config.metrics.evalLoss)) ? Number(config.metrics.evalLoss) : null,
          }
        : null,
      status: `${config.status || 'promoted'}`.trim().slice(0, 40),
      lastLoraUpdateAt: config.lastLoraUpdateAt || new Date().toISOString(),
      lastSyncedAt: new Date().toISOString(),
    };

    if (!safeConfig.activeAdapter) {
      return { ok: false, error: 'activeAdapter field is required.' };
    }

    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(path.join(dataDir, 'lora_model_config.json'), JSON.stringify(safeConfig, null, 2), 'utf8');
    return { ok: true, config: safeConfig, health: await getHealthSnapshot() };
  }

  async function exportChatMlJsonl() {
    const logPath = path.join(dataDir, 'interaction_logs.jsonl');
    const linesOut = [];
    const seen = new Set();
    const systemPrompt =
      'You are Doer, the website-operator and research AI inside Doer OS (https://doerweb.web.app).';

    try {
      const raw = await fs.readFile(logPath, 'utf8');
      for (const line of raw.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          const entry = JSON.parse(line);
          const hasCorrection = typeof entry.correction === 'string' && entry.correction.trim().length >= 8;
          const isPositive = entry.rating === 'up' || entry.rating === 'positive' || entry.rating === 1;
          if (!hasCorrection && !isPositive) continue;
          const q = `${entry.query || ''}`.trim();
          const a = hasCorrection ? entry.correction.trim() : `${entry.response || ''}`.trim();
          if (q.length < 4 || a.length < 8) continue;
          const key = `${q.toLowerCase()}||${a.toLowerCase()}`;
          if (seen.has(key)) continue;
          seen.add(key);
          linesOut.push(JSON.stringify({
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: q },
              { role: 'assistant', content: a },
            ],
          }));
        } catch {
          // skip malformed line
        }
      }
    } catch {
      // no logs yet
    }

    return {
      count: linesOut.length,
      jsonl: linesOut.length ? `${linesOut.join('\n')}\n` : '',
    };
  }

  return {
    routerAgent,
    memoryAgent,
    responseAgent,
    evaluatorAgent,
    handleTurn,
    submitFeedback,
    getHealthSnapshot,
    importNotebookModelConfig,
    exportChatMlJsonl,
  };
}

let defaultSystem = null;

export function getDefaultMultiAgentSystem() {
  if (!defaultSystem) {
    defaultSystem = createMultiAgentSystem();
  }
  return defaultSystem;
}
