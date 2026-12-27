import { env } from '../../../config/env.js';
import {
  createChatContract,
  parseJsonObject,
} from '../chatResponseContract.js';

const GEMINI_ENDPOINT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function mapLanguageLabel(languageTag = 'en-IN') {
  if (languageTag === 'hi-IN') return 'Hindi';
  if (languageTag === 'hinglish') {
    return 'Hinglish: a natural Hindi-English mix in Roman script unless the user requests Devanagari';
  }
  return 'English (India)';
}

function selectModel(mode) {
  if (mode === 'research') {
    return env.geminiResearchModel;
  }

  if (mode === 'brainstorm') {
    return env.geminiBrainstormModel;
  }

  return env.geminiChatModel;
}

function buildSystemPrompt({ language, mode }) {
  const languageLabel = mapLanguageLabel(language);
  const modeDirective =
    mode === 'research'
      ? 'Research mode: prioritize accuracy, use the supplied source packet, and avoid unsupported claims.'
      : mode === 'brainstorm'
        ? 'Brainstorm mode: be creative, but keep ideas practical, organized, and useful.'
        : 'Chat mode: answer clearly, calmly, and directly.';

  return [
    'You are Doer, an advanced AI operator inside Doer OS.',
    `Always answer in ${languageLabel}.`,
    modeDirective,
    'Respond with valid JSON only.',
    'Use this exact object shape:',
    '{"answer":"string","insights":["string"],"followUps":["string"],"confidence":0.0}',
    'Do not include markdown fences or any text outside the JSON object.',
  ].join(' ');
}

function buildHistoryParts(history = []) {
  return history
    .filter((entry) => entry && typeof entry.content === 'string')
    .slice(-6)
    .map((entry) => ({
      role: entry.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: entry.content }],
    }));
}

function buildUserPrompt({ input, mode, researchPacket }) {
  if (mode !== 'research' || !researchPacket) {
    return `User request:\n${input}`;
  }

  const sourceLines = researchPacket.results.slice(0, 5).map((result, index) => {
    const label = result.validationLabel || result.trustLabel || 'Related';
    return [
      `${index + 1}. ${result.title}`,
      `Publisher: ${result.publisher || result.sourceName}`,
      `Signal: ${label}`,
      `Snippet: ${result.snippet}`,
      result.url ? `URL: ${result.url}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });

  return [
    `User request:\n${input}`,
    '',
    'Research packet:',
    researchPacket.aiResponse || '',
    ...sourceLines,
    '',
    'Instructions:',
    '- Build the answer from the research packet first.',
    '- Mention uncertainty if the sources are thin or contradictory.',
    '- Keep insights high-value and non-repetitive.',
  ]
    .filter(Boolean)
    .join('\n');
}

function extractCandidateText(payload = {}) {
  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  return parts
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('\n')
    .trim();
}

async function callGemini({ history, input, language, mode, researchPacket }) {
  const model = selectModel(mode);
  const endpoint = `${GEMINI_ENDPOINT_BASE}/${model}:generateContent`;
  const body = {
    contents: [
      ...buildHistoryParts(history),
      {
        role: 'user',
        parts: [{ text: buildUserPrompt({ input, mode, researchPacket }) }],
      },
    ],
    generationConfig: {
      maxOutputTokens: mode === 'brainstorm' ? 900 : 700,
      responseMimeType: 'application/json',
      temperature: mode === 'brainstorm' ? 0.9 : mode === 'research' ? 0.25 : 0.55,
    },
    systemInstruction: {
      parts: [{ text: buildSystemPrompt({ language, mode }) }],
    },
  };

  const fetchOptions = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': env.geminiApiKey,
    },
    body: JSON.stringify(body),
  };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    fetchOptions.signal = AbortSignal.timeout(12000);
  }

  const response = await fetch(endpoint, fetchOptions);

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const err = new Error(
      payload.error?.message ??
        `Gemini request failed with ${response.status}.`,
    );
    err.status = response.status;
    throw err;
  }

  const text = extractCandidateText(payload);
  const parsed = parseJsonObject(text);

  if (!parsed) {
    throw new Error('Gemini returned an invalid JSON contract.');
  }

  return createChatContract({
    answer: parsed.answer,
    confidence: parsed.confidence,
    followUps: parsed.followUps,
    input,
    insights: parsed.insights,
    language,
    meta: {
      sourceCount: researchPacket?.results?.length ?? 0,
    },
    mode,
    model,
    provider: 'gemini',
    sources: researchPacket?.results ?? [],
  });
}

export function createGeminiProvider() {
  return {
    id: 'gemini',
    isAvailable() {
      return Boolean(env.geminiApiKey);
    },
    async generate(request) {
      return callGemini(request);
    },
  };
}
