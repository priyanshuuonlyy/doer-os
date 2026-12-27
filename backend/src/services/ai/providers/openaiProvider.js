import OpenAI from 'openai';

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

/** Select the optimal OpenAI model based on task mode */
function selectModel(mode) {
  switch (mode) {
    case 'research':
      return env.openaiResearchModel ?? env.openaiModel;
    case 'brainstorm':
      return env.openaiBrainstormModel ?? env.openaiModel;
    default:
      return env.openaiModel;
  }
}

function getOpenAIClient() {
  if (!env.openaiApiKey) {
    return null;
  }

  return new OpenAI({
    apiKey: env.openaiApiKey,
    timeout: 12000,
    maxRetries: 0,
  });
}

function buildPrompt({ input, language, mode, researchPacket }) {
  const languageLabel = mapLanguageLabel(language);

  const modeInstructions = {
    chat: [
      `You are Doer, a world-class AI assistant built into Doer OS.`,
      `Answer in ${languageLabel}. Be concise, structured, and insightful.`,
      `If the user greets you, respond warmly and briefly.`,
      `Use markdown formatting: **bold** for emphasis, bullet points for lists, \`code\` for technical terms.`,
      `Always provide actionable, specific answers.`,
    ].join(' '),

    research: [
      `You are Doer, an elite research assistant with deep analytical capabilities.`,
      `Answer in ${languageLabel}. Provide comprehensive, well-structured research responses.`,
      `Cite sources when available. Break complex topics into clear sections.`,
      `Use markdown formatting extensively: headers, lists, bold, code blocks.`,
      `Cross-reference multiple perspectives and highlight key findings.`,
      `Provide confidence levels for claims and note areas of uncertainty.`,
    ].join(' '),

    brainstorm: [
      `You are Doer, a creative brainstorming partner with divergent thinking capabilities.`,
      `Answer in ${languageLabel}. Generate innovative, unexpected ideas.`,
      `Think laterally — combine concepts from different domains.`,
      `Format ideas clearly with numbered lists and bold titles.`,
      `For each idea, provide: the core concept, why it could work, and a concrete first step.`,
      `Push boundaries — include both practical and ambitious ideas.`,
    ].join(' '),
  };

  const system = [
    modeInstructions[mode] ?? modeInstructions.chat,
    'Return valid JSON only with this shape:',
    '{"answer":"string (use markdown formatting)","insights":["string"],"followUps":["string"],"confidence":0.0}',
  ].join('\n');

  const researchContext =
    mode === 'research' && researchPacket
      ? `\nResearch context from live sources:\n${researchPacket.aiResponse ?? ''}\n${researchPacket.results
          .slice(0, 8)
          .map((result, index) => `${index + 1}. ${result.title} | ${result.snippet}`)
          .join('\n')}`
      : '';

  return {
    system,
    user: `Mode: ${mode}\nUser request: ${input}${researchContext}`,
  };
}

export function createOpenAIProvider() {
  return {
    id: 'openai',
    isAvailable() {
      return Boolean(env.openaiApiKey);
    },
    async generate({ history = [], input, language, mode, researchPacket }) {
      const client = getOpenAIClient();

      if (!client) {
        throw new Error('OpenAI provider is not configured.');
      }

      const model = selectModel(mode);
      const prompt = buildPrompt({ input, language, mode, researchPacket });

      // Use higher temperature for brainstorm, lower for research precision
      const temperature =
        mode === 'brainstorm' ? 0.9 : mode === 'research' ? 0.3 : 0.5;

      // Use more tokens for research depth
      const maxTokens = mode === 'research' ? 4096 : mode === 'brainstorm' ? 3000 : 2048;

      const completion = await client.chat.completions.create({
        messages: [
          { role: 'system', content: prompt.system },
          ...history.slice(-8),
          { role: 'user', content: prompt.user },
        ],
        model,
        response_format: { type: 'json_object' },
        temperature,
        max_tokens: maxTokens,
      });

      const content = completion.choices[0]?.message?.content?.trim() ?? '';
      const parsed = parseJsonObject(content);

      if (!parsed) {
        throw new Error('OpenAI returned an invalid JSON contract.');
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
          tokensUsed: completion.usage?.total_tokens ?? 0,
        },
        mode,
        model,
        provider: 'openai',
        sources: researchPacket?.results ?? [],
      });
    },
  };
}
