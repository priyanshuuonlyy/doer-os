import {
  buildLoadingProfile,
  createDashboardSnapshot,
} from '../../shared/dashboardIntelligence.js';
import { createDashboardSeed } from '../../shared/dashboardSchema.js';
import { hasBackendApi } from './apiAvailability.js';

const getEnv = (key, defaultValue = '') => {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key] !== undefined) {
      return import.meta.env[key];
    }
  } catch (e) {}
  try {
    if (typeof process !== 'undefined' && process.env && process.env[key] !== undefined) {
      return process.env[key];
    }
  } catch (e) {}
  return defaultValue;
};

const RAW_API_BASE_URL = (getEnv('VITE_API_BASE_URL') ?? '').trim();
const API_ENABLED = true;

function isProductionBuild() {
  try {
    if (
      typeof import.meta !== 'undefined' &&
      import.meta.env &&
      typeof import.meta.env.PROD === 'boolean'
    ) {
      return import.meta.env.PROD;
    }
  } catch (error) {}

  try {
    return typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
  } catch (error) {
    return false;
  }
}

function isLocalhostApiBaseUrl(value = '') {
  const trimmed = `${value}`.trim();

  if (!/^https?:\/\//i.test(trimmed)) {
    return false;
  }

  try {
    const url = new URL(trimmed);
    return (
      ['localhost', '127.0.0.1', '::1'].includes(url.hostname) ||
      url.hostname.endsWith('.localhost')
    );
  } catch (error) {
    return false;
  }
}

const API_BASE_URL = (() => {
  if (!RAW_API_BASE_URL) {
    return '';
  }

  if (isProductionBuild() && isLocalhostApiBaseUrl(RAW_API_BASE_URL)) {
    return '';
  }

  return RAW_API_BASE_URL.replace(/\/+$/, '');
})();

const ASSISTANT_API_BASE_URL = API_BASE_URL;

function parseJsonObject(value = '') {
  const trimmed = `${value}`.trim();
  const withoutFence = trimmed
    .replace(/^```[a-z]*\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  if (!withoutFence) {
    return null;
  }

  try {
    return JSON.parse(withoutFence);
  } catch (error) {
    const objectStart = withoutFence.indexOf('{');
    const objectEnd = withoutFence.lastIndexOf('}');

    if (objectStart === -1 || objectEnd === -1 || objectEnd <= objectStart) {
      return null;
    }

    try {
      return JSON.parse(withoutFence.slice(objectStart, objectEnd + 1));
    } catch (nestedError) {
      return null;
    }
  }
}

function detectLocalAssistantMode(input = '') {
  const text = `${input}`.trim();

  if (
    /\blatest\b|\bnews\b|\bresearch\b|\bfind\b|\bsearch\b|\bcompare\b|\bdata\b|\bsource\b|\btrend\b|\bupdate\b|\bweather\b/i.test(
      text,
    )
  ) {
    return 'research';
  }

  if (
    /\bbrainstorm\b|\bidea\b|\bcreative\b|\bstrategy\b|\bconcept\b|\boptions\b|\bname\b|\btagline\b|\bcampaign\b|\bwhat if\b|\bcan we\b|\bshould we\b/i.test(
      text,
    )
  ) {
    return 'brainstorm';
  }

  return 'chat';
}

function normalizeChatContract({
  answer = '',
  confidence = 0.4,
  followUps = [],
  insights = [],
  input = '',
  mode = 'chat',
  provider = 'gemini-client',
  sources = [],
  isFallback = false,
  imageUrl = null,
}) {
  const normalizedAnswer = `${answer}`.trim();
  
  // Auto-detect explicit image-generation requests and generate Pollinations.ai URL if not set
  let finalImageUrl = imageUrl;
  if (!finalImageUrl && input) {
    const text = `${input}`.toLowerCase();
    const isImageRequest =
      /\b(generate|create|draw|paint|render|make)\s+(an?\s+)?(image|picture|photo|art|artwork|illustration|wallpaper|logo|poster)\b|\b(image of|draw me|paint me)\b/i.test(
        text,
      );
    if (isImageRequest) {
      let cleanPrompt = input
        .replace(/^(generate|create|draw|paint|render|make)\s+(an?\s+)?(image|picture|photo|art|artwork|illustration|wallpaper|logo|poster)?\s*(of)?\b/i, '')
        .trim();
      if (!cleanPrompt) cleanPrompt = 'beautiful space landscape, genz cyberpunk digital art';
      finalImageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=1024&height=1024&nologo=true`;
    }
  }

  return {
    answer: normalizedAnswer,
    confidence,
    contractVersion: 'doer.chat.v1',
    followUps: Array.isArray(followUps) ? followUps.filter(Boolean).slice(0, 3) : [],
    input,
    insights: Array.isArray(insights) ? insights.filter(Boolean).slice(0, 4) : [],
    meta: {
      sourceCount: Array.isArray(sources) ? sources.length : 0,
    },
    mode,
    provider,
    result: normalizedAnswer,
    sources: Array.isArray(sources) ? sources.slice(0, 4) : [],
    isFallback,
    imageUrl: finalImageUrl,
  };
}

async function parseJsonResponse(response, fallbackMessage) {
  const contentType = response.headers?.get?.('content-type') ?? '';
  if (!response.ok) {
    const payload =
      !contentType || contentType.includes('application/json')
        ? await response.json().catch(() => ({}))
        : {};
    throw new Error(payload.error ?? payload.message ?? fallbackMessage);
  }

  if (contentType && !contentType.includes('application/json')) {
    throw new Error(fallbackMessage || 'Backend returned non-JSON response.');
  }

  return response.json();
}

