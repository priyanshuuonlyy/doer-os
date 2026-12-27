import { searchFederatedResults } from './federatedSearchService.js';
import { detectAssistantMode } from './ai/modeRouter.js';
import { generateStructuredAssistantResponse } from './ai/providerAdapter.js';
import { logGlobalInteraction } from './globalDatasetService.js';
import { routeAgentRequest } from './agentRouter.js';

const interactionStore = new Map();

function mapLanguageLabel(languageTag) {
  if (languageTag === 'hi-IN') return 'Hindi';
  if (languageTag === 'hinglish') return 'Hinglish';
  return 'English (India)';
}

export function detectLanguage(text = '', fallback = 'en-IN') {
  const normalized = `${text}`.toLowerCase();
  const hasDevanagari = /[\u0900-\u097f]/.test(normalized);
  const hasHindiWords = /(hai|hain|nahi|kya|kr|karna|mujhe|tum|aap|bhai|haan|kyu|kyon|kaise)/.test(
    normalized,
  );

  if (hasDevanagari || hasHindiWords) {
    return 'hi-IN';
  }

  return fallback;
}

export function detectIntent(text = '') {
  const normalized = `${text}`.toLowerCase();

  if (/^(hi|hello|hey|hii|namaste|hola)$/.test(normalized.trim())) return 'chat';
  if (/how are you|kya haal|kaise ho|kya kar rahe ho|what's up/.test(normalized))
    return 'chat';

  if (/play|music|song|video|youtube|gaana/.test(normalized)) return 'media';
  if (/run|execute|do this|trigger/.test(normalized)) return 'run';
  if (/search|find|research|lookup/.test(normalized)) return 'research';
  if (/email|gmail|inbox/.test(normalized)) return 'apps';
  if (/voice|speak|listen/.test(normalized)) return 'voice';

  return 'chat';
}

function buildSystemPrompt(languageTag) {
  const languageLabel = mapLanguageLabel(languageTag);

  return `
You are Doer AI, an intelligent, calm assistant.

Rules:
- Always respond in ${languageLabel}.
- Be concise, structured, and helpful.
- If the task requires action, propose a clear step-by-step plan.
- If the request is unclear, ask for a brief clarification.
- Keep responses professional, avoid filler.

Language modes supported:
- English (India)
- Hinglish (mix Hindi + English)
- Hindi (Devanagari)
`;
}

function getInteractionHistory(sessionId, limit = 5) {
  const history = interactionStore.get(sessionId) ?? [];
  return history.slice(-limit);
}

function recordInteraction(sessionId, { input, response, language }) {
  const history = interactionStore.get(sessionId) ?? [];
  const next = [
    ...history,
    {
      input,
      response,
      language,
      timestamp: new Date().toISOString(),
    },
  ].slice(-10);

  interactionStore.set(sessionId, next);
}

function sanitizeClientHistory(clientHistory = []) {
  if (!Array.isArray(clientHistory)) {
    return [];
  }

  return clientHistory
    .filter((entry) => entry && typeof entry.content === 'string' && entry.content.trim())
    .slice(-6)
    .map((entry) => ({
      role: entry.role === 'assistant' ? 'assistant' : 'user',
      content: entry.content.trim().slice(0, 2000),
    }));
}

export async function handleAIOrchestrator({
  input,
  language,
  sessionId = 'anonymous',
  model,
  history: clientHistory = [],
}) {
  const languageTag = language ?? detectLanguage(input);
  const mode = detectAssistantMode(input);

  const serverHistory = getInteractionHistory(sessionId, 3).flatMap((entry) => [
    { role: 'user', content: entry.input },
    { role: 'assistant', content: entry.response },
  ]);
  const history = serverHistory.length ? serverHistory : sanitizeClientHistory(clientHistory);

  let researchPacket = null;
  if (mode === 'research' && `${input ?? ''}`.trim()) {
    try {
      researchPacket = await Promise.race([
        searchFederatedResults(input),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Research timeout')), 4000),
        ),
      ]);
    } catch {
      researchPacket = null;
    }
  }

  // Delegate the request execution and routing logic directly to the unified Agent Router
  const response = await routeAgentRequest({
    input,
    language: languageTag,
    sessionId,
    mode,
    history,
    model,
    researchPacket,
  });

  if (response?.success === false) {
    return response;
  }

  // Log the interaction history
  if (typeof response?.answer === 'string' && response.answer.trim()) {
    recordInteraction(sessionId, {
      input,
      language: languageTag,
      response: response.answer,
    });

    logGlobalInteraction(input, response.answer);
  }

  return {
    ...response,
    language: languageTag,
  };
}
