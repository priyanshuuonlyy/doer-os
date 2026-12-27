import { env } from '../../../config/env.js';
import {
  createChatContract,
  parseJsonObject,
} from '../chatResponseContract.js';

const POLLINATIONS_CLASSIC_ENDPOINT = 'https://text.pollinations.ai/openai';
const POLLINATIONS_GEN_ENDPOINT = 'https://gen.pollinations.ai/v1/chat/completions';

function mapLanguageLabel(languageTag = 'en-IN') {
  if (languageTag === 'hi-IN' || languageTag === 'hindi') return 'Hindi';
  if (languageTag === 'hinglish') return 'Hinglish';
  return 'English (India)';
}

export function createPollinationsProvider() {
  return {
    id: 'pollinations',
    isAvailable() {
      return env.nodeEnv !== 'test';
    },
    async generate({ history = [], input, language, mode = 'chat', researchPacket }) {
      const languageLabel = mapLanguageLabel(language);
      const hasApiKey = Boolean(env.pollinationsApiKey);
      const endpoint = hasApiKey ? POLLINATIONS_GEN_ENDPOINT : POLLINATIONS_CLASSIC_ENDPOINT;
      const model = env.pollinationsModel || 'openai-fast';

      const systemInstruction = [
        'You are Doer, an intelligent, concise AI operator inside Doer OS (a futuristic cosmic workspace).',
        `Always answer in ${languageLabel}.`,
        mode === 'research'
          ? 'Research mode: prioritize factual accuracy, synthesize supplied sources clearly, and highlight key takeaways.'
          : mode === 'brainstorm'
            ? 'Brainstorm mode: generate creative, structured, practical ideas.'
            : 'Chat mode: answer warmly, clearly, and directly using clean markdown where helpful.',
        'Respond with valid JSON ONLY (no markdown code fences around the JSON) using this exact schema:',
        '{"answer":"string","insights":["string"],"followUps":["string"],"confidence":0.92}',
      ].join(' ');

      const researchContext =
        mode === 'research' && researchPacket?.results?.length
          ? `\n\nResearch sources:\n${researchPacket.results
              .slice(0, 5)
              .map((r, i) => `${i + 1}. ${r.title}: ${r.snippet || ''}`)
              .join('\n')}`
          : '';

      const messages = [
        { role: 'system', content: systemInstruction },
        ...history
          .filter((entry) => entry && typeof entry.content === 'string')
          .slice(-6)
          .map((entry) => ({
            role: entry.role === 'assistant' ? 'assistant' : 'user',
            content: entry.content,
          })),
        {
          role: 'user',
          content: `${input}${researchContext}`,
        },
      ];

      const headers = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (hasApiKey) {
        headers.Authorization = `Bearer ${env.pollinationsApiKey}`;
      }

      const requestBody = {
        model,
        messages,
      };
      // Classic anonymous endpoint rejects temperature on openai-fast; only pass it with an API key
      if (hasApiKey) {
        requestBody.temperature = mode === 'brainstorm' ? 0.85 : mode === 'research' ? 0.3 : 0.55;
      }

      const fetchOptions = {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody),
      };
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        fetchOptions.signal = AbortSignal.timeout(15000);
      }

      const response = await fetch(endpoint, fetchOptions);
      const rawBody = await response.text();
      let payload = null;
      try {
        payload = rawBody ? JSON.parse(rawBody) : null;
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const msg =
          payload?.error?.message ||
          payload?.message ||
          rawBody.trim() ||
          `Pollinations OpenAI endpoint returned HTTP ${response.status}`;
        const err = new Error(msg);
        err.status = response.status;
        if (response.status === 503 || response.status === 429) {
          err.retryAfterMs = 12000;
        }
        throw err;
      }

      if (!payload || typeof payload !== 'object') {
        throw new Error('Pollinations returned a non-JSON completion payload.');
      }

      const rawContent = payload.choices?.[0]?.message?.content?.trim() ?? '';
      if (!rawContent) {
        throw new Error('Pollinations returned an empty completion.');
      }

      const parsed = parseJsonObject(rawContent);
      const modelUsed = payload.model || model;
      if (parsed && typeof parsed.answer === 'string' && parsed.answer.trim()) {
        return createChatContract({
          answer: parsed.answer,
          confidence: parsed.confidence ?? 0.9,
          followUps: parsed.followUps ?? [],
          input,
          insights: parsed.insights ?? [],
          language,
          meta: {
            modelUsed,
            sourceCount: researchPacket?.results?.length ?? 0,
          },
          mode,
          model: modelUsed,
          provider: 'pollinations',
          sources: researchPacket?.results ?? [],
        });
      }

      return createChatContract({
        answer: rawContent,
        confidence: 0.86,
        followUps: ['Tell me more', 'Turn this into an action plan'],
        input,
        insights: ['Live cloud AI response'],
        language,
        meta: {
          modelUsed,
          sourceCount: researchPacket?.results?.length ?? 0,
        },
        mode,
        model: modelUsed,
        provider: 'pollinations',
        sources: researchPacket?.results ?? [],
      });
    },
  };
}
