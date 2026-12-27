export interface ModelPricing {
  inputCostPerMillion: number;  // In USD
  outputCostPerMillion: number; // In USD
}

export const MODEL_PRICING_REGISTRY: Record<string, ModelPricing> = {
  'gpt-4o-mini': {
    inputCostPerMillion: 0.15,
    outputCostPerMillion: 0.60,
  },
  'gpt-4o': {
    inputCostPerMillion: 2.50,
    outputCostPerMillion: 10.00,
  },
  'openai/gpt-4o-mini': {
    inputCostPerMillion: 0.15,
    outputCostPerMillion: 0.60,
  },
  'openai/gpt-4o': {
    inputCostPerMillion: 2.50,
    outputCostPerMillion: 10.00,
  },
  'gemini-1.5-flash': {
    inputCostPerMillion: 0.075,
    outputCostPerMillion: 0.30,
  },
  'gemini-1.5-pro': {
    inputCostPerMillion: 1.25,
    outputCostPerMillion: 5.00,
  },
  'default': {
    inputCostPerMillion: 0.15, // Fallback to gpt-4o-mini rates
    outputCostPerMillion: 0.60,
  }
};

/**
 * Estimates token count from string length (roughly 4 characters per token).
 */
export function estimateTokenCount(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

/**
 * Calculates USD cost and token breakdown for a given model run.
 */
export function calculateTokenCost(
  model: string,
  inputTokensOrText: number | string,
  outputTokensOrText: number | string
): {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUSD: number;
} {
  const normalizedModel = model.toLowerCase();
  const pricing = MODEL_PRICING_REGISTRY[normalizedModel] || MODEL_PRICING_REGISTRY['default'];

  const inputTokens = typeof inputTokensOrText === 'string'
    ? estimateTokenCount(inputTokensOrText)
    : inputTokensOrText;

  const outputTokens = typeof outputTokensOrText === 'string'
    ? estimateTokenCount(outputTokensOrText)
    : outputTokensOrText;

  const inputCost = (inputTokens / 1_000_000) * pricing.inputCostPerMillion;
  const outputCost = (outputTokens / 1_000_000) * pricing.outputCostPerMillion;
  const costUSD = Number((inputCost + outputCost).toFixed(8));

  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    costUSD,
  };
}
