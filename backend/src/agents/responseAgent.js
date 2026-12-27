/**
 * Doer OS - Response Agent
 * Concise prompt builder combining strictly the 3-sentence rolling summary
 * and top-2 retrieved memory chunks, then dispatching to the configured LLM tier.
 */
import { generateStructuredAssistantResponse } from '../services/ai/providerAdapter.js';
import { env } from '../config/env.js';
import { estimateTokens } from './piiMasker.js';

/**
 * Builds a minimal, low-token prompt packet without duplicating raw history.
 */
export function buildConcisePrompt({
  input = '',
  rollingSummary = '',
  memorySnippets = [],
  liveResults = [],
  routeTier = 'simple',
  language = 'en-IN',
  mode = 'chat',
} = {}) {
  const sections = [];

  if (rollingSummary?.trim()) {
    sections.push(`[Summary]: ${rollingSummary.trim()}`);
  }

  const topTwo = Array.isArray(memorySnippets) ? memorySnippets.slice(0, 2) : [];
  if (topTwo.length > 0) {
    const snippetLines = topTwo.map((item) => {
      const prefix = item.verified || item.source === 'user_correction' ? '[Verified correction] ' : '';
      return `- ${prefix}${item.content}`;
    });
    sections.push(`[Memory]:\n${snippetLines.join('\n')}`);
  }

  const topLive = Array.isArray(liveResults) ? liveResults.slice(0, 4) : [];
  if (topLive.length > 0) {
    const liveLines = topLive.map((item) => {
      const src = item.source || item.publisher || 'OpenAPI';
      const snip = `${item.snippet || item.description || ''}`.slice(0, 140);
      return `- [${src}] ${item.title}${snip ? `: ${snip}` : ''}${item.url ? ` (${item.url})` : ''}`;
    });
    sections.push(`[Live API Data]:\n${liveLines.join('\n')}`);
  }

  const compactRule =
    topLive.length > 0
      ? '[Style]: Ground your answer in [Live API Data]. Do not claim APIs are disconnected; never invent URLs or DOIs.'
      : routeTier === 'simple'
        ? '[Style]: Reply concisely and directly.'
        : mode === 'research'
          ? '[Style]: Synthesize facts accurately with key takeaways.'
          : '[Style]: Be accurate, clear, and concise.';

  sections.push(compactRule);
  sections.push(`[Query]: ${input.trim()}`);

  const enrichedInput = sections.join('\n');
  const promptTokensEstimated = estimateTokens(enrichedInput);

  return {
    enrichedInput,
    promptTokensEstimated,
    contextUsed: [
      ...topTwo.map((item) =>
        item.verified || item.source === 'user_correction' ? `[Correction] ${item.content}` : item.content,
      ),
      ...topLive.slice(0, 2).map((item) => `[Live:${item.source || 'API'}] ${item.title}`),
    ],
    language,
    // Keep history empty whenever rolling summary already condenses prior turns.
    prunedHistory: [],
  };
}

export function createResponseAgent({
  modelCaller = generateStructuredAssistantResponse,
} = {}) {
  async function generate({
    input = '',
    rollingSummary = '',
    memorySnippets = [],
    liveResults = [],
    routeTier = 'simple',
    modelHint = 'primary',
    language = 'en-IN',
    mode = 'chat',
    model,
    researchPacket = null,
    sessionId = 'session_1',
    pruningTokensSaved = 0,
  } = {}) {
    const promptPacket = buildConcisePrompt({
      input,
      rollingSummary,
      memorySnippets,
      liveResults,
      routeTier,
      language,
      mode,
    });

    // Tiered routing: prefer small/local Ollama model on simple queries when available
    const effectiveModel =
      model || (modelHint === 'ollama' && env.ollamaEnabled ? 'ollama' : undefined);

    const effectiveResearchPacket =
      researchPacket?.results?.length
        ? researchPacket
        : liveResults.length > 0
          ? {
              aiResponse: `Connected live APIs returned ${liveResults.length} grounded items.`,
              results: liveResults.slice(0, 4).map((item, i) => ({
                id: item.id || `live-${i + 1}`,
                title: item.title || 'Live Result',
                publisher: item.source || item.publisher || 'Open API',
                source: item.source || item.publisher || 'Open API',
                snippet: `${item.snippet || item.description || ''}`.slice(0, 260),
                url: item.url || item.imageUrl || '',
                validationLabel: 'Live API',
              })),
            }
          : null;

    const response = await modelCaller({
      input: promptPacket.enrichedInput,
      mode,
      history: promptPacket.prunedHistory,
      language,
      model: effectiveModel,
      researchPacket: effectiveResearchPacket,
      sessionId,
    });

    if (response?.success === false) {
      return response;
    }

    const answerTokens = estimateTokens(response?.answer || '');
    const tokensEstimated = promptPacket.promptTokensEstimated + answerTokens;
    const liveSources = [...new Set(liveResults.map((r) => r.source).filter(Boolean))];

    return {
      ...response,
      input: `${input}`.trim(),
      sources: response?.sources?.length ? response.sources : effectiveResearchPacket?.results ?? [],
      meta: {
        ...(response.meta || {}),
        routeTier,
        cacheHit: false,
        contextUsed: promptPacket.contextUsed,
        memoryHits: memorySnippets.length,
        liveKnowledgeHits: liveResults.length,
        liveKnowledgeSources: liveSources,
        rollingSummaryApplied: Boolean(rollingSummary),
        tokensEstimated,
        pruningTokensSaved,
        tokensSaved: pruningTokensSaved,
      },
    };
  }

  return {
    buildConcisePrompt,
    generate,
  };
}
