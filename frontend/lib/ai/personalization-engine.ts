import type { DashboardBootstrapPayload } from '../../../shared/contracts/dashboard-contract';

export interface PersonalizationSignals {
  last7DaySearches: string[];
  last30DaySearches: string[];
  widgetUsagePatterns: Array<{ widgetId: string; score: number }>;
  trendTopics: string[];
}

export function buildPersonalizationSummary(
  signals: PersonalizationSignals,
): DashboardBootstrapPayload['personalization'] {
  const topicHeadlines = signals.last7DaySearches.slice(0, 3);
  const themeHeadlines = signals.last30DaySearches.slice(0, 4);
  const recommendedWidgets = signals.widgetUsagePatterns
    .sort((left, right) => right.score - left.score)
    .slice(0, 3)
    .map((entry) => entry.widgetId);

  return {
    last7DaysTopics: topicHeadlines,
    last30DaysThemes: themeHeadlines,
    recommendedWidgets,
    focusMode: signals.trendTopics[0],
  };
}