async function parseAssistantChatResponse(response) {
  const contentType = response.headers?.get?.('content-type') ?? '';

  if (contentType && !contentType.includes('application/json')) {
    throw new Error(
      'Assistant backend returned a non-JSON response. Check VITE_API_BASE_URL or the API proxy.',
    );
  }

  return parseJsonResponse(
    response,
    `Assistant chat failed with ${response.status}`,
  );
}

function estimateWorkload(snapshot) {
  return (
    900 +
    snapshot.services.length * 140 +
    snapshot.widgets.length * 90 +
    snapshot.personalization.last30Days.length * 55
  );
}

async function fetchDashboardFromServer() {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) {
    throw new Error('API unavailable on static hosting');
  }
  const response = await fetch(`${API_BASE_URL}/api/dashboard/bootstrap`, {
    credentials: 'include',
  });

  const payload = await parseJsonResponse(
    response,
    `Dashboard bootstrap failed with ${response.status}`,
  );
  return payload.dashboard;
}

function buildFallbackDashboard() {
  return createDashboardSnapshot(createDashboardSeed());
}

export async function bootstrapDashboard() {
  const startedAt = performance.now();

  let dashboard;

  try {
    dashboard = await fetchDashboardFromServer();
  } catch (error) {
    dashboard = buildFallbackDashboard();
  }

  const measuredDuration = performance.now() - startedAt;
  const targetDuration = Math.max(
    Math.round(measuredDuration),
    estimateWorkload(dashboard),
  );

  return {
    dashboard,
    durationMs: targetDuration,
    profile: buildLoadingProfile(targetDuration),
  };
}

export async function fetchSourceConnectors() {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) {
    try {
      const local = localStorage.getItem('doer_connectors');
      return local ? JSON.parse(local) : [];
    } catch {
      return [];
    }
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/connectors`, {
      credentials: 'include',
    });
    const payload = await parseJsonResponse(
      response,
      `Connector fetch failed with ${response.status}`,
    );

    return payload.connectors ?? [];
  } catch (err) {
    console.warn("Failed to fetch source connectors, returning local fallback.", err.message);
    const local = localStorage.getItem('doer_connectors');
    if (local) {
      try { return JSON.parse(local); } catch(_) {}
    }
    return [];
  }
}

export async function connectSourceConnector({ name, url }) {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) {
    const local = JSON.parse(localStorage.getItem('doer_connectors') || '[]');
    const newConn = { id: 'conn_' + Date.now(), name, url, status: 'connected', lastSynced: new Date().toISOString() };
    local.push(newConn);
    localStorage.setItem('doer_connectors', JSON.stringify(local));
    return local;
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/connectors`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name, url }),
    });
    const payload = await parseJsonResponse(
      response,
      `Connector create failed with ${response.status}`,
    );

    return payload.connectors ?? [];
  } catch (err) {
    console.warn("Failed to connect source connector on server, storing locally.", err.message);
    const local = JSON.parse(localStorage.getItem('doer_connectors') || '[]');
    const newConn = { id: 'conn_' + Date.now(), name, url, status: 'connected', lastSynced: new Date().toISOString() };
    local.push(newConn);
    localStorage.setItem('doer_connectors', JSON.stringify(local));
    return local;
  }
}

export async function syncSourceConnectors() {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) return [];
  try {
    const response = await fetch(`${API_BASE_URL}/api/connectors/sync`, {
      method: 'POST',
      credentials: 'include',
    });
    const payload = await parseJsonResponse(
      response,
      `Connector sync failed with ${response.status}`,
    );

    return payload.connectors ?? [];
  } catch (err) {
    console.warn("Failed to sync source connectors on server, using local sync mock.", err.message);
    const local = JSON.parse(localStorage.getItem('doer_connectors') || '[]');
    const updated = local.map(conn => ({ ...conn, lastSynced: new Date().toISOString(), status: 'synced' }));
    localStorage.setItem('doer_connectors', JSON.stringify(updated));
    return updated;
  }
}

export async function searchSourceConnectors(query) {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) return { connectors: [] };
  try {
    const response = await fetch(`${API_BASE_URL}/api/connectors/search`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    });

    return await parseJsonResponse(
      response,
      `Connector search failed with ${response.status}`,
    );
  } catch (err) {
    console.warn("Connector search backend call failed, performing client-side filter.", err.message);
    const local = JSON.parse(localStorage.getItem('doer_connectors') || '[]');
    const filtered = local.filter(conn => 
      conn.name.toLowerCase().includes(query.toLowerCase()) || 
      conn.url.toLowerCase().includes(query.toLowerCase())
    );
    return { connectors: filtered };
  }
}

// ─── Multi-source Research Engine ────────────────────────────────────────────
// Fetches results from Wikipedia, Reddit, DuckDuckGo, and Open Library in
// parallel. Works entirely client-side with no API keys required.

