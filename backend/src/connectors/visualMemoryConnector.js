/**
 * Doer OS - Visual Memory System Connector (Ollama Tool-Calling Ready)
 * - NASA Open API (APOD + NASA Image & Video Library)
 * - Wikimedia Commons API fallback for general-topic reference images
 * - Lightweight local memory layer (PII-masked JSONL + optional ChromaDB / Qdrant)
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { computeTextSimilarity, maskPII } from '../agents/piiMasker.js';
import { fetchNasaApod, searchNasaImages } from '../services/openKnowledgeService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_DIR = path.resolve(__dirname, '../../../data');
const WIKIMEDIA_API_URL = 'https://commons.wikimedia.org/w/api.php';
const SPACE_TOPIC_REGEX =
  /\b(space|nasa|mars|moon|lunar|jupiter|saturn|venus|mercury|neptune|uranus|earth|sun|solar|star|stars|galaxy|galaxies|nebula|black hole|supernova|quasar|pulsar|cosmos|cosmic|universe|astronomy|astrophysics|orbit|rocket|iss|james webb|jwst|hubble|exoplanet|comet|asteroid|aurora|eclipse|milky way|andromeda|antariksh|tara|brahmand|chandra|mangal)\b/i;

function getMemoryFilePath(dataDir) {
  const dir = dataDir || env.doerAgentsDataDir || process.env.DOER_AGENTS_DATA_DIR || DEFAULT_DATA_DIR;
  return path.join(dir, 'memory_cards.jsonl');
}

function withTimeout(timeoutMs = 8000) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs);
  }
  return undefined;
}

function stripHtml(value = '', maxLen = 300) {
  return `${value ?? ''}`.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Deterministic lightweight vector embedding fallback (64-dim) for optional Qdrant/Chroma sync
 * when no external embedding model is configured. Zero heavy dependencies.
 */
