import { buildDynamicEventWidgets } from '../../../shared/dashboardIntelligence.js';

export function getRankedNewsSignals(seed) {
  return [...seed.newsSignals].sort((left, right) => right.priority - left.priority);
}

export function buildNewsModule(seed) {
  const rankedSignals = getRankedNewsSignals(seed);

  return {
    signals: rankedSignals,
    temporaryWidgets: buildDynamicEventWidgets(rankedSignals),
  };
}