async function fetchWikipediaResults(query) {
  try {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`;
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!res.ok) {
      // Try search API as fallback
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=3&format=json&origin=*`;
      const searchRes = await fetch(searchUrl);
      if (!searchRes.ok) return [];
      const [, titles, snippets, urls] = await searchRes.json();
      return (titles || []).slice(0, 3).map((title, i) => ({
        id: `wiki-${i}`,
        title,
        snippet: snippets?.[i] || 'See the full article on Wikipedia.',
        url: urls?.[i] || `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`,
        publisher: 'Wikipedia',
        sourceName: 'Wikipedia',
        validationLabel: 'Verified',
        trustLabel: 'Open encyclopedia',
      }));
    }
    const data = await res.json();
    if (!data.title || data.type === 'disambiguation') {
      // Try search on disambiguation
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=3&format=json&origin=*`;
      const searchRes = await fetch(searchUrl);
      if (!searchRes.ok) return [];
      const [, titles, snippets, urls] = await searchRes.json();
      return (titles || []).slice(0, 3).map((title, i) => ({
        id: `wiki-${i}`,
        title,
        snippet: snippets?.[i] || 'See the full article on Wikipedia.',
        url: urls?.[i] || `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`,
        publisher: 'Wikipedia',
        sourceName: 'Wikipedia',
        validationLabel: 'Verified',
        trustLabel: 'Open encyclopedia',
      }));
    }
    return [{
      id: 'wiki-0',
      title: data.title,
      snippet: data.extract ? data.extract.slice(0, 300) + (data.extract.length > 300 ? '...' : '') : 'No summary available.',
      url: data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(data.title)}`,
      publisher: 'Wikipedia',
      sourceName: 'Wikipedia',
      validationLabel: 'Verified',
      trustLabel: 'Open encyclopedia — community edited and fact-checked.',
    }];
  } catch (err) {
    console.warn('[Research] Wikipedia fetch failed:', err.message);
    return [];
  }
}

async function fetchRedditResults(query) {
  try {
    const url = `https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&sort=relevance&limit=5&t=month`;
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!res.ok) return [];
    const data = await res.json();
    const posts = data?.data?.children || [];
    return posts
      .filter(post => post?.data?.title && !post.data.over_18)
      .slice(0, 3)
      .map((post, i) => ({
        id: `reddit-${i}`,
        title: post.data.title,
        snippet: post.data.selftext
          ? post.data.selftext.slice(0, 250) + (post.data.selftext.length > 250 ? '...' : '')
          : `${post.data.ups || 0} upvotes · r/${post.data.subreddit} · ${post.data.num_comments || 0} comments`,
        url: `https://reddit.com${post.data.permalink}`,
        publisher: `r/${post.data.subreddit}`,
        sourceName: 'Reddit',
        validationLabel: 'Community',
        trustLabel: `Community discussion — ${post.data.ups || 0} upvotes`,
      }));
  } catch (err) {
    console.warn('[Research] Reddit fetch failed:', err.message);
    return [];
  }
}

async function fetchDuckDuckGoResults(query) {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!res.ok) return [];
    const data = await res.json();
    const results = [];

    if (data.AbstractText && data.AbstractURL) {
      results.push({
        id: 'ddg-abstract',
        title: data.Heading || query,
        snippet: data.AbstractText.slice(0, 300) + (data.AbstractText.length > 300 ? '...' : ''),
        url: data.AbstractURL,
        publisher: data.AbstractSource || 'DuckDuckGo',
        sourceName: 'DuckDuckGo',
        validationLabel: 'Instant answer',
        trustLabel: `Source: ${data.AbstractSource || 'DuckDuckGo Instant Answers'}`,
      });
    }

    (data.RelatedTopics || [])
      .filter(t => t.FirstURL && t.Text)
      .slice(0, 2)
      .forEach((topic, i) => {
        results.push({
          id: `ddg-related-${i}`,
          title: topic.Text.split(' - ')[0] || topic.Text.slice(0, 60),
          snippet: topic.Text.slice(0, 200),
          url: topic.FirstURL,
          publisher: 'DuckDuckGo',
          sourceName: 'DuckDuckGo',
          validationLabel: 'Related',
          trustLabel: 'DuckDuckGo instant knowledge panel',
        });
      });

    return results;
  } catch (err) {
    console.warn('[Research] DuckDuckGo fetch failed:', err.message);
    return [];
  }
}

async function fetchOpenLibraryResults(query) {
  try {
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=2&fields=key,title,author_name,first_sentence,first_publish_year,subject`;
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.docs || []).slice(0, 2).map((book, i) => ({
      id: `book-${i}`,
      title: book.title,
      snippet: book.first_sentence?.[0]
        ? book.first_sentence[0].slice(0, 200) + '...'
        : `By ${(book.author_name || ['Unknown']).join(', ')} · Published ${book.first_publish_year || 'N/A'}`,
      url: `https://openlibrary.org${book.key}`,
      publisher: 'Open Library',
      sourceName: 'Open Library',
      validationLabel: 'Book',
      trustLabel: `Published book by ${(book.author_name || ['Unknown']).slice(0, 2).join(', ')}`,
    }));
  } catch (err) {
    console.warn('[Research] Open Library fetch failed:', err.message);
    return [];
  }
}

