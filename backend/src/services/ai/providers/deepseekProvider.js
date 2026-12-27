import { env } from '../../../config/env.js';
import {
  createChatContract,
  parseJsonObject,
} from '../chatResponseContract.js';

const DEEPSEEK_ENDPOINT_BASE = 'https://api.deepseek.com/v1';

function mapLanguageLabel(languageTag = 'en-IN') {
  if (languageTag === 'hi-IN') return 'Hindi';
  if (languageTag === 'hinglish') {
    return 'Hinglish: a natural Hindi-English mix in Roman script unless the user requests Devanagari';
  }
  return 'English (India)';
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

function buildUserPrompt({ input, mode, researchPacket }) {
  if (mode !== 'research' || !researchPacket) {
    return `User request:\n${input}`;
  }

  const sourceResults = Array.isArray(researchPacket.results) ? researchPacket.results : [];
  const sourceLines = sourceResults.slice(0, 5).map((result, index) => {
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

function buildHistoryMessages(history = []) {
  return history
    .filter((entry) => entry && typeof entry.content === 'string')
    .slice(-6)
    .map((entry) => ({
      role: entry.role === 'assistant' || entry.role === 'model' ? 'assistant' : 'user',
      content: entry.content,
    }));
}

async function callDeepSeek({ history = [], input, language, mode, researchPacket }) {
  const model = env.deepseekModel || 'deepseek-chat';
  const endpoint = `${DEEPSEEK_ENDPOINT_BASE}/chat/completions`;
  const requestBody = {
    model,
    messages: [
      {
        role: 'system',
        content: buildSystemPrompt({ language, mode }),
      },
      ...buildHistoryMessages(history),
      {
        role: 'user',
        content: buildUserPrompt({ input, mode, researchPacket }),
      },
    ],
    response_format: { type: 'json_object' },
    temperature: mode === 'brainstorm' ? 0.9 : mode === 'research' ? 0.25 : 0.55,
    max_tokens: mode === 'brainstorm' ? 900 : mode === 'research' ? 1100 : 700,
  };

  const requestOptions = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.deepseekApiKey}`,
    },
    body: JSON.stringify(requestBody),
  };

  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    requestOptions.signal = AbortSignal.timeout(12000);
  }

  const response = await fetch(endpoint, requestOptions);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      payload.error?.message ??
        payload.message ??
        `DeepSeek request failed with HTTP ${response.status}.`,
    );
  }

  const content = payload.choices?.[0]?.message?.content?.trim() ?? '';
  const parsed = parseJsonObject(content);

  if (!parsed) {
    throw new Error('DeepSeek returned an invalid JSON contract.');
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
      modelUsed: model,
    },
    mode,
    model,
    provider: 'deepseek',
    sources: researchPacket?.results ?? [],
  });
}

export function createDeepSeekProvider() {
  return {
    id: 'deepseek',
    isAvailable() {
      return Boolean(env.deepseekApiKey);
    },
    async generate(request) {
      return callDeepSeek(request);
    },
  };
}
