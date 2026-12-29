const AUTO_REFRESH_INTERVAL_MS = 5_000;

export function startAutoRefresh(refresh: () => Promise<unknown>): () => void {
  let refreshing = false;

  const refreshIfVisible = () => {
    if (document.visibilityState !== 'visible' || refreshing) return;

    refreshing = true;
    void Promise.resolve()
      .then(refresh)
      .catch((error: unknown) => {
        console.error('[app] failed to refresh page data', error);
      })
      .finally(() => {
        refreshing = false;
      });
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') refreshIfVisible();
  };

  const interval = window.setInterval(refreshIfVisible, AUTO_REFRESH_INTERVAL_MS);
  window.addEventListener('focus', refreshIfVisible);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    window.clearInterval(interval);
    window.removeEventListener('focus', refreshIfVisible);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}
