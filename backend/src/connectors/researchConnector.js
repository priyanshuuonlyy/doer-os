/**
 * Doer OS - Research Engine Connector (Ollama Tool-Calling Ready)
 * Primary: Tavily API (TAVILY_API_KEY)
 * Zero-key fallback: DuckDuckGo Instant Answer API + Wikipedia REST API
 */

import { env } from '../config/env.js';
import { lookupWikipedia } from '../services/openKnowledgeService.js';

const TAVILY_SEARCH_URL = 'https://api.tavily.com/search';
const DDG_API_URL = 'https://api.duckduckgo.com/';

function withTimeout(timeoutMs = 8000) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs);
  }
  return undefined;
}

function cleanText(value = '', maxLen = 360) {
  return `${value ?? ''}`.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function normalizeResultItem(item = {}, fallbackSource = 'Web') {
  return {
    source: item.source || fallbackSource,
    title: cleanText(item.title || 'Untitled source', 180),
    url: `${item.url || ''}`.trim(),
    snippet: cleanText(item.snippet || item.content || '', 360),
    ...(item.imageUrl ? { imageUrl: `${item.imageUrl}`.trim() } : {}),
    ...(typeof item.score === 'number' ? { score: Number(item.score.toFixed(3)) } : {}),
  };
}

function flattenDdgTopics(topics = [], out = []) {
  for (const entry of topics) {
    if (!entry || typeof entry !== 'object') continue;
    if (Array.isArray(entry.Topics)) {
      flattenDdgTopics(entry.Topics, out);
      continue;
    }
    if (entry.Text && entry.FirstURL) {
      out.push(
        normalizeResultItem(
          {
            source: 'DuckDuckGo',
            title: `${entry.Text}`.split(' - ')[0].slice(0, 120),
            url: entry.FirstURL,
            snippet: entry.Text,
          },
          'DuckDuckGo',
        ),
      );
    }
  }
  return out;
}

export async function searchTavily(query, { maxResults = 5, apiKey = env.tavilyApiKey, fetchFn = fetch } = {}) {
  if (!apiKey) return null;

  const response = await fetchFn(TAVILY_SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: 'basic',
      include_answer: true,
      max_results: Math.min(10, Math.max(1, Number(maxResults) || 5)),
    }),
    signal: withTimeout(9000),
  });

  if (!response.ok) {
    throw new Error(`Tavily HTTP ${response.status}`);
  }

  const data = await response.json();
  const results = (data?.results || []).map((item) =>
    normalizeResultItem(
      {
        source: 'Tavily',
        title: item.title,
        url: item.url,
        snippet: item.content,
        score: item.score,
      },
      'Tavily',
    ),
  );

  return {
    provider: 'tavily',
    summary: cleanText(data?.answer || '', 600),
    results,
  };
}

export async function searchDuckDuckGo(query, { maxResults = 5, fetchFn = fetch } = {}) {
  const url = new URL(DDG_API_URL);
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('no_html', '1');
  url.searchParams.set('skip_disambig', '1');

  const response = await fetchFn(url.toString(), {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'DoerOS-Connector/1.0',
    },
    signal: withTimeout(7000),
  });

  if (!response.ok) {
    throw new Error(`DuckDuckGo HTTP ${response.status}`);
  }

  const data = await response.json();
  const results = [];

  if (data?.AbstractText) {
    results.push(
      normalizeResultItem(
        {
          source: data.AbstractSource || 'DuckDuckGo',
          title: data.Heading || query,
          url: data.AbstractURL || '',
          snippet: data.AbstractText,
          imageUrl: data.Image ? (data.Image.startsWith('http') ? data.Image : `https://duckduckgo.com${data.Image}`) : '',
        },
        'DuckDuckGo',
      ),
    );
  }

  const related = flattenDdgTopics(data?.RelatedTopics || []).slice(0, maxResults);
  results.push(...related);

  return {
    provider: 'duckduckgo',
    summary: cleanText(data?.AbstractText || related[0]?.snippet || '', 600),
    results: results.slice(0, Math.min(10, Math.max(1, Number(maxResults) || 5))),
  };
}

/**
 * Unified web research tool:
 *   1. Tavily API (if TAVILY_API_KEY configured)
 *   2. DuckDuckGo Instant Answer API (zero-key fallback)
 *   3. Wikipedia REST API summary enrichment (always attempted when includeWikipedia !== false)
 *   4. Graceful offline packet when network/APIs are unreachable
 */
export async function searchWeb({
  query,
  maxResults = 5,
  includeWikipedia = true,
  tavilyApiKey = env.tavilyApiKey,
  fetchFn = fetch,
  wikiLookupFn = lookupWikipedia,
} = {}) {
  const cleanQuery = cleanText(query, 240);
  if (!cleanQuery) {
    return {
      query: '',
      provider: 'empty',
      summary: '',
      results: [],
      wikipedia: [],
      offlineFallback: false,
    };
  }

  const limit = Math.min(10, Math.max(1, Number(maxResults) || 5));
  let primary = null;
  const warnings = [];

  if (tavilyApiKey) {
    try {
      primary = await searchTavily(cleanQuery, { maxResults: limit, apiKey: tavilyApiKey, fetchFn });
    } catch (error) {
      warnings.push(`Tavily unavailable: ${error.message}`);
    }
  }

  if (!primary || !primary.results.length) {
    try {
      const ddg = await searchDuckDuckGo(cleanQuery, { maxResults: limit, fetchFn });
      if (ddg.results.length || !primary) {
        primary = ddg;
      }
    } catch (error) {
      warnings.push(`DuckDuckGo unavailable: ${error.message}`);
    }
  }

  let wikipedia = [];
  if (includeWikipedia) {
    try {
      wikipedia = (await wikiLookupFn(cleanQuery)) || [];
    } catch (error) {
      warnings.push(`Wikipedia unavailable: ${error.message}`);
    }
  }

  const combined = [...(primary?.results || [])];
  const seenUrls = new Set(combined.map((r) => r.url).filter(Boolean));
  for (const wikiItem of wikipedia) {
    if (wikiItem?.url && seenUrls.has(wikiItem.url)) continue;
    combined.push(normalizeResultItem(wikiItem, 'Wikipedia'));
  }

  const isOffline = combined.length === 0 && warnings.length > 0;
  const summary =
    primary?.summary ||
    wikipedia[0]?.snippet ||
    (isOffline
      ? `Offline mode: live search providers are currently unreachable for "${cleanQuery}".`
      : '');

  return {
    query: cleanQuery,
    provider: primary?.provider || (wikipedia.length ? 'wikipedia' : isOffline ? 'offline' : 'duckduckgo'),
    summary,
    results: combined.slice(0, limit + (includeWikipedia ? 1 : 0)),
    wikipedia,
    warnings,
    offlineFallback: isOffline,
  };
}
