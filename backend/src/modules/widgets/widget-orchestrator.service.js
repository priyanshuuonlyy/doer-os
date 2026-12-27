export function reconcileWidgets({ baseWidgets, suggestedWidgets, liveEvents }) {
  return [...baseWidgets, ...suggestedWidgets, ...liveEvents];
}
