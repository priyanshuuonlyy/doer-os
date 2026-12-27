import { promises as fs } from 'fs';
import path from 'path';
import { pool, isDbConnected } from '../config/db.js';

const STORE_PATH = path.resolve(
  process.cwd(),
  'backend',
  'src',
  'data',
  'assistantLearningStore.json',
);
const KEYWORD_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'be',
  'for',
  'from',
  'how',
  'i',
  'in',
  'is',
  'it',
  'me',
  'my',
  'of',
  'on',
  'or',
  'please',
  'show',
  'that',
  'the',
  'this',
  'to',
  'want',
  'with',
  'you',
]);
const ALLOWED_LANGUAGES = new Set(['auto', 'english-india', 'hinglish', 'hindi']);
const ALLOWED_TONES = new Set(['calm', 'direct', 'creative', 'supportive']);
const ALLOWED_DETAIL_LEVELS = new Set(['compact', 'balanced', 'detailed']);
const ALLOWED_ACTION_STYLES = new Set(['guided', 'proactive', 'autonomous']);

let storeCache = null;
let writeQueue = Promise.resolve();

function createDefaultRecord(userKey, sessionContext = {}) {
  return {
    actionStyleSignals: {
      guided: 0,
      proactive: 0,
      autonomous: 0,
    },
    createdAt: new Date().toISOString(),
    detailSignals: {
      balanced: 0,
      compact: 0,
      detailed: 0,
    },
    examples: [],
    explicitPreferences: {
      actionStyle: null,
      detailLevel: null,
      language: null,
      tone: null,
    },
    intentCounts: {},
    languageSignals: {
      auto: 0,
      'english-india': 0,
      hinglish: 0,
      hindi: 0,
    },
    lastInteractionAt: null,
    metadata: {
      authProvider: sessionContext.authProvider ?? null,
      email: sessionContext.email ?? null,
      name: sessionContext.name ?? null,
      userKey,
    },
    successfulActions: 0,
    toneSignals: {
      calm: 0,
      creative: 0,
      direct: 0,
      supportive: 0,
    },
    topicCounts: {},
  };
}

function sanitizeCounterMap(value) {
  if (!value || typeof value !== 'object') {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, count]) => typeof key === 'string' && Number.isFinite(Number(count)),
    ),
  );
}

function normalizeStoredRecord(userKey, rawRecord = {}, sessionContext = {}) {
  const base = createDefaultRecord(userKey, sessionContext);

  return {
    ...base,
    ...rawRecord,
    actionStyleSignals: {
      ...base.actionStyleSignals,
      ...sanitizeCounterMap(rawRecord.actionStyleSignals),
    },
    detailSignals: {
      ...base.detailSignals,
      ...sanitizeCounterMap(rawRecord.detailSignals),
    },
    examples: Array.isArray(rawRecord.examples)
      ? rawRecord.examples.filter(
          (example) =>
            example &&
            typeof example.userMessage === 'string' &&
            typeof example.assistantReply === 'string',
        )
      : [],
    explicitPreferences: {
      ...base.explicitPreferences,
      ...(rawRecord.explicitPreferences ?? {}),
    },
    intentCounts: sanitizeCounterMap(rawRecord.intentCounts),
    languageSignals: {
      ...base.languageSignals,
      ...sanitizeCounterMap(rawRecord.languageSignals),
    },
    metadata: {
      ...base.metadata,
      ...(rawRecord.metadata ?? {}),
      authProvider: sessionContext.authProvider ?? rawRecord.metadata?.authProvider ?? null,
      email: sessionContext.email ?? rawRecord.metadata?.email ?? null,
      name: sessionContext.name ?? rawRecord.metadata?.name ?? null,
      userKey,
    },
    toneSignals: {
      ...base.toneSignals,
      ...sanitizeCounterMap(rawRecord.toneSignals),
    },
    topicCounts: sanitizeCounterMap(rawRecord.topicCounts),
  };
}

async function ensureStoreReady() {
  if (storeCache) {
    return storeCache;
  }

  if (isDbConnected) {
    try {
      const res = await pool.query("SELECT value FROM system_metadata WHERE key = 'assistant_learning_store'");
      if (res.rows.length > 0) {
        storeCache = res.rows[0].value;
        return storeCache;
      }
    } catch (err) {
      console.warn('PostgreSQL query error in ensureStoreReady. Falling back to local files.', err.message);
    }
  }

  await fs.mkdir(path.dirname(STORE_PATH), { recursive: true });

  try {
    const rawContents = await fs.readFile(STORE_PATH, 'utf8');
    storeCache = JSON.parse(rawContents);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      storeCache = {};
    } else {
      storeCache = {};
      await fs.writeFile(STORE_PATH, JSON.stringify(storeCache, null, 2), 'utf8');
    }
  }

  if (!storeCache || typeof storeCache !== 'object' || Array.isArray(storeCache)) {
    storeCache = {};
  }

  return storeCache;
}

