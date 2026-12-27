export function enqueueNewsRefresh() {
  return {
    job: 'news-refresh',
    accepted: true,
  };
}