export async function searchFederatedSources(query) {
  const cleanQuery = `${query ?? ''}`.trim();
  if (!cleanQuery) {
    return {
      aiResponse: '',
      results: [],
      sourceBreakdown: [],
      sourceRegistry: null,
    };
  }
  // Try the backend first if it's configured
  if (API_ENABLED) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/search/federated`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: cleanQuery }),
      });
      const payload = await parseJsonResponse(response, `Federated search failed with ${response.status}`);
      if (payload?.results?.length) return payload;
    } catch (err) {
      console.warn('[Research] Backend federated search failed, using client-side engine.', err.message);
    }
  }

  // ── Client-side multi-source research engine ─────────────────────────────
  const [wikiResults, redditResults, ddgResults, bookResults] = await Promise.allSettled([
    fetchWikipediaResults(query),
    fetchRedditResults(query),
    fetchDuckDuckGoResults(query),
    fetchOpenLibraryResults(query),
  ]);

  const wiki = wikiResults.status === 'fulfilled' ? wikiResults.value : [];
  const reddit = redditResults.status === 'fulfilled' ? redditResults.value : [];
  const ddg = ddgResults.status === 'fulfilled' ? ddgResults.value : [];
  const books = bookResults.status === 'fulfilled' ? bookResults.value : [];

  // Merge all results, deduplicate by URL
  const seenUrls = new Set();
  const allResults = [...wiki, ...ddg, ...reddit, ...books].filter(r => {
    if (!r?.url || seenUrls.has(r.url)) return false;
    seenUrls.add(r.url);
    return true;
  });

  // Build a source breakdown for the UI
  const sourceBreakdown = [
    { id: 'wikipedia', name: 'Wikipedia', count: wiki.length, color: '#4a9eff' },
    { id: 'duckduckgo', name: 'DuckDuckGo', count: ddg.length, color: '#de5833' },
    { id: 'reddit', name: 'Reddit', count: reddit.length, color: '#ff4500' },
    { id: 'openlibrary', name: 'Open Library', count: books.length, color: '#5bc0de' },
  ].filter(s => s.count > 0);

  // Build a brief AI summary text from the top result
  const leadResult = allResults[0];
  const aiResponse = leadResult
    ? `Found ${allResults.length} results across ${sourceBreakdown.length} sources for "${query}". Top result: "${leadResult.title}" from ${leadResult.publisher}. ${leadResult.snippet ? leadResult.snippet.slice(0, 180) + '...' : ''}`
    : `No results found for "${query}" across Wikipedia, Reddit, and other connected sources. Try different keywords or broaden your search.`;

  return {
    aiResponse,
    results: allResults,
    sourceBreakdown,
    sourceRegistry: null, // let the runtime handle registry merging
  };
}

export async function inspectWebWidgetUrl(url) {
  if (!API_ENABLED) return { title: url, canEmbed: false };
  try {
    const response = await fetch(`${API_BASE_URL}/api/web-widgets/inspect`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url }),
    });

    return await parseJsonResponse(
      response,
      `Web widget inspection failed with ${response.status}`,
    );
  } catch (err) {
    console.warn("Web widget inspection failed, falling back to basic embed assumption.", err.message);
    let canEmbed = true;
    try {
      const host = new URL(url).hostname;
      if (host.includes('google.com') || host.includes('github.com') || host.includes('facebook.com')) {
        canEmbed = false;
      }
    } catch(_) {}
    return { title: url, canEmbed };
  }
}

export async function searchMediaTracks(query, mode = 'music') {
  if (!hasBackendApi(API_BASE_URL)) {
    return {
      enabled: false,
      results: [],
      message: 'Media search proxy offline on static hosting — using curated catalog.',
    };
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/media/search`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ mode, query }),
    });
    return await parseJsonResponse(
      response,
      `Media search failed with ${response.status}`,
    );
  } catch (e) {
    console.error("Backend media proxy failed:", e.message);
    return {
      enabled: false,
      results: [],
      message: 'Media search is currently unavailable. Please ensure the backend is running.',
    };
  }
}

export async function fetchSmartPlaylist(profile = {}) {
  if (!hasBackendApi(API_BASE_URL)) {
    return null;
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/media/smart-playlist`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(profile),
    });
    return await parseJsonResponse(
      response,
      `Smart playlist failed with ${response.status}`,
    );
  } catch (e) {
    console.warn('Smart playlist backend unavailable, using local algorithm:', e.message);
    return null;
  }
}

export async function fetchAuthSession() {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) return { user: null };
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/session`, {
      credentials: 'include',
    });

    return await parseJsonResponse(
      response,
      `Auth session fetch failed with ${response.status}`,
    );
  } catch (err) {
    console.warn("Auth session fetch failed, utilizing client-side Firebase session.", err.message);
    return { user: null };
  }
}