function persistStore(nextStore) {
  storeCache = nextStore;

  if (isDbConnected) {
    return pool.query(
      `INSERT INTO system_metadata (key, value) VALUES ('assistant_learning_store', $1)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [nextStore]
    ).catch(err => {
      console.warn('PostgreSQL write error in persistStore. Falling back to local files.', err.message);
      return fs.writeFile(STORE_PATH, JSON.stringify(nextStore, null, 2), 'utf8');
    });
  }

  writeQueue = writeQueue.then(() =>
    fs.writeFile(STORE_PATH, JSON.stringify(nextStore, null, 2), 'utf8'),
  );

  return writeQueue;
}

function getUserKey(sessionContext = {}) {
  return `${sessionContext.userId ?? sessionContext.sessionId ?? 'anonymous-session'}`;
}

function incrementSignal(signalMap, key, amount = 1) {
  if (!key) {
    return signalMap;
  }

  return {
    ...signalMap,
    [key]: (signalMap[key] ?? 0) + amount,
  };
}

function pickDominantSignal(signalMap = {}, fallback) {
  const entries = Object.entries(signalMap);

  if (!entries.length) {
    return fallback;
  }

  return entries.sort((left, right) => right[1] - left[1])[0][0] ?? fallback;
}

function normalizePreferenceValue(value, allowedValues, fallback = null) {
  const normalizedValue = typeof value === 'string' ? value.trim().toLowerCase() : '';

  return allowedValues.has(normalizedValue) ? normalizedValue : fallback;
}

function detectLanguageMode(text = '') {
  const normalized = text.toLowerCase();

  if (/\bhinglish\b/.test(normalized)) {
    return 'hinglish';
  }

  if (/\b(hindi|हिंदी)\b/.test(normalized)) {
    return 'hindi';
  }

  if (/\benglish\b/.test(normalized)) {
    return 'english-india';
  }

  if (/[\u0900-\u097F]/.test(text)) {
    return 'hindi';
  }

  if (
    /\b(aap|acha|abhi|bolo|hai|hoga|kar|karna|karo|krdo|mera|mujhe|nahi|samjho|thoda|tum|waise)\b/.test(
      normalized,
    )
  ) {
    return 'hinglish';
  }

  return 'english-india';
}

function detectTone(text = '') {
  const normalized = text.toLowerCase();

  if (/\b(urgent|now|fast|quick|asap|immediately)\b/.test(normalized)) {
    return 'direct';
  }

  if (/\b(create|creative|design|cinematic|genius|imagine|innovative)\b/.test(normalized)) {
    return 'creative';
  }

  if (/\b(help|please|thanks|thank you|support)\b/.test(normalized)) {
    return 'supportive';
  }

  return 'calm';
}

function detectDetailLevel(text = '') {
  const normalized = text.toLowerCase();

  if (/\b(short|brief|quick|concise|one line)\b/.test(normalized)) {
    return 'compact';
  }

  if (/\b(detail|detailed|thorough|deep|step by step|explain fully)\b/.test(normalized)) {
    return 'detailed';
  }

  return 'balanced';
}

function extractKeywords(text = '') {
  return `${text}`
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097F]+/)
    .filter(
      (token) =>
        token.length >= 3 &&
        !KEYWORD_STOP_WORDS.has(token) &&
        !/^\d+$/.test(token),
    )
    .slice(0, 6);
}

function updateTopicCounts(topicCounts = {}, text) {
  return extractKeywords(text).reduce(
    (registry, keyword) => incrementSignal(registry, keyword),
    topicCounts,
  );
}

function buildLearnedTraits(record, profile) {
  const topIntent = Object.entries(record.intentCounts)
    .sort((left, right) => right[1] - left[1])[0]?.[0];
  const topTopics = Object.entries(record.topicCounts)
    .sort((left, right) => right[1] - left[1])
    .slice(0, 3)
    .map(([topic]) => topic);
  const traits = [
    profile.language === 'hinglish'
      ? 'Prefers Hinglish guidance'
      : profile.language === 'hindi'
        ? 'Prefers Hindi-first responses'
        : profile.language === 'english-india'
          ? 'Prefers English (India) responses'
          : 'Can auto-match language from user input',
    `${profile.tone[0].toUpperCase()}${profile.tone.slice(1)} tone works best`,
    `${profile.detailLevel[0].toUpperCase()}${profile.detailLevel.slice(1)} detail level is preferred`,
    `${profile.actionStyle[0].toUpperCase()}${profile.actionStyle.slice(1)} action style is most comfortable`,
  ];

  if (topIntent) {
    traits.push(`Most common intent: ${topIntent.replace(/-/g, ' ')}`);
  }

  if (topTopics.length) {
    traits.push(`Frequent topics: ${topTopics.join(', ')}`);
  }

  return traits;
}

function buildSystemPrompt(profile) {
  return [
    'You are Doer, an adaptive AI operator for this user.',
    `Match the user's preferred language style: ${profile.languageLabel}.`,
    `Use a ${profile.toneLabel.toLowerCase()} tone.`,
    `Answer with ${profile.detailLabel.toLowerCase()} detail.`,
    `Use a ${profile.actionLabel.toLowerCase()} execution style.`,
    'Prioritize clarity, practical next steps, and consistency with previous approved interactions.',
    profile.topTopics.length
      ? `The user often cares about: ${profile.topTopics.join(', ')}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function toDisplayLabel(value, mapping, fallback) {
  return mapping[value] ?? fallback;
}

function buildProfileSummary(record) {
  const language =
    record.explicitPreferences.language ??
    pickDominantSignal(record.languageSignals, 'auto');
  const tone =
    record.explicitPreferences.tone ?? pickDominantSignal(record.toneSignals, 'calm');
  const detailLevel =
    record.explicitPreferences.detailLevel ??
    pickDominantSignal(record.detailSignals, 'balanced');
  const actionStyle =
    record.explicitPreferences.actionStyle ??
    pickDominantSignal(record.actionStyleSignals, 'guided');
  const topTopics = Object.entries(record.topicCounts)
    .sort((left, right) => right[1] - left[1])
    .slice(0, 4)
    .map(([topic]) => topic);
  const topIntents = Object.entries(record.intentCounts)
    .sort((left, right) => right[1] - left[1])
    .slice(0, 3)
    .map(([intent]) => intent);
  const profile = {
    actionStyle,
    actionLabel: toDisplayLabel(
      actionStyle,
      {
        autonomous: 'Autonomous',
        guided: 'Guided',
        proactive: 'Proactive',
      },
      'Guided',
    ),
    detailLabel: toDisplayLabel(
      detailLevel,
      {
        balanced: 'Balanced',
        compact: 'Compact',
        detailed: 'Detailed',
      },
      'Balanced',
    ),
    detailLevel,
    exampleCount: record.examples.length,
    language,
    languageLabel: toDisplayLabel(
      language,
      {
        auto: 'Auto',
        'english-india': 'English (India)',
        hinglish: 'Hinglish',
        hindi: 'Hindi',
      },
      'Auto',
    ),
    lastUpdatedAt: record.lastInteractionAt ?? record.createdAt,
    promptEnvelope: null,
    successfulActions: record.successfulActions,
    tone,
    toneLabel: toDisplayLabel(
      tone,
      {
        calm: 'Calm',
        creative: 'Creative',
        direct: 'Direct',
        supportive: 'Supportive',
      },
      'Calm',
    ),
    topIntents,
    topTopics,
    trainingStatus: {
      examplesNeededForFineTuning: Math.max(12 - record.examples.length, 0),
      fineTuneReady: record.examples.length >= 12,
      stage: record.examples.length >= 12 ? 'ready-for-fine-tune' : 'collecting-examples',
    },
  };

  profile.learnedTraits = buildLearnedTraits(record, profile);
  profile.promptEnvelope = {
    responseDirectives: [
      `${profile.languageLabel} language lane`,
      `${profile.toneLabel} tone`,
      `${profile.detailLabel} detail`,
      `${profile.actionLabel} execution`,
    ],
    systemPrompt: buildSystemPrompt(profile),
  };

  return profile;
}

function createTrainingExample(payload = {}) {
  return {
    assistantReply: `${payload.assistantReply ?? ''}`.trim(),
    commandOutcome: `${payload.commandOutcome ?? 'completed'}`.trim(),
    createdAt: new Date().toISOString(),
    intentType: `${payload.intentType ?? 'conversation'}`.trim(),
    userMessage: `${payload.userMessage ?? ''}`.trim(),
  };
}

function applyExplicitPreferences(record, updates = {}) {
  const nextExplicitPreferences = {
    actionStyle: normalizePreferenceValue(
      updates.actionStyle,
      ALLOWED_ACTION_STYLES,
      record.explicitPreferences.actionStyle,
    ),
    detailLevel: normalizePreferenceValue(
      updates.detailLevel,
      ALLOWED_DETAIL_LEVELS,
      record.explicitPreferences.detailLevel,
    ),
    language: normalizePreferenceValue(
      updates.language,
      ALLOWED_LANGUAGES,
      record.explicitPreferences.language,
    ),
    tone: normalizePreferenceValue(
      updates.tone,
      ALLOWED_TONES,
      record.explicitPreferences.tone,
    ),
  };

  return {
    ...record,
    explicitPreferences: nextExplicitPreferences,
  };
}

async function getMutableRecord(sessionContext = {}) {
  const store = { ...(await ensureStoreReady()) };
  const userKey = getUserKey(sessionContext);
  const record = normalizeStoredRecord(userKey, store[userKey], sessionContext);

  return {
    record,
    store,
    userKey,
  };
}

export async function getAssistantLearningProfile(sessionContext = {}) {
  const { record } = await getMutableRecord(sessionContext);
  return buildProfileSummary(record);
}

export async function updateAssistantLearningProfile(sessionContext = {}, updates = {}) {
  const { record, store, userKey } = await getMutableRecord(sessionContext);
  const nextRecord = {
    ...applyExplicitPreferences(record, updates),
    lastInteractionAt: new Date().toISOString(),
  };

  store[userKey] = nextRecord;
  await persistStore(store);

  return buildProfileSummary(nextRecord);
}

export async function recordAssistantInteraction(sessionContext = {}, payload = {}) {
  const { record, store, userKey } = await getMutableRecord(sessionContext);
  const userMessage = `${payload.userMessage ?? ''}`.trim();
  const assistantReply = `${payload.assistantReply ?? ''}`.trim();
  const commandOutcome = `${payload.commandOutcome ?? 'completed'}`.trim();
  const intentType = `${payload.intentType ?? 'conversation'}`.trim();
  const explicitPreferences = payload.preferences ?? {};

  let nextRecord = applyExplicitPreferences(record, explicitPreferences);
  const inferredLanguage = detectLanguageMode(userMessage);
  const inferredTone = detectTone(userMessage);
  const inferredDetailLevel = detectDetailLevel(userMessage);
  const actionStyleSignal =
    commandOutcome === 'approved'
      ? 'autonomous'
      : commandOutcome === 'planned'
        ? 'proactive'
        : commandOutcome === 'cancelled'
          ? 'guided'
          : 'guided';

  nextRecord = {
    ...nextRecord,
    actionStyleSignals: incrementSignal(
      nextRecord.actionStyleSignals,
      normalizePreferenceValue(
        explicitPreferences.actionStyle,
        ALLOWED_ACTION_STYLES,
        actionStyleSignal,
      ),
    ),
    detailSignals: incrementSignal(
      nextRecord.detailSignals,
      normalizePreferenceValue(
        explicitPreferences.detailLevel,
        ALLOWED_DETAIL_LEVELS,
        inferredDetailLevel,
      ),
    ),
    intentCounts: incrementSignal(nextRecord.intentCounts, intentType),
    languageSignals: incrementSignal(
      nextRecord.languageSignals,
      normalizePreferenceValue(
        explicitPreferences.language,
        ALLOWED_LANGUAGES,
        inferredLanguage,
      ),
    ),
    lastInteractionAt: new Date().toISOString(),
    successfulActions:
      nextRecord.successfulActions +
      (['approved', 'completed'].includes(commandOutcome) ? 1 : 0),
    toneSignals: incrementSignal(
      nextRecord.toneSignals,
      normalizePreferenceValue(explicitPreferences.tone, ALLOWED_TONES, inferredTone),
    ),
    topicCounts: updateTopicCounts(
      updateTopicCounts(nextRecord.topicCounts, userMessage),
      assistantReply,
    ),
  };

  if (userMessage && assistantReply) {
    nextRecord.examples = [
      createTrainingExample({
        assistantReply,
        commandOutcome,
        intentType,
        userMessage,
      }),
      ...nextRecord.examples,
    ].slice(0, 24);
  }

  store[userKey] = nextRecord;
  await persistStore(store);

  return buildProfileSummary(nextRecord);
}

export async function buildAssistantTrainingBundle(sessionContext = {}) {
  const { record } = await getMutableRecord(sessionContext);
  const profile = buildProfileSummary(record);
  const examples = record.examples.slice(0, 16).map((example) => ({
    messages: [
      {
        content: profile.promptEnvelope.systemPrompt,
        role: 'system',
      },
      {
        content: example.userMessage,
        role: 'user',
      },
      {
        content: example.assistantReply,
        role: 'assistant',
      },
    ],
    metadata: {
      commandOutcome: example.commandOutcome,
      createdAt: example.createdAt,
      intentType: example.intentType,
    },
  }));

  return {
    dataset: examples,
    exportNotes: [
      'Use this prompt envelope immediately for response conditioning.',
      'Collect 12 or more high-quality examples before fine-tuning.',
      'Filter out low-confidence or low-quality assistant replies before export.',
    ],
    profile,
    readyForFineTuning: examples.length >= 12,
    systemPrompt: profile.promptEnvelope.systemPrompt,
  };
}
