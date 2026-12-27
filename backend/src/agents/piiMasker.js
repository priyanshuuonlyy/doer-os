/**
 * Doer OS - PII Masking, Token Estimation & Lightweight Text Similarity Helpers
 * Shared zero-dependency utilities for privacy-safe multi-agent RAG, caching, and logging.
 */

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'for', 'from',
  'how', 'i', 'in', 'is', 'it', 'me', 'my', 'of', 'on', 'or', 'please', 'so',
  'that', 'the', 'this', 'to', 'us', 'was', 'we', 'what', 'when', 'where',
  'who', 'why', 'will', 'with', 'you', 'your', 'hai', 'hain', 'ka', 'ke', 'ki',
  'ko', 'kya', 'mein', 'se', 'aur', 'par', 'bhi', 'tha', 'thi', 'ho', 'kar',
]);

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const BEARER_REGEX = /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi;
const API_KEY_REGEX = /\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{16,})\b/g;
const QUERY_SECRET_REGEX = /([?&](?:api_?key|token|access_token|secret|password|auth)=)[^&\s]+/gi;
const CARD_REGEX = /\b(?:\d[ -]*?){13,19}\b/g;
const SSN_REGEX = /\b\d{3}-\d{2}-\d{4}\b/g;
const AADHAAR_REGEX = /\b\d{4}[\s-]\d{4}[\s-]\d{4}\b/g;
const PHONE_REGEX = /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\b\d{3,5}[\s.-]?\d{3,5}[\s.-]?\d{2,4}\b/g;
const IPV4_REGEX = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

function maskPhoneMatches(text) {
  return text.replace(PHONE_REGEX, (match) => {
    const digits = match.replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 15) {
      return '[REDACTED_PHONE]';
    }
    return match;
  });
}

function maskCardMatches(text) {
  return text.replace(CARD_REGEX, (match) => {
    const digits = match.replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19) {
      return '[REDACTED_CARD]';
    }
    return match;
  });
}

function maskIpv4Matches(text) {
  return text.replace(IPV4_REGEX, (match) => {
    const octets = match.split('.').map(Number);
    if (octets.every((n) => n >= 0 && n <= 255)) {
      return '[REDACTED_IP]';
    }
    return match;
  });
}

/**
 * Masks common PII and secret credentials in strings, arrays, or plain objects.
 * Never mutates the original value.
 */
export function maskPII(value) {
  if (typeof value === 'string') {
    let out = value;
    out = out.replace(QUERY_SECRET_REGEX, '$1[REDACTED]');
    out = out.replace(BEARER_REGEX, '$1[REDACTED_TOKEN]');
    out = out.replace(API_KEY_REGEX, '[REDACTED_TOKEN]');
    out = out.replace(EMAIL_REGEX, '[REDACTED_EMAIL]');
    out = maskCardMatches(out);
    out = out.replace(SSN_REGEX, '[REDACTED_ID]');
    out = out.replace(AADHAAR_REGEX, '[REDACTED_ID]');
    out = maskPhoneMatches(out);
    out = maskIpv4Matches(out);
    return out;
  }

  if (Array.isArray(value)) {
    return value.map((item) => maskPII(item));
  }

  if (value && typeof value === 'object') {
    const sanitized = {};
    for (const [k, v] of Object.entries(value)) {
      sanitized[k] = maskPII(v);
    }
    return sanitized;
  }

  return value;
}

/**
 * Fast approximate token counter (~4 chars per token).
 */
export function estimateTokens(text = '') {
  if (!text) return 0;
  if (Array.isArray(text)) {
    return text.reduce((sum, item) => sum + estimateTokens(typeof item === 'string' ? item : item?.content || ''), 0);
  }
  const str = `${text}`.trim();
  if (!str) return 0;
  return Math.max(1, Math.ceil(str.length / 4));
}

/**
 * Normalizes text for exact/semantic matching across English, Hinglish, and Hindi (Devanagari).
 */
export function normalizeText(text = '') {
  return `${text}`
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Produces unigram + bigram tokens excluding trivial stop words.
 */
export function tokenizeText(text = '') {
  const normalized = normalizeText(text);
  if (!normalized) return [];

  const rawTokens = normalized.split(' ').filter(Boolean);
  const filtered = rawTokens.filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
  const base = filtered.length > 0 ? filtered : rawTokens;

  const features = [...base];
  for (let i = 0; i < base.length - 1; i += 1) {
    features.push(`${base[i]}_${base[i + 1]}`);
  }
  return features;
}

function buildTermFrequency(tokens) {
  const tf = new Map();
  for (const tok of tokens) {
    tf.set(tok, (tf.get(tok) || 0) + 1);
  }
  return tf;
}

/**
 * Computes cosine similarity [0..1] over TF vectors of unigrams + bigrams.
 */
export function computeTextSimilarity(a = '', b = '') {
  const normA = normalizeText(a);
  const normB = normalizeText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const tfA = buildTermFrequency(tokenizeText(normA));
  const tfB = buildTermFrequency(tokenizeText(normB));

  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (const [term, countA] of tfA.entries()) {
    magA += countA * countA;
    const countB = tfB.get(term);
    if (countB) {
      dot += countA * countB;
    }
  }
  for (const countB of tfB.values()) {
    magB += countB * countB;
  }

  if (magA === 0 || magB === 0) return 0;
  return Number((dot / (Math.sqrt(magA) * Math.sqrt(magB))).toFixed(4));
}

export function splitIntoSentences(text = '') {
  return `${text}`
    .replace(/```[\s\S]*?```/g, ' [code snippet] ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}