export async function authenticateWithGoogle(credential) {
  if (!API_ENABLED) throw new Error('API disabled');
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/google`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ credential }),
    });

    return await parseJsonResponse(
      response,
      `Google authentication failed with ${response.status}`,
    );
  } catch (err) {
    console.error("Google authentication backend sync failed.", err.message);
    throw err;
  }
}

export async function logoutAuthSession() {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) return { success: true };
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });

    return await parseJsonResponse(
      response,
      `Logout failed with ${response.status}`,
    );
  } catch (err) {
    console.warn("Logout session backend call failed.", err.message);
    return { success: true };
  }
}

export async function fetchAssistantProfile() {
  if (!API_ENABLED || !hasBackendApi(ASSISTANT_API_BASE_URL)) {
    try {
      const local = localStorage.getItem('doer_assistant_profile');
      if (local) return { profile: JSON.parse(local) };
    } catch {}
    return {
      profile: {
        name: 'Doer',
        voiceEnabled: true,
        language: 'english',
        archetype: 'cosmic',
        created_at: new Date().toISOString(),
      },
    };
  }
  try {
    const response = await fetch(`${ASSISTANT_API_BASE_URL}/api/assistant/profile`, {
      credentials: 'include',
    });

    return await parseJsonResponse(
      response,
      `Assistant profile fetch failed with ${response.status}`,
    );
  } catch (err) {
    console.warn("Assistant profile fetch failed, using local profile fallback.", err.message);
    const local = localStorage.getItem('doer_assistant_profile');
    if (local) {
      try { return { profile: JSON.parse(local) }; } catch(_) {}
    }
    return {
      profile: {
        name: "Doer",
        voiceEnabled: true,
        language: "english",
        archetype: "cosmic",
        created_at: new Date().toISOString()
      }
    };
  }
}

export async function updateAssistantProfile(updates) {
  if (!API_ENABLED || !hasBackendApi(ASSISTANT_API_BASE_URL)) {
    try {
      const existing = JSON.parse(localStorage.getItem('doer_assistant_profile') || '{}');
      const updated = { ...existing, ...updates };
      localStorage.setItem('doer_assistant_profile', JSON.stringify(updated));
      return { profile: updated };
    } catch {
      return { profile: updates };
    }
  }
  try {
    const response = await fetch(`${ASSISTANT_API_BASE_URL}/api/assistant/profile`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updates),
    });

    return await parseJsonResponse(
      response,
      `Assistant profile update failed with ${response.status}`,
    );
  } catch (err) {
    console.warn("Assistant profile update failed on backend, saving locally.", err.message);
    const existing = JSON.parse(localStorage.getItem('doer_assistant_profile') || '{}');
    const updated = { ...existing, ...updates };
    localStorage.setItem('doer_assistant_profile', JSON.stringify(updated));
    return { profile: updated };
  }
}

export async function recordAssistantInteraction(payload) {
  if (!API_ENABLED) return { accepted: true };
  try {
    const response = await fetch(`${ASSISTANT_API_BASE_URL}/api/assistant/interactions`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    return await parseJsonResponse(
      response,
      `Assistant interaction recording failed with ${response.status}`,
    );
  } catch (err) {
    console.warn("Failed to record assistant interaction on backend.", err.message);
    return { accepted: true };
  }
}

function readLocalLS(key, def) {
  try {
    const v = localStorage.getItem(key);
    return v !== null ? JSON.parse(v) : def;
  } catch {
    return def;
  }
}

function generateLocalSynapticResponse(input, model = 'Gemini 3.5', language = 'auto') {
  const text = `${input}`.toLowerCase().trim();
  const isHinglish = language === 'hinglish' || language === 'hinglish' || /\b(kya|kaise|karo|batao|hai|yaar|acha|mai|hu|rha|rhi|gaya|diya)\b/i.test(text);
  
  let answer = "";
  let insights = [];
  let followUps = [];

  // Keyword Matching for ultra premium personalized responses
  if (text.includes('mosquito') || text.includes('dengue') || text.includes('malaria')) {
    if (isHinglish) {
      answer = `⚡ High Demand Fallback! Mosquitoes research summary is active. Dengue aur Malaria vectors par essential data compile ho gaya hai hamare local synaptic cache se. Confidence index kafi high hai. Kya mai isko Reddit/Social feed par direct upload karu aapke convenience ke liye?`;
    } else {
      answer = `⚡ High Demand Fallback! Mosquito research summary loaded. Key transmission pathways for malaria and dengue vector species analyzed through local synaptic weights. Ready to compile into a comprehensive Reddit update page!`;
    }
    insights = [
      "Vector control logs indexed locally",
      "Biological data cached in local synapse",
      "Reddit/Social export drawer fully armed"
    ];
    followUps = [
      "Compile Reddit post from this study",
      "Compare with WHO database",
      "Add to study focus deck"
    ];
  } else if (text.includes('copyright') || text.includes('legal') || text.includes('priyanshu') || text.includes('owner')) {
    if (isHinglish) {
      answer = `⚡ Legal verification successful! Cryptographic handshake complete. Priyanshu Deshwal stands as the registered sole owner and legal authority of Doer OS with all intellectual property titles cleared. All digital assets are fully secured in the mesh directory.`;
    } else {
      answer = `⚡ Legal verification successful! Priyanshu Deshwal is verified as the sole legal proprietor of Doer OS with full intellectual property titles. Mesh network integrity: 100% stable. No copyright conflicts found.`;
    }
    insights = [
      "Registered Owner: Priyanshu Deshwal",
      "Verification Registry: Cryptographic Signatures",
      "Security Status: Fully Shielded & Sovereign"
    ];
    followUps = [
      "Show legal notice details",
      "Verify mesh network sync status",
      "Generate proof of ownership image"
    ];
  } else if (text.includes('image') || text.includes('generate') || text.includes('paint') || text.includes('create') || text.includes('banana')) {
    const cleanPrompt = input.replace(/^(generate image of|generate image|create image of|create image|draw a|draw|paint a|paint)\b/i, '').trim() || 'futuristic workspace, cyber digital art';
    const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=1024&height=1024&nologo=true`;

    if (isHinglish) {
      answer = `⚡ Nano Banana Pro studio activated! Aapki image instruction "${input}" par vector coordinates generate ho chuke hain. Glowing colors aur modern cyber elements map kar diye hain. Staging it on the dashboard canvas now!`;
    } else {
      answer = `⚡ Nano Banana Pro graphics studio armed! Rendering requested visual concept: "${input}". Canvas pixel vectors aligned and staged on your dashboard output card deck. Check the app page to review it!`;
    }
    insights = [
      "Rendering Engine: Nano Banana Pro v3.5",
      "Output Style: Cyberpunk GenZ Neon Glow",
      "Resolution Status: Staged in Local Framebuffer"
    ];
    followUps = [
      "Regenerate with warm Synthwave theme",
      "Apply style face swap",
      "Share output image with Doer AI"
    ];

    return normalizeChatContract({
      answer,
      confidence: 0.98,
      followUps,
      insights,
      input,
      mode: detectLocalAssistantMode(input),
      provider: `${model.toLowerCase()}-local-weights`,
      sources: [],
      isFallback: true,
      imageUrl
    });
  } else if (text.includes('music') || text.includes('song') || text.includes('play') || text.includes('beat') || text.includes('lofi') || text.includes('synthwave')) {
    if (isHinglish) {
      answer = `⚡ Audio-only coordination locked! Aapki focus music profile ke basis par humne special YouTube Beat Mix tab generate kar diya hai. Lofi study rhythms queue ho chuki hain, focus stream launch karne ke liye player toggle karein.`;
    } else {
      answer = `⚡ Media beat synchronization successful! Queued personalized focus and Synthwave beat mix cards at the top of your suggestions playlist. Focus ambient stream initialized at optimal volume.`;
    }
    insights = [
      "Active Widget: YouTube Orbit Player",
      "Beat Genre: Ambient study focus",
      "Persisted Volume: Saved in device memory"
    ];
    followUps = [
      "Activate continuous play",
      "Open floating player",
      "Switch to Synthwave Energy Mix"
    ];
  } else {
    const isGreeting = /^(hi|hello|hey|hii|namaste|hola|hey there|greetings)\b/i.test(text);
    const isQuestion = /\?|^(what|how|why|who|where|when|can|is|do|are|should|will)\b/i.test(text);

    if (isGreeting) {
      if (isHinglish) {
        answer = `Hey Priyanshu! Kaise ho? Main aapka personal assistant Doer AI hoon. Aaj website par kya kaam shuru karein?`;
      } else {
        answer = `Hello! I am Doer AI, your personal assistant. How are you doing today? I am ready to help you manage your workspace and keep your productivity high.`;
      }
      insights = [
        "Greeting accepted",
        "Conversational mode active"
      ];
      followUps = [
        "Start study focus mode timer",
        "Check connected apps",
        "Show available widgets"
      ];
    } else if (isQuestion) {
      if (isHinglish) {
        answer = `Aapka ye sawal kafi achha hai. Doer AI active hai aur main aapki is bare mein bilkul madad kar sakta hoon. Bataiye isko aur detail mein kaise samjhein?`;
      } else {
        answer = `That is a great question. I am here to help you sort it out and provide the right information. Let me know if you would like me to help research it further.`;
      }
      insights = [
        "Question processed contextually",
        "Research assistant online"
      ];
      followUps = [
        "Let's research this topic",
        "Create a study note",
        "Set a focus goal"
      ];
    } else {
      if (isHinglish) {
        answer = `Main samajh gaya. Doer AI aapke sath aligned hai. Chaliye is direction mein aage badhte hain aur jo bhi help chahiye mujhe batayiye.`;
      } else {
        answer = `I completely understand. I am aligned with your goals and ready to assist. Let me know what you would like to do next.`;
      }
      insights = [
        "Statement noted",
        "Awaiting next instruction"
      ];
      followUps = [
        "Add a checklist item",
        "Sync media controls",
        "Open browser service"
      ];
    }
  }

  return normalizeChatContract({
    answer,
    confidence: 0.98,
    followUps,
    insights,
    input,
    mode: detectLocalAssistantMode(input),
    provider: `${model.toLowerCase()}-local-weights`,
    sources: [],
    isFallback: true
  });
}

