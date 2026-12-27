/**
 * Doer OS - Cross-Surface Live Event Bus
 * Synchronizes Chat, Research, Run (live trace), Pages, and ZenSpace (NASA visuals)
 * in real time so every workspace reflects the active conversation cleanly.
 */

const listeners = new Set();
const MAX_RUN_EVENTS = 60;

const state = {
  activeQuery: '',
  spaceTopic: '',
  isSearching: false,
  runEvents: [],
  researchResults: [],
  sourceBreakdown: {},
  nasaImages: [],
  activeResearchUpdatedAt: null,
};

function notify() {
  const snapshot = getDoerLiveSnapshot();
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // Isolate listener errors
    }
  }
}

export function getDoerLiveSnapshot() {
  return {
    activeQuery: state.activeQuery,
    spaceTopic: state.spaceTopic,
    isSearching: state.isSearching,
    runEvents: [...state.runEvents],
    researchResults: [...state.researchResults],
    sourceBreakdown: { ...state.sourceBreakdown },
    nasaImages: [...state.nasaImages],
    activeResearchUpdatedAt: state.activeResearchUpdatedAt,
  };
}

export function subscribeDoerLive(listener) {
  listeners.add(listener);
  listener(getDoerLiveSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function setLiveQueryContext({ query = '', spaceTopic = '', isSearching = false } = {}) {
  state.activeQuery = `${query || ''}`.trim();
  if (spaceTopic !== undefined) state.spaceTopic = `${spaceTopic || ''}`.trim();
  state.isSearching = Boolean(isSearching);
  notify();
}

export function pushLiveRunEvent({
  stage = 'Search',
  source = 'Doer OS',
  detail = '',
  status = 'running',
  query = '',
  count = null,
  url = '',
} = {}) {
  const event = {
    id: `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    stage,
    source,
    detail,
    status, // 'running' | 'done' | 'cached' | 'warn'
    query: query || state.activeQuery,
    count,
    url,
  };
  state.runEvents = [event, ...state.runEvents].slice(0, MAX_RUN_EVENTS);
  notify();
  return event;
}

export function updateLiveResearch({ query = '', results = [], sourceBreakdown = {} } = {}) {
  if (query) state.activeQuery = query;
  state.researchResults = Array.isArray(results) ? results.slice(0, 24) : [];
  state.sourceBreakdown = sourceBreakdown && typeof sourceBreakdown === 'object' ? sourceBreakdown : {};
  state.activeResearchUpdatedAt = new Date().toISOString();
  state.isSearching = false;
  notify();
}

export function updateLiveNasaImages({ topic = '', images = [] } = {}) {
  if (topic) state.spaceTopic = topic;
  state.nasaImages = Array.isArray(images) ? images.slice(0, 6) : [];
  notify();
}
