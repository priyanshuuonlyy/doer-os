export function analyzeBehavior({
  last7DaySearches,
  last30DaySearches,
  widgetUsagePatterns,
  trendTopics,
}) {
  return {
    shortTermIntent: last7DaySearches.slice(0, 3),
    longTermThemes: last30DaySearches.slice(0, 5),
    hotWidgets: widgetUsagePatterns.slice(0, 4),
    matchedTrends: trendTopics.slice(0, 3),
  };
}