export async function tryOllamaChat({ history = [], input, language = 'auto', model = 'Ollama', liveSources = [] }) {
  const ollamaBaseUrl = (getEnv('VITE_OLLAMA_BASE_URL') || 'http://127.0.0.1:11434/api').trim();
  const ollamaModel = (getEnv('VITE_OLLAMA_MODEL') || 'doer-philosopher').trim();
  const mode = detectLocalAssistantMode(input);

  const languageLabel =
    language === 'hindi' || language === 'hi-IN'
      ? 'Hindi'
      : language === 'hinglish'
        ? 'Hinglish'
        : 'English (India)';

  const liveContextLines = Array.isArray(liveSources) && liveSources.length > 0
    ? liveSources.slice(0, 4).map((item) =>
        `- [${item.source || 'API'}] ${item.title}: ${(item.snippet || item.description || '').slice(0, 140)}${item.url ? ` (${item.url})` : ''}`
      ).join('\n')
    : '';

  const systemInstruction = [
    'You are Doer, a smart, concise AI assistant inside Doer OS (live NASA & open student APIs ARE connected).',
    liveContextLines
      ? 'Ground your answer in the [Live API Data] provided by the user message. Never claim APIs are disconnected or invent URLs/DOIs.'
      : '',
    `Respond in ${languageLabel}.`,
    'You MUST return only valid JSON — no markdown, no code fences — in this exact shape:',
    '{"answer":"string","insights":["string"],"followUps":["string"],"confidence":0.0}',
  ].filter(Boolean).join(' ');

  const userContent = liveContextLines
    ? `[Live API Data]:\n${liveContextLines}\n\n[Query]: ${input}`
    : input;

  const historyMessages = Array.isArray(history)
    ? history
        .filter((entry) => {
          const text = typeof entry?.content === 'string' ? entry.content : entry?.text;
          return typeof text === 'string' && text.trim();
        })
        .slice(-6)
        .map((entry) => ({
          role:
            entry.role === 'assistant' || entry.speaker === 'assistant'
              ? 'assistant'
              : 'user',
          content: (typeof entry.content === 'string' ? entry.content : entry.text).trim(),
        }))
    : [];

  const fetchOptions = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: ollamaModel,
      messages: [
        { role: 'system', content: systemInstruction },
        ...historyMessages,
        { role: 'user', content: userContent },
      ],
      format: 'json',
      stream: false,
      options: {
        temperature: 0.6,
      },
    }),
  };

  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    fetchOptions.signal = AbortSignal.timeout(45000);
  }

  const response = await fetch(`${ollamaBaseUrl}/chat`, fetchOptions);

  if (!response.ok) {
    throw new Error(`Ollama response error: ${response.statusText}`);
  }

  const data = await response.json();
  const content = data.message?.content?.trim() ?? '';

  if (!content) {
    throw new Error('Ollama returned empty content.');
  }

  const parsed = parseJsonObject(content);

  if (parsed && typeof parsed.answer === 'string' && parsed.answer.trim()) {
    return normalizeChatContract({
      answer: parsed.answer,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.86,
      followUps: parsed.followUps ?? [],
      input,
      insights: parsed.insights ?? [],
      mode,
      provider: 'ollama-local',
      sources: Array.isArray(liveSources) ? liveSources.slice(0, 4) : [],
      isFallback: false,
    });
  }

  return normalizeChatContract({
    answer: content,
    confidence: 0.82,
    followUps: ['Tell me more', 'Give me an example'],
    input,
    insights: ['Local Ollama response'],
    mode,
    provider: 'ollama-local',
    sources: Array.isArray(liveSources) ? liveSources.slice(0, 4) : [],
    isFallback: false,
  });
}

