export function composeDashboardBootstrap({
  discoveryEvents,
  dockApps,
  personalization,
  widgets,
}) {
  return {
    assistantStatus: 'AI orchestration online',
    discoveryEvents,
    dockApps,
    personalization,
    widgets,
  };
}
