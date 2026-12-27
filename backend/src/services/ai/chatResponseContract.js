export const CHAT_CONTRACT_VERSION = 'doer.chat.v1';

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function coerceText(value, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback;
}

function stripCodeFence(value = '') {
  const trimmed = `${value}`.trim();

  if (!trimmed.startsWith('```')) {
    return trimmed;
  }

  return trimmed
    .replace(/^```[a-z]*\s*/i, '')
    .replace(/```$/i, '')
    .trim();
}

export function parseJsonObject(value = '') {
  const normalized = stripCodeFence(value);

  if (!normalized) {
    return null;
  }

  try {
    return JSON.parse(normalized);
  } catch (error) {
    const objectStart = normalized.indexOf('{');
    const objectEnd = normalized.lastIndexOf('}');

    if (objectStart === -1 || objectEnd === -1 || objectEnd <= objectStart) {
      return null;
    }

    try {
      return JSON.parse(normalized.slice(objectStart, objectEnd + 1));
    } catch (nestedError) {
      return null;
    }
  }
}

export function normalizeInsights(value = []) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => {
      if (typeof entry === 'string') {
        return entry.trim();
      }

      if (entry && typeof entry === 'object') {
        const title = coerceText(entry.title);
        const detail = coerceText(entry.detail ?? entry.text ?? entry.summary);

        return [title, detail].filter(Boolean).join(': ').trim();
      }

      return '';
    })
    .filter(Boolean)
    .slice(0, 4);
}

export function normalizeFollowUps(value = []) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => coerceText(entry))
    .filter(Boolean)
    .slice(0, 3);
}

export function normalizeSources(value = []) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((source, index) => {
      if (!source || typeof source !== 'object') {
        return null;
      }

      const title = coerceText(source.title, `Source ${index + 1}`);
      const url = coerceText(source.url);

      if (!title && !url) {
        return null;
      }

      return {
        id: coerceText(source.id, `source-${index + 1}`),
        publisher: coerceText(source.publisher ?? source.sourceName),
        snippet: coerceText(source.snippet ?? source.detail),
        title,
        trustLabel: coerceText(source.trustLabel),
        url,
        validationLabel: coerceText(source.validationLabel),
      };
    })
    .filter(Boolean)
    .slice(0, 4);
}

export function createChatContract({
  answer = '',
  confidence = 0.5,
  followUps = [],
  input = '',
  insights = [],
  language = 'en-IN',
  meta = {},
  mode = 'chat',
  model = '',
  provider = 'offline',
  sources = [],
} = {}) {
  const normalizedAnswer = coerceText(answer);
  const normalizedSources = normalizeSources(sources);

  return {
    answer: normalizedAnswer,
    confidence: clamp(Number.isFinite(confidence) ? confidence : 0.5, 0, 1),
    contractVersion: CHAT_CONTRACT_VERSION,
    followUps: normalizeFollowUps(followUps),
    input: coerceText(input),
    insights: normalizeInsights(insights),
    language,
    meta: {
      sourceCount: normalizedSources.length,
      ...meta,
    },
    mode,
    model,
    provider,
    result: normalizedAnswer,
    sources: normalizedSources,
  };
}