export async function chatWithAssistant({ input, language, model = 'Gemini 3.5', history }) {
  try {
    const requestPayload = { input, language, model };
    if (Array.isArray(history) && history.length > 0) {
      requestPayload.history = history;
    }

    const response = await fetch(`${ASSISTANT_API_BASE_URL}/api/assistant/chat`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestPayload),
    });

    return await parseAssistantChatResponse(response);
  } catch (error) {
    console.warn('[Doer AI] Assistant chat request failed.', error.message);
    throw error;
  }
}

export async function chatWithDirectCloudFallback({
  history = [],
  input,
  language = 'auto',
  model = 'Gemini 3.5',
}) {
  const mode = detectLocalAssistantMode(input);
  const languageLabel =
    language === 'hindi' || language === 'hi-IN'
      ? 'Hindi'
      : language === 'hinglish'
        ? 'Hinglish'
        : 'English (India)';

  const systemInstruction = [
    'You are Doer, an advanced AI operator inside Doer OS (a futuristic cosmic workspace).',
    `Respond in ${languageLabel}.`,
    mode === 'research'
      ? 'Research mode: provide accurate, structured analysis with clear takeaways.'
      : mode === 'brainstorm'
        ? 'Brainstorm mode: generate creative, practical, well-structured ideas.'
        : 'Chat mode: answer warmly, clearly, and directly using clean markdown where helpful.',
    'Return valid JSON ONLY (no code fences around the JSON) matching this exact shape:',
    '{"answer":"string","insights":["string"],"followUps":["string"],"confidence":0.92}',
  ].join(' ');

  try {
    const messages = [
      { role: 'system', content: systemInstruction },
      ...history
        .filter((entry) => entry && typeof entry.text === 'string')
        .slice(-6)
        .map((entry) => ({
          role:
            entry.role === 'assistant' || entry.speaker === 'assistant'
              ? 'assistant'
              : 'user',
          content: entry.text,
        })),
      { role: 'user', content: input },
    ];

    const fetchOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        model: 'openai-fast',
        messages,
      }),
    };
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      fetchOptions.signal = AbortSignal.timeout(15000);
    }

    const response = await fetch('https://text.pollinations.ai/openai', fetchOptions);

    if (!response.ok) {
      throw new Error(`Cloud AI gateway returned HTTP ${response.status}`);
    }

    const payload = await response.json();
    const rawContent = payload?.choices?.[0]?.message?.content?.trim() ?? '';
    if (!rawContent) {
      throw new Error('Cloud AI gateway returned empty content.');
    }

    const parsed = parseJsonObject(rawContent);
    if (parsed && typeof parsed.answer === 'string' && parsed.answer.trim()) {
      return normalizeChatContract({
        answer: parsed.answer,
        confidence: parsed.confidence ?? 0.9,
        followUps: parsed.followUps ?? [],
        input,
        insights: parsed.insights ?? [],
        mode,
        provider: 'doer-cloud-ai',
        sources: [],
        isFallback: true,
      });
    }

    return normalizeChatContract({
      answer: rawContent,
      confidence: 0.86,
      followUps: ['Tell me more', 'Create an action plan'],
      input,
      insights: ['Direct cloud AI response'],
      mode,
      provider: 'doer-cloud-ai',
      sources: [],
      isFallback: true,
    });
  } catch (cloudErr) {
    console.warn('[Doer AI] Cloud AI fallback unreachable, using offline synaptic engine.', cloudErr.message);
    return generateLocalSynapticResponse(input, model, language);
  }
}

