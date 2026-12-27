export function normalizeTrendSignals(rawSignals = []) {
  return rawSignals.map((signal, index) => ({
    id: signal.id ?? `trend-${index}`,
    title: signal.title,
    category: signal.category ?? 'General',
    summary: signal.summary ?? '',
    priority: signal.priority ?? 0.5,
  }));
}
