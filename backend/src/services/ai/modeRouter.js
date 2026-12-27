const RESEARCH_PATTERNS = [
  /\blatest\b/i,
  /\bnews\b/i,
  /\bresearch\b/i,
  /\bfind\b/i,
  /\bsearch\b/i,
  /\bcompare\b/i,
  /\bdata\b/i,
  /\bsource\b/i,
  /\btrend\b/i,
  /\bupdate\b/i,
  /\bweather\b/i,
  /\bwhy\b.*\bhappen/i,
];

const BRAINSTORM_PATTERNS = [
  /\bbrainstorm\b/i,
  /\bidea\b/i,
  /\bcreative\b/i,
  /\bstrategy\b/i,
  /\bconcept\b/i,
  /\boptions\b/i,
  /\bname\b/i,
  /\btagline\b/i,
  /\bcampaign\b/i,
  /\bwhat if\b/i,
  /\bcan we\b/i,
  /\bshould we\b/i,
];

export function detectAssistantMode(input = '') {
  const text = `${input}`.trim();

  if (!text) {
    return 'chat';
  }

  if (RESEARCH_PATTERNS.some((pattern) => pattern.test(text))) {
    return 'research';
  }

  if (BRAINSTORM_PATTERNS.some((pattern) => pattern.test(text))) {
    return 'brainstorm';
  }

  return 'chat';
}