function computeLightweightVector(text = '', dims = 64) {
  const vec = new Array(dims).fill(0);
  const tokens = `${text}`.toLowerCase().split(/\W+/).filter((t) => t.length >= 2);
  if (!tokens.length) return vec;
  for (const tok of tokens) {
    let hash = 2166136261;
    for (let i = 0; i < tok.length; i += 1) {
      hash ^= tok.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const idx = Math.abs(hash) % dims;
    vec[idx] += 1;
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

export async function fetchWikimediaCommonsImages(query, { limit = 4, fetchFn = fetch } = {}) {
  const cleanQ = stripHtml(query, 180);
  if (!cleanQ) return [];

  const capped = Math.min(8, Math.max(1, Number(limit) || 4));
  const url = new URL(WIKIMEDIA_API_URL);
  url.searchParams.set('action', 'query');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrnamespace', '6');
  url.searchParams.set('gsrsearch', cleanQ);
  url.searchParams.set('gsrlimit', String(capped * 2));
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|extmetadata|mime|size');
  url.searchParams.set('iiurlwidth', '1280');
  url.searchParams.set('format', 'json');
  url.searchParams.set('origin', '*');

  const response = await fetchFn(url.toString(), {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'DoerOS-VisualMemory/1.0',
    },
    signal: withTimeout(8000),
  });

  if (!response.ok) {
    throw new Error(`Wikimedia Commons HTTP ${response.status}`);
  }

  const data = await response.json();
  const pages = Object.values(data?.query?.pages || {});

  return pages
    .map((page) => {
      const info = page?.imageinfo?.[0];
      if (!info) return null;
      const mime = `${info.mime || ''}`.toLowerCase();
      if (!/^image\/(jpeg|png|webp|gif)$/.test(mime)) return null;
      const imageUrl = info.thumburl || info.url || '';
      if (!imageUrl) return null;
      const meta = info.extmetadata || {};
      const title = `${page.title || ''}`.replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ');
      return {
        id: `commons:${page.pageid || imageUrl}`,
        source: 'Wikimedia Commons',
        title: stripHtml(title || cleanQ, 140),
        imageUrl,
        hdUrl: info.url || imageUrl,
        description: stripHtml(meta.ImageDescription?.value || meta.ObjectName?.value || '', 280),
        credit: stripHtml(meta.Artist?.value || meta.Credit?.value || 'Wikimedia Commons', 100),
        date: stripHtml(meta.DateTimeOriginal?.value || '', 24),
        url: info.descriptionurl || imageUrl,
      };
    })
    .filter(Boolean)
    .slice(0, capped);
}

/**
 * Fetches high-resolution NASA space imagery (APOD + Image & Video Library),
 * gracefully falling back to Wikimedia Commons or an offline card description.
 */
export async function fetchNasaImage({
  query = 'hubble nebula',
  includeApod = false,
  limit = 4,
  nasaApodFn = fetchNasaApod,
  nasaSearchFn = searchNasaImages,
  commonsFn = fetchWikimediaCommonsImages,
} = {}) {
  const cleanQ = stripHtml(query, 180) || 'hubble nebula';
  const cards = [];
  const warnings = [];

  if (includeApod) {
    try {
      const apod = await nasaApodFn();
      if (apod?.imageUrl && apod.mediaType !== 'video') {
        cards.push({
          id: `apod:${apod.date || apod.title}`,
          source: 'NASA APOD',
          title: apod.title,
          imageUrl: apod.imageUrl,
          hdUrl: apod.hdUrl || apod.imageUrl,
          description: apod.description,
          date: apod.date,
          credit: apod.credit || 'NASA Public Domain',
          url: apod.url,
        });
      }
    } catch (error) {
      warnings.push(`NASA APOD unavailable: ${error.message}`);
    }
  }

  try {
    const items = await nasaSearchFn(cleanQ, Math.min(8, Math.max(1, Number(limit) || 4)));
    cards.push(...(items || []));
  } catch (error) {
    warnings.push(`NASA Image Library unavailable: ${error.message}`);
  }

  let provider = 'nasa';
  if (!cards.length) {
    try {
      const fallback = await commonsFn(cleanQ, { limit });
      if (fallback.length) {
        cards.push(...fallback);
        provider = 'wikimedia-commons';
      }
    } catch (error) {
      warnings.push(`Wikimedia Commons fallback unavailable: ${error.message}`);
    }
  }

  return {
    query: cleanQ,
    provider: cards.length ? provider : 'offline',
    images: cards.slice(0, Math.min(8, Math.max(1, Number(limit) || 4))),
    warnings,
    offlineFallback: cards.length === 0,
  };
}

/**
 * General-topic reference image lookup (NASA first for space queries, Wikimedia Commons otherwise).
 */
export async function fetchReferenceImage({
  query,
  limit = 4,
  preferNasa,
  commonsFn = fetchWikimediaCommonsImages,
  nasaSearchFn = searchNasaImages,
} = {}) {
  const cleanQ = stripHtml(query, 180);
  if (!cleanQ) {
    return { query: '', provider: 'empty', images: [], warnings: [], offlineFallback: false };
  }

  const useNasaFirst = typeof preferNasa === 'boolean' ? preferNasa : SPACE_TOPIC_REGEX.test(cleanQ);
  if (useNasaFirst) {
    return fetchNasaImage({ query: cleanQ, limit, nasaSearchFn, commonsFn });
  }

  const warnings = [];
  let images = [];
  let provider = 'wikimedia-commons';

  try {
    images = await commonsFn(cleanQ, { limit });
  } catch (error) {
    warnings.push(`Wikimedia Commons unavailable: ${error.message}`);
  }

  if (!images.length) {
    try {
      const nasaItems = await nasaSearchFn(cleanQ, limit);
      if (nasaItems.length) {
        images = nasaItems;
        provider = 'nasa';
      }
    } catch (error) {
      warnings.push(`NASA fallback unavailable: ${error.message}`);
    }
  }

  return {
    query: cleanQ,
    provider: images.length ? provider : 'offline',
    images: images.slice(0, Math.min(8, Math.max(1, Number(limit) || 4))),
    warnings,
    offlineFallback: images.length === 0,
  };
}

async function readLocalMemoryCards(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function upsertQdrantCard(card, { qdrantUrl = env.qdrantUrl, collection = env.qdrantCollection, fetchFn = fetch } = {}) {
  if (!qdrantUrl) return false;
  const base = qdrantUrl.replace(/\/+$/, '');
  const vector = computeLightweightVector(`${card.topic} ${card.fact} ${(card.tags || []).join(' ')}`);

  // Ensure collection exists (best-effort idempotent PUT)
  await fetchFn(`${base}/collections/${encodeURIComponent(collection)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vectors: { size: vector.length, distance: 'Cosine' } }),
    signal: withTimeout(2500),
  }).catch(() => {});

  const numericId = Math.abs(
    `${card.id}`.split('').reduce((acc, ch) => Math.imul(acc, 31) + ch.charCodeAt(0), 7),
  );
  const res = await fetchFn(`${base}/collections/${encodeURIComponent(collection)}/points?wait=true`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      points: [{ id: numericId, vector, payload: card }],
    }),
    signal: withTimeout(3000),
  });
  return res.ok;
}

async function upsertChromaCard(card, { chromaUrl = env.chromaUrl, collection = env.chromaCollection, fetchFn = fetch } = {}) {
  if (!chromaUrl) return false;
  const base = chromaUrl.replace(/\/+$/, '');
  const embedding = computeLightweightVector(`${card.topic} ${card.fact}`);
  const colRes = await fetchFn(`${base}/api/v1/collections`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: collection, get_or_create: true }),
    signal: withTimeout(2500),
  });
  if (!colRes.ok) return false;
  const col = await colRes.json().catch(() => null);
  if (!col?.id) return false;

  const addRes = await fetchFn(`${base}/api/v1/collections/${encodeURIComponent(col.id)}/upsert`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ids: [card.id],
      embeddings: [embedding],
      documents: [`${card.topic}: ${card.fact}`],
      metadatas: [{ imageUrl: card.imageUrl || '', sourceUrl: card.sourceUrl || '', credit: card.credit || '' }],
    }),
    signal: withTimeout(3000),
  });
  return addRes.ok;
}

/**
 * Saves a PII-masked visual research memory card to local JSONL and optionally mirrors to Qdrant/ChromaDB.
 */
export async function saveMemoryCard({
  topic,
  fact,
  imageUrl = '',
  sourceUrl = '',
  credit = '',
  tags = [],
  dataDir,
  qdrantUrl = env.qdrantUrl,
  chromaUrl = env.chromaUrl,
  fetchFn = fetch,
} = {}) {
  const safeTopic = maskPII(stripHtml(topic || '', 140));
  const safeFact = maskPII(stripHtml(fact || '', 600));
  if (!safeTopic && !safeFact) {
    throw new Error('save_memory_card requires at least a topic or fact.');
  }

  const card = {
    id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    topic: safeTopic || safeFact.slice(0, 64),
    fact: safeFact || safeTopic,
    imageUrl: `${imageUrl || ''}`.trim(),
    sourceUrl: `${sourceUrl || ''}`.trim(),
    credit: stripHtml(credit || '', 100),
    tags: Array.isArray(tags)
      ? tags.map((t) => stripHtml(t, 32)).filter(Boolean).slice(0, 8)
      : [],
    createdAt: new Date().toISOString(),
  };

  const filePath = getMemoryFilePath(dataDir);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.appendFile(filePath, `${JSON.stringify(card)}\n`, 'utf8');

  const syncedBackends = ['local-jsonl'];
  if (qdrantUrl) {
    try {
      const ok = await upsertQdrantCard(card, { qdrantUrl, fetchFn });
      if (ok) syncedBackends.push('qdrant');
    } catch {
      // Optional external vector store offline — local JSONL already saved
    }
  }
  if (chromaUrl) {
    try {
      const ok = await upsertChromaCard(card, { chromaUrl, fetchFn });
      if (ok) syncedBackends.push('chromadb');
    } catch {
      // Optional external vector store offline — local JSONL already saved
    }
  }

  return {
    saved: true,
    card,
    backends: syncedBackends,
  };
}

/**
 * Recalls top matching memory cards from local JSONL (and Qdrant if reachable).
 */
export async function recallMemoryCards({ query = '', limit = 5, dataDir } = {}) {
  const filePath = getMemoryFilePath(dataDir);
  const cards = await readLocalMemoryCards(filePath);
  const cleanQ = stripHtml(query, 200);
  const capped = Math.min(20, Math.max(1, Number(limit) || 5));

  if (!cleanQ) {
    return {
      query: '',
      total: cards.length,
      cards: cards.slice(-capped).reverse(),
      backend: 'local-jsonl',
    };
  }

  const scored = cards
    .map((card) => {
      const haystack = `${card.topic} ${card.fact} ${(card.tags || []).join(' ')}`;
      const score = computeTextSimilarity(cleanQ, haystack);
      return { card, score };
    })
    .filter(({ score, card }) => {
      const lowQ = cleanQ.toLowerCase();
      const hit = `${card.topic} ${card.fact}`.toLowerCase().includes(lowQ);
      return score > 0.05 || hit;
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, capped)
    .map(({ card, score }) => ({ ...card, score }));

  return {
    query: cleanQ,
    total: cards.length,
    cards: scored,
    backend: 'local-jsonl',
  };
}
