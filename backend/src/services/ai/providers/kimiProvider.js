import { env } from '../../../config/env.js';
import {
  createChatContract,
  parseJsonObject,
} from '../chatResponseContract.js';

const KIMI_ENDPOINT = 'https://api.moonshot.cn/v1/chat/completions';

function mapLanguageLabel(languageTag = 'en-IN') {
  if (languageTag === 'hi-IN') return 'Hindi';
  if (languageTag === 'hinglish') return 'Hinglish';
  return 'English (India)';
}

function buildPrompt({ input, language, mode, researchPacket }) {
  const system = [
    'You are Doer, an advanced AI operator inside Doer OS.',
    `Always answer in ${mapLanguageLabel(language)}.`,
    mode === 'research'
      ? 'Research mode: prioritize accuracy, use supplied source data, avoid unsupported claims.'
      : mode === 'brainstorm'
      ? 'Brainstorm mode: be creative, practical, and organized.'
      : 'Chat mode: answer clearly, calmly, and directly.',
    'Return ONLY valid JSON — no markdown fences, no extra text.',
    'Required shape: {"answer":"string","insights":["string"],"followUps":["string"],"confidence":0.0}',
  ].join(' ');

  const researchContext =
    mode === 'research' && researchPacket
      ? `\nResearch packet:\n${researchPacket.aiResponse ?? ''}\n${researchPacket.results
          .slice(0, 5)
          .map((r, i) => `${i + 1}. ${r.title} | ${r.snippet}`)
          .join('\n')}`
      : '';

  return {
    system,
    user: `Mode: ${mode}\nUser request: ${input}${researchContext}`,
  };
}

export function createKimiProvider() {
  return {
    id: 'kimi',
    isAvailable() {
      return Boolean(env.kimiApiKey);
    },
    async generate({ history = [], input, language, mode, researchPacket }) {
      const prompt = buildPrompt({ input, language, mode, researchPacket });
      const model = env.kimiModel;

      const fetchOptions = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.kimiApiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: prompt.system },
            ...history.slice(-6).map((h) => ({ role: h.role, content: h.content })),
            { role: 'user', content: prompt.user },
          ],
          temperature: mode === 'brainstorm' ? 0.9 : mode === 'research' ? 0.25 : 0.55,
          max_tokens: 1000,
          response_format: { type: 'json_object' },
        }),
      };
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        fetchOptions.signal = AbortSignal.timeout(10000);
      }

      const response = await fetch(KIMI_ENDPOINT, fetchOptions);

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        const err = new Error(
          payload.error?.message ?? `Kimi request failed with HTTP ${response.status}.`,
        );
        err.status = response.status;
        throw err;
      }

      const content = payload.choices?.[0]?.message?.content?.trim() ?? '';
      const parsed = parseJsonObject(content);

      if (!parsed) {
        throw new Error('Kimi returned an invalid JSON contract.');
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
        provider: 'kimi',
        sources: researchPacket?.results ?? [],
      });
    },
  };
}