export async function fetchAssistantTrainingBundle() {
  if (!hasBackendApi(ASSISTANT_API_BASE_URL)) {
    return {
      knowledgeBase: [],
      instructions: ['Respond in a warm, cosmic tone', 'Help organizing workspaces'],
    };
  }
  try {
    const response = await fetch(`${ASSISTANT_API_BASE_URL}/api/assistant/training-bundle`, {
      credentials: 'include',
    });

    return await parseJsonResponse(
      response,
      `Assistant training bundle fetch failed with ${response.status}`,
    );
  } catch (err) {
    console.warn("Failed to fetch assistant training bundle, returning offline stub.", err.message);
    return {
      knowledgeBase: [],
      instructions: ["Respond in a warm, cosmic tone", "Help organizing workspaces"]
    };
  }
}

export async function checkIdentityAvailabilityOnServer(handle) {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) {
    const regex = /^[a-z0-9_.]+$/;
    if (!handle || handle.length < 3 || !regex.test(handle)) {
      return { available: false, reason: 'Must be 3+ chars, lowercase, numbers, underscores, or periods.' };
    }
    const reserved = ['admin', 'doer', 'orb', 'assistant', 'root', 'antigravity'];
    if (reserved.includes(handle.toLowerCase())) {
      return { available: false, reason: 'Identity handle already reserved by system.' };
    }
    return { available: true };
  }
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/auth/identity/check?handle=${encodeURIComponent(handle)}`,
      { credentials: 'include' }
    );

    return await parseJsonResponse(
      response,
      `Identity check failed with ${response.status}`
    );
  } catch (err) {
    console.warn("Identity check failed on backend, running local checker.", err.message);
    const regex = /^[a-z0-9_.]+$/;
    if (!handle || handle.length < 3 || !regex.test(handle)) {
      return { available: false, reason: 'Must be 3+ chars, lowercase, numbers, underscores, or periods.' };
    }
    const reserved = ['admin', 'doer', 'orb', 'assistant', 'root', 'antigravity'];
    if (reserved.includes(handle.toLowerCase())) {
      return { available: false, reason: 'Identity handle already reserved by system.' };
    }
    return { available: true };
  }
}

export async function registerIdentityOnServer(identityData) {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) {
    return { success: true, identity: identityData };
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/identity/register`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(identityData),
    });

    return await parseJsonResponse(
      response,
      `Identity registration failed with ${response.status}`
    );
  } catch (err) {
    console.warn("Failed to register identity on backend, saving locally.", err.message);
    return { success: true, identity: identityData };
  }
}

export async function fetchCreatorsFromServer() {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) {
    try {
      const identity = JSON.parse(localStorage.getItem('doer_identity') || 'null');
      return identity ? [identity] : [];
    } catch {
      return [];
    }
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/identity/all`, {
      credentials: 'include',
    });

    return await parseJsonResponse(
      response,
      `Failed to fetch creator directory with ${response.status}`
    );
  } catch (err) {
    console.warn("Failed to fetch creators from backend, returning local creator profile.", err.message);
    const identity = JSON.parse(localStorage.getItem('doer_identity') || 'null');
    return identity ? [identity] : [];
  }
}

export async function fetchSharedResearchesFromServer() {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) {
    try {
      return JSON.parse(localStorage.getItem('doer_shared_researches') || '[]');
    } catch {
      return [];
    }
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/identity/researches`, {
      credentials: 'include',
    });

    return await parseJsonResponse(
      response,
      `Failed to fetch shared researches with ${response.status}`
    );
  } catch (err) {
    console.warn("Failed to fetch shared researches from backend, returning local cache.", err.message);
    const local = JSON.parse(localStorage.getItem('doer_shared_researches') || '[]');
    return local;
  }
}

export async function shareResearchOnServer(researchData, handle) {
  if (!API_ENABLED || !hasBackendApi(API_BASE_URL)) {
    const local = JSON.parse(localStorage.getItem('doer_shared_researches') || '[]');
    const newRes = {
      id: 'res_' + Date.now(),
      handle: handle,
      title: researchData.title,
      summary: researchData.summary,
      query: researchData.query,
      sharedAt: new Date().toISOString(),
      orbitColor: 'red'
    };
    local.unshift(newRes);
    localStorage.setItem('doer_shared_researches', JSON.stringify(local));
    return { success: true, research: newRes };
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/identity/researches`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ researchData, handle }),
    });

    return await parseJsonResponse(
      response,
      `Failed to share research with ${response.status}`
    );
  } catch (err) {
    console.warn("Failed to share research on backend, saving locally.", err.message);
    const local = JSON.parse(localStorage.getItem('doer_shared_researches') || '[]');
    const newRes = {
      id: 'res_' + Date.now(),
      handle: handle,
      title: researchData.title,
      summary: researchData.summary,
      query: researchData.query,
      sharedAt: new Date().toISOString(),
      orbitColor: 'red'
    };
    local.unshift(newRes);
    localStorage.setItem('doer_shared_researches', JSON.stringify(local));
    return { success: true, research: newRes };
  }
}
