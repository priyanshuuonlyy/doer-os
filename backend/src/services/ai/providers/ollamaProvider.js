import { env } from '../../../config/env.js';
import {
  createChatContract,
  parseJsonObject,
} from '../chatResponseContract.js';
import { runOllamaToolLoop } from '../../../connectors/toolRegistry.js';

function mapLanguageLabel(languageTag = 'en-IN') {
  if (languageTag === 'hi-IN') return 'Hindi';
  if (languageTag === 'hinglish') return 'Hinglish';
  return 'English (India)';
}

function buildPrompt({ input, language, mode, researchPacket }) {
  const system = [
    'You are Doer, an AI operator inside Doer OS.',
    `Always answer in ${mapLanguageLabel(language)}.`,
    'Return valid JSON only with this exact shape:',
    '{"answer":"string","insights":["string"],"followUps":["string"],"confidence":0.0}',
  ].join(' ');

  const researchContext =
    researchPacket?.results?.length
      ? `\nLive connected API data (use these verified facts & cite URLs only from here):\n${researchPacket.aiResponse ? `${researchPacket.aiResponse}\n` : ''}${researchPacket.results
          .slice(0, 4)
          .map((result, index) => `${index + 1}. [${result.source || result.publisher || 'API'}] ${result.title} — ${result.snippet || ''}${result.url ? ` (${result.url})` : ''}`)
          .join('\n')}`
      : '';

  return {
    system,
    user: `Mode: ${mode}\nUser request: ${input}${researchContext}`,
  };
}

export function createOllamaProvider() {
  return {
    id: 'ollama',
    isAvailable() {
      return Boolean(env.ollamaEnabled && env.ollamaBaseUrl);
    },
    async generate({ history = [], input, language, mode, researchPacket, enableTools = false }) {
      if (!env.ollamaBaseUrl) {
        throw new Error('Ollama provider is not configured.');
      }

      const prompt = buildPrompt({ input, language, mode, researchPacket });
      
      const messages = [
        { role: 'system', content: prompt.system },
        ...history.slice(-6).map(msg => ({
           role: msg.role === 'model' ? 'assistant' : msg.role,
           content: msg.content
        })),
        { role: 'user', content: prompt.user },
      ];

      if (enableTools) {
        try {
          const toolRun = await runOllamaToolLoop({
            baseUrl: env.ollamaBaseUrl,
            model: env.ollamaModel,
            messages,
            timeoutMs: env.ollamaTimeoutMs,
          });
          const rawContent = toolRun.message?.content?.trim() ?? '';
          const parsedTool = parseJsonObject(rawContent);
          const answer = parsedTool?.answer || rawContent || 'Completed connector actions.';
          return createChatContract({
            answer,
            confidence: typeof parsedTool?.confidence === 'number' ? parsedTool.confidence : 0.85,
            followUps: parsedTool?.followUps,
            input,
            insights: parsedTool?.insights,
            language,
            meta: {
              sourceCount: (researchPacket?.results?.length ?? 0) + toolRun.toolResults.length,
              localAi: true,
              toolCallsUsed: toolRun.toolResults.map((t) => t.name),
              visualCards: toolRun.visualCards,
              playerCommands: toolRun.playerCommands,
            },
            mode,
            model: env.ollamaModel,
            provider: 'ollama-tools',
            sources: researchPacket?.results ?? [],
          });
        } catch (error) {
          throw new Error(`Ollama tool-loop failed: ${error.message}`);
        }
      }

      try {
        const fetchOptions = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: env.ollamaModel,
            messages: messages,
            format: 'json',
            stream: false,
            options: {
              temperature: mode === 'brainstorm' ? 0.9 : 0.45,
            }
          })
        };
        if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
          fetchOptions.signal = AbortSignal.timeout(env.ollamaTimeoutMs);
        }

        const response = await fetch(`${env.ollamaBaseUrl}/chat`, fetchOptions);

        if (!response.ok) {
          const rawErr = await response.text().catch(() => '');
          throw new Error(`Ollama API error (${response.status}): ${rawErr.trim() || response.statusText}`);
        }

        const data = await response.json();
        const content = data.message?.content?.trim() ?? '';

        if (!content) {
          throw new Error('Ollama returned empty content.');
        }

        const parsed = parseJsonObject(content);

        if (parsed && typeof parsed.answer === 'string' && parsed.answer.trim()) {
          return createChatContract({
            answer: parsed.answer,
            confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.86,
            followUps: parsed.followUps,
            input,
            insights: parsed.insights,
            language,
            meta: {
              sourceCount: researchPacket?.results?.length ?? 0,
              localAi: true,
            },
            mode,
            model: env.ollamaModel,
            provider: 'ollama',
            sources: researchPacket?.results ?? [],
          });
        }

        return createChatContract({
          answer: content,
          confidence: 0.82,
          followUps: ['Tell me more', 'Give me an example'],
          input,
          insights: ['Local Ollama response'],
          language,
          meta: {
            sourceCount: researchPacket?.results?.length ?? 0,
            localAi: true,
          },
          mode,
          model: env.ollamaModel,
          provider: 'ollama',
          sources: researchPacket?.results ?? [],
        });
      } catch (error) {
        throw new Error(`Ollama connection failed: ${error.message}`);
      }
    },
  };
}
