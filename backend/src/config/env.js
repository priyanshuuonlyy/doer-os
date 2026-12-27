import dotenv from 'dotenv';

dotenv.config();

function parseBoolean(value, fallback = false) {
  if (value == null || value === '') {
    return fallback;
  }

  return ['1', 'true', 'yes', 'on'].includes(`${value}`.toLowerCase());
}

function parseList(value, fallback = []) {
  if (!value) {
    return fallback;
  }

  return `${value}`
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function cleanOptionalEnv(value) {
  const trimmed = `${value ?? ''}`.trim();
  if (!trimmed || /^(none|disabled|skip|n\/?a|unused|unset|placeholder)$/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
const defaultCorsOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];
const configuredGoogleClientIds = parseList(
  process.env.GOOGLE_CLIENT_IDS ?? process.env.GOOGLE_CLIENT_ID ?? '',
);

export const env = {
  nodeEnv,
  port: Number(process.env.PORT ?? 4000),
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://localhost:5432/doer',
  llmApiKey: process.env.LLM_API_KEY ?? '',
  openaiApiKey: process.env.OPENAI_API_KEY ?? process.env.LLM_API_KEY ?? '',
  openaiModel: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
  openaiResearchModel: process.env.OPENAI_RESEARCH_MODEL ?? process.env.OPENAI_MODEL ?? 'gpt-4o',
  openaiBrainstormModel: process.env.OPENAI_BRAINSTORM_MODEL ?? process.env.OPENAI_MODEL ?? 'gpt-4o',
  deepseekApiKey: process.env.DEEPSEEK_API_KEY ?? '',
  deepseekModel: process.env.DEEPSEEK_MODEL ?? 'deepseek-chat',
  qwenApiKey: cleanOptionalEnv(process.env.QWEN_API_KEY) || cleanOptionalEnv(process.env.DASHSCOPE_API_KEY),
  qwenBaseUrl: process.env.QWEN_BASE_URL ?? '',
  qwenModel: process.env.QWEN_MODEL ?? 'qwen3.7-plus',
  geminiApiKey: process.env.GEMINI_API_KEY ?? process.env.VITE_GEMINI_API_KEY ?? '',
  geminiChatModel: process.env.GEMINI_CHAT_MODEL ?? 'gemini-2.5-flash',
  geminiResearchModel:
    process.env.GEMINI_RESEARCH_MODEL ?? process.env.GEMINI_CHAT_MODEL ?? 'gemini-2.5-flash',
  geminiBrainstormModel:
    process.env.GEMINI_BRAINSTORM_MODEL ?? process.env.GEMINI_CHAT_MODEL ?? 'gemini-2.5-flash',
  youtubeApiKey: process.env.YOUTUBE_API_KEY ?? '',
  corsOrigins: parseList(
    process.env.CORS_ORIGINS ?? process.env.CORS_ORIGIN ?? '',
    defaultCorsOrigins,
  ),
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
  googleClientIds: configuredGoogleClientIds,
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI ?? '',
  jwtSecret: process.env.JWT_SECRET ?? 'doer-development-secret',
  authCookieName: process.env.AUTH_COOKIE_NAME ?? 'doer.auth',
  authCookieDomain: cleanOptionalEnv(process.env.AUTH_COOKIE_DOMAIN),
  authCookieSameSite: process.env.AUTH_COOKIE_SAMESITE ?? 'lax',
  authCookieSecure: parseBoolean(
    process.env.AUTH_COOKIE_SECURE,
    nodeEnv === 'production',
  ),
  githubApiKey: process.env.GITHUB_TOKEN ?? '',
  githubModel: process.env.GITHUB_MODEL ?? 'openai/gpt-4o-mini',
  githubModelsOrg: process.env.GITHUB_MODELS_ORG ?? '',
  githubApiVersion: process.env.GITHUB_API_VERSION ?? '2026-03-10',
  kimiApiKey: process.env.KIMI_API_KEY ?? process.env.VITE_KIMI_API_KEY ?? '',
  kimiModel: process.env.KIMI_MODEL ?? 'moonshot-v1-8k',
  pollinationsApiKey: process.env.POLLINATIONS_API_KEY ?? '',
  pollinationsModel: process.env.POLLINATIONS_MODEL ?? 'openai-fast',
  ollamaEnabled: parseBoolean(process.env.OLLAMA_ENABLED, false),
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434/api',
  ollamaModel: process.env.OLLAMA_MODEL ?? 'qwen2.5:1.5b',
  ollamaTimeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS ?? 45000),
  nasaApiKey: process.env.NASA_API_KEY ?? 'DEMO_KEY',
  tavilyApiKey: process.env.TAVILY_API_KEY ?? '',
  liveKnowledgeEnabled: parseBoolean(process.env.LIVE_KNOWLEDGE_ENABLED, true),
  doerAgentsDataDir: process.env.DOER_AGENTS_DATA_DIR ?? '',
  chromaUrl: cleanOptionalEnv(process.env.CHROMA_URL),
  chromaCollection: process.env.CHROMA_COLLECTION ?? 'doer_visual_memory',
  qdrantUrl: cleanOptionalEnv(process.env.QDRANT_URL),
  qdrantCollection: process.env.QDRANT_COLLECTION ?? 'doer_visual_memory',
};

// Validate critical security env vars
if (env.nodeEnv === 'production') {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'doer-development-secret') {
    console.error('FATAL ERROR: A custom, secure JWT_SECRET is required in production mode.');
    process.exit(1);
  }

  if (env.qwenApiKey && !env.qwenBaseUrl) {
    console.warn(
      '[AI Provider] QWEN_API_KEY is set, but QWEN_BASE_URL is missing. Qwen will be skipped.',
    );
  }

  if (
    !env.qwenApiKey &&
    !env.deepseekApiKey &&
    !env.geminiApiKey &&
    !env.openaiApiKey &&
    !env.githubApiKey &&
    !env.kimiApiKey &&
    !env.pollinationsApiKey &&
    !env.ollamaEnabled
  ) {
    console.error(
      '[AI Provider] No provider API key is configured. Assistant chat will rely on anonymous fallback or return AI_PROVIDER_FAILURE.',
    );
  }
} else {
  if (!process.env.JWT_SECRET) {
    console.warn('SECURITY WARNING: JWT_SECRET env variable is not set. Using development default secret.');
  }
}
