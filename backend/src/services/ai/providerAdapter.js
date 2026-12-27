import { createDeepSeekProvider } from './providers/deepseekProvider.js';
import { createGeminiProvider } from './providers/geminiProvider.js';
import { createGithubProvider } from './providers/githubProvider.js';
import { createKimiProvider } from './providers/kimiProvider.js';
import { createOllamaProvider } from './providers/ollamaProvider.js';
import { createOpenAIProvider } from './providers/openaiProvider.js';
import { createPollinationsProvider } from './providers/pollinationsProvider.js';
import { createQwenProvider } from './providers/qwenProvider.js';

const providers = {
  qwen: createQwenProvider(),
  deepseek: createDeepSeekProvider(),
  gemini: createGeminiProvider(),
  openai: createOpenAIProvider(),
  github: createGithubProvider(),
  kimi: createKimiProvider(),
  ollama: createOllamaProvider(),
  pollinations: createPollinationsProvider(),
};

const basePriority = ['qwen', 'deepseek', 'gemini'];
const liveExtendedPriority = [
  'ollama',
  'qwen',
  'deepseek',
  'gemini',
  'openai',
  'github',
  'kimi',
  'pollinations',
];

const priorityMap = {
  research: basePriority,
  brainstorm: basePriority,
  chat: basePriority,
};

const providerHealth = new Map();

function classifyProviderCooldownMs(error) {
  const status = error?.status;
  const msg = `${error?.message ?? ''}`;

  if (
    status === 401 ||
    status === 403 ||
    error?.isAuthOrEndpointError ||
    (status === 429 && /credit|quota|billing/i.test(msg))
  ) {
    return 5 * 60 * 1000;
  }

  if (status === 429 || (status === 503 && /retry after|rate|limit/i.test(msg))) {
    return error?.retryAfterMs || 12000;
  }

  return 30 * 1000;
}

function prioritizeByRequestedModel(order, requestedModel = '') {
  const normalized = `${requestedModel}`.toLowerCase().trim();
  if (!normalized) {
    return order;
  }

  let preferred = [];
  if (normalized.includes('gemini')) preferred = ['gemini'];
  else if (normalized.includes('gpt') || normalized.includes('openai')) preferred = ['openai', 'github'];
  else if (normalized.includes('deepseek')) preferred = ['deepseek'];
  else if (normalized.includes('qwen')) preferred = ['qwen'];
  else if (normalized.includes('kimi') || normalized.includes('moonshot')) preferred = ['kimi'];
  else if (normalized.includes('llama') || normalized.includes('ollama') || normalized.includes('local')) preferred = ['ollama'];
  else if (normalized.includes('pollinations')) preferred = ['pollinations'];

  if (!preferred.length) {
    return order;
  }

  const preferredSet = new Set(preferred);
  return [...preferred.filter((id) => order.includes(id)), ...order.filter((id) => !preferredSet.has(id))];
}

function createProviderFailureResponse() {
  return {
    success: false,
    errorType: 'AI_PROVIDER_FAILURE',
    message: 'AI service temporarily unavailable.',
  };
}

function logProviderWarning(providerId, error, cooldownMs) {
  const cooldownNote = cooldownMs ? ` (cooldown ${Math.round(cooldownMs / 1000)}s)` : '';
  console.warn(`[AI Provider] ${providerId} failed${cooldownNote}: ${error?.message ?? String(error)}`);
}

export function resetProviderHealth() {
  providerHealth.clear();
}

export function getProviderHealthStatus() {
  const now = Date.now();
  return liveExtendedPriority.map((id) => {
    const provider = providers[id];
    const health = providerHealth.get(id);
    const available = Boolean(provider && provider.isAvailable());
    const inCooldown = Boolean(health && health.cooldownUntil > now);

    return {
      id,
      available,
      status: !available ? 'unconfigured' : inCooldown ? 'cooldown' : 'healthy',
      cooldownRemainingMs: inCooldown ? health.cooldownUntil - now : 0,
      reason: inCooldown ? health.reason : '',
    };
  });
}

export async function generateStructuredAssistantResponse(request) {
  const mode = request.mode ?? 'chat';
  const isTestMode = process.env.NODE_ENV === 'test';
  const circuitBreakerEnabled = !isTestMode || request._enableCircuitBreaker === true;

  let priorityOrder = isTestMode
    ? (priorityMap[mode] ?? priorityMap.chat)
    : liveExtendedPriority;

  if (!isTestMode && request.model) {
    priorityOrder = prioritizeByRequestedModel(priorityOrder, request.model);
  }

  const configuredProviders = priorityOrder
    .map((id) => providers[id])
    .filter((provider) => provider && provider.isAvailable());

  if (!configuredProviders.length) {
    console.warn(
      '[AI Provider] No live AI providers are configured. Check QWEN_API_KEY, DEEPSEEK_API_KEY, and GEMINI_API_KEY.',
    );
    return createProviderFailureResponse();
  }

  const now = Date.now();
  const activeProviders = circuitBreakerEnabled
    ? configuredProviders.filter((provider) => {
        const health = providerHealth.get(provider.id);
        return !health || health.cooldownUntil <= now;
      })
    : configuredProviders;

  if (!activeProviders.length) {
    return createProviderFailureResponse();
  }

  const failedProviders = [];

  for (const provider of activeProviders) {
    try {
      const response = await provider.generate(request);

      if (circuitBreakerEnabled) {
        providerHealth.set(provider.id, {
          status: 'healthy',
          cooldownUntil: 0,
          reason: '',
          failures: 0,
          lastErrorAt: 0,
        });
      }

      if (failedProviders.length > 0 || (isTestMode && provider.id !== 'qwen')) {
        return {
          ...response,
          isFallback: true,
          meta: {
            ...(response.meta ?? {}),
            fallbackProvider: provider.id,
          },
        };
      }

      return response;
    } catch (error) {
      failedProviders.push(provider.id);
      if (circuitBreakerEnabled) {
        const cooldownMs = classifyProviderCooldownMs(error);
        const prev = providerHealth.get(provider.id);
        providerHealth.set(provider.id, {
          status: 'cooldown',
          cooldownUntil: Date.now() + cooldownMs,
          reason: error?.message ?? String(error),
          failures: (prev?.failures ?? 0) + 1,
          lastErrorAt: Date.now(),
        });
        logProviderWarning(provider.id, error, cooldownMs);
      } else {
        logProviderWarning(provider.id, error, 0);
      }
    }
  }

  return createProviderFailureResponse();
}
