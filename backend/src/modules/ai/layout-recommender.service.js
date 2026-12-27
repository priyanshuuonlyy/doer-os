export function recommendLayout({ matchedTrends, hotWidgets }) {
  return {
    promoteWidgets: hotWidgets.map((item) => item.widgetId),
    temporaryPanels: matchedTrends,
    dockPriority: ['instagram', 'whatsapp', 'files'],
  };
}
