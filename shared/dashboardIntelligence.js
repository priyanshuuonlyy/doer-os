import { createDashboardSeed } from './dashboardSchema.js';

function toTimestamp(value) {
  return value ? new Date(value).getTime() : 0;
}

function mergeRecords(current, incoming) {
  const currentScore = toTimestamp(current?.updatedAt);
  const incomingScore = toTimestamp(incoming?.updatedAt);
  const newest = incomingScore >= currentScore ? incoming : current;
  const oldest = newest === incoming ? current : incoming;

  return {
    ...oldest,
    ...newest,
    notifications: Math.max(
      current?.notifications ?? 0,
      incoming?.notifications ?? 0,
    ),
  };
}

export function dedupeCollection(items, keySelector = (item) => item.id) {
  const registry = new Map();

  for (const item of items) {
    const key = keySelector(item);

    if (!registry.has(key)) {
      registry.set(key, item);
      continue;
    }

    registry.set(key, mergeRecords(registry.get(key), item));
  }

  return [...registry.values()];
}

export function buildDynamicEventWidgets(newsSignals = []) {
  return newsSignals
    .filter((signal) => signal.priority >= 0.9)
    .map((signal) => ({
      id: `event-${signal.id}`,
      title: `${signal.category} event`,
      type: 'event',
      value: signal.title,
      detail: signal.summary,
      priority: signal.priority,
      updatedAt: signal.updatedAt,
      temporary: true,
    }));
}

function scoreSignalAffinity(signal, recentInterests) {
  const interestPool = recentInterests.map((item) => item.toLowerCase());
  const topicPool = signal.topics.map((item) => item.toLowerCase());
  const matchedTopics = topicPool.filter((topic) =>
    interestPool.some(
      (interest) => interest.includes(topic) || topic.includes(interest),
    ),
  );

  return Number((matchedTopics.length / Math.max(topicPool.length, 1)).toFixed(2));
}

function joinReadableList(items = []) {
  if (items.length <= 1) {
    return items[0] ?? '';
  }

  if (items.length === 2) {
    return `${items[0]} and ${items[1]}`;
  }

  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

export function buildPersonalizationLayer(seed) {
  const recentSignals = seed.newsSignals.map((signal) => ({
    ...signal,
    affinity: scoreSignalAffinity(signal, seed.recentInterests),
  }));

  const highlightedSignal =
    recentSignals.find(
      (signal) => signal.affinity >= 0.25 && signal.priority >= 0.8,
    ) ??
    recentSignals[0] ??
    null;

  const interestNarrative = seed.recentInterests.join(' + ');

  const autoWidgets = highlightedSignal
    ? [
        {
          id: `affinity-${highlightedSignal.id}`,
          title: 'AI affinity',
          type: 'ai',
          value: `${Math.round(highlightedSignal.affinity * 100)}% match`,
          detail: `Current ${highlightedSignal.category.toLowerCase()} signals line up with your recent interests in ${joinReadableList(seed.recentInterests)}.`,
          updatedAt: highlightedSignal.updatedAt,
          temporary: highlightedSignal.priority >= 0.9,
        },
      ]
    : [];

  return {
    last7Days: seed.searchHistory7,
    last30Days: seed.searchHistory30,
    recentInterests: seed.recentInterests,
    matchedSignals: recentSignals,
    highlightedSignal,
    insightCards: [
      {
        title: '7-day search window',
        value: `${seed.searchHistory7.length} active searches`,
        detail:
          'Short-term intent is centered on immersive UI, rocket launches, and session persistence.',
      },
      {
        title: '30-day memory arc',
        value: `${seed.searchHistory30.length} retained signals`,
        detail:
          'Longer-term patterns show stable interest in AI dashboards, social tooling, and WebGL motion.',
      },
      {
        title: 'Interest fusion',
        value: interestNarrative,
        detail:
          'Recent interests are blended with global news so temporary widgets only appear when they feel relevant.',
      },
    ],
    recommendations: [
      'Keep Space news pinned while launch coverage stays hot.',
      'Route creator workflow summaries into Instagram and Notion panels.',
      'Hold low-priority app panels collapsed to preserve the immersive canvas.',
    ],
    autoWidgets,
  };
}

export function createDashboardSnapshot(seed = createDashboardSeed()) {
  const personalization = buildPersonalizationLayer(seed);
  const dynamicEventWidgets = buildDynamicEventWidgets(seed.newsSignals);
  const optimizedServices = dedupeCollection(seed.services);
  const optimizedWidgets = dedupeCollection([
    ...seed.widgets,
    ...personalization.autoWidgets,
    ...dynamicEventWidgets,
  ]);

  const orderedSignals = [...personalization.matchedSignals].sort(
    (left, right) =>
      right.priority - left.priority || right.affinity - left.affinity,
  );

  return {
    meta: {
      ...seed.meta,
      optimizedAt: new Date().toISOString(),
      dedupeSummary: {
        servicesRemoved: seed.services.length - optimizedServices.length,
        widgetsRemoved:
          seed.widgets.length +
          personalization.autoWidgets.length +
          dynamicEventWidgets.length -
          optimizedWidgets.length,
      },
    },
    layoutZones: seed.layoutZones,
    assistant: {
      ...seed.assistant,
      liveStatus:
        personalization.highlightedSignal?.title ??
        'Monitoring search memory and trend signals',
    },
    services: optimizedServices.sort(
      (left, right) =>
        right.notifications - left.notifications ||
        toTimestamp(right.updatedAt) - toTimestamp(left.updatedAt),
    ),
    widgets: optimizedWidgets.sort(
      (left, right) =>
        toTimestamp(right.updatedAt) - toTimestamp(left.updatedAt),
    ),
    newsSignals: orderedSignals,
    personalization,
    blueprint: seed.architectureBlueprint,
    dynamicEvent:
      dynamicEventWidgets[0] ?? personalization.autoWidgets[0] ?? null,
  };
}

export function buildLoadingProfile(durationMs) {
  if (durationMs <= 1400) {
    return 'short';
  }

  if (durationMs <= 2800) {
    return 'medium';
  }

  return 'long';
}
