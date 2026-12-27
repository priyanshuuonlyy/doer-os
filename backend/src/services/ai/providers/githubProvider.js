import { env } from '../../../config/env.js';
import {
  createChatContract,
  parseJsonObject,
} from '../chatResponseContract.js';

function mapLanguageLabel(languageTag = 'en-IN') {
  if (languageTag === 'hi-IN') return 'Hindi';
  if (languageTag === 'hinglish') return 'Hinglish';
  return 'English (India)';
}

function buildPrompt({ input, language, mode, researchPacket }) {
  const system = [
    'You are Doer, an AI operator inside Doer OS.',
    `Always answer in ${mapLanguageLabel(language)}.`,
    'Return valid JSON only with this shape:',
    '{"answer":"string","insights":["string"],"followUps":["string"],"confidence":0.0}',
  ].join(' ');

  const researchContext =
    mode === 'research' && researchPacket
      ? `\nResearch packet:\n${researchPacket.aiResponse}\n${researchPacket.results
          .slice(0, 5)
          .map((result, index) => `${index + 1}. ${result.title} | ${result.snippet}`)
          .join('\n')}`
      : '';

  return {
    system,
    user: `Mode: ${mode}\nUser request: ${input}${researchContext}`,
  };
}

export function createGithubProvider() {
  return {
    id: 'github',
    isAvailable() {
      return Boolean(env.githubApiKey);
    },
    async generate({ history = [], input, language, mode, researchPacket }) {
      const endpoint = env.githubModelsOrg 
        ? `https://models.github.ai/orgs/${env.githubModelsOrg}/inference/chat/completions`
        : 'https://models.github.ai/inference/chat/completions';

      const prompt = buildPrompt({ input, language, mode, researchPacket });
      
      const fetchOptions = {
        method: 'POST',
        headers: {
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.githubApiKey}`,
          'x-github-api-version': env.githubApiVersion
        },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: prompt.system },
            ...history.slice(-6).map(h => ({ role: h.role, content: h.content })),
            { role: 'user', content: prompt.user },
          ],
          model: env.githubModel,
          response_format: { type: 'json_object' },
          temperature: mode === 'brainstorm' ? 0.9 : 0.45,
          max_tokens: 1000
        }),
      };
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        fetchOptions.signal = AbortSignal.timeout(10000);
      }

      const response = await fetch(endpoint, fetchOptions);

      // GitHub returns plain-text for 401/403 or invalid token scopes — handle gracefully
      const rawText = await response.text();
      let payload = null;
      try { payload = JSON.parse(rawText); } catch { /* non-JSON body */ }

      if (!response.ok) {
        const msg = payload?.error?.message || rawText.trim() || `GitHub Models HTTP ${response.status}`;
        const err = new Error(msg);
        err.status = response.status;
        throw err;
      }

      if (!payload || typeof payload !== 'object') {
        const err = new Error(
          `GitHub Models returned non-JSON response (${rawText.trim().slice(0, 40) || 'empty'}). Check GITHUB_TOKEN scope/access.`,
        );
        err.isAuthOrEndpointError = true;
        throw err;
      }

      const content = payload?.choices?.[0]?.message?.content?.trim() ?? '';
      if (!content) {
        throw new Error('GitHub Models returned no completion choices.');
      }
      const parsed = parseJsonObject(content);

      if (!parsed) {
        throw new Error('GitHub Models returned an invalid JSON contract.');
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
        model: env.githubModel,
        provider: 'github',
        sources: researchPacket?.results ?? [],
      });
    },
  };
}
