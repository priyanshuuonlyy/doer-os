/**
 * Central guard preventing blind relative `/api/*` requests on static Hosting
 * (such as https://doerweb.web.app) where no Express backend is attached.
 *
 * Returns `true` when:
 * - Running in Node.js (unit tests / SSR) so mocked fetch suites stay unaffected.
 * - An explicit `VITE_API_BASE_URL` (or passed `configuredBaseUrl`) is set.
 * - Running on localhost / 127.0.0.1 / ::1 where the local dev proxy serves `/api`.
 */
export function hasBackendApi(configuredBaseUrl = '') {
  const base = `${configuredBaseUrl || ''}`.trim();
  if (base) {
    return true;
  }
  if (typeof window === 'undefined') {
    return true;
  }
  const host = `${window.location?.hostname || ''}`.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  return false;
}
