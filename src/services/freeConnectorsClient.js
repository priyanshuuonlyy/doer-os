/**
 * Doer OS - Browser-Safe Free Connectors Client
 * Prefers local backend `/api/connectors-v2/*` when available (unlocking Tavily, YouTube Data API v3,
 * Qdrant/ChromaDB, and Ollama tool execution), and gracefully falls back to zero-key public CORS APIs
 * + IndexedDB visual memory on static Hosting (doerweb.web.app).
 */

import { localCache } from './localCache.js';
import { fetchNasaSpaceImages } from './openKnowledgeClient.js';
import { dispatchPlayerCommand } from './youtubePlayerBus.js';

function isLocalhostHost() {
  return (
    typeof window !== 'undefined' &&
    /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname || '')
  );
}

async function tryBackendJson(path, options = {}) {
  if (!isLocalhostHost()) return null;
  try {
    const res = await fetch(path, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    });
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function searchWebClient(query, { maxResults = 5 } = {}) {
  const cleanQ = `${query || ''}`.trim();
  if (!cleanQ) return { query: '', provider: 'empty', summary: '', results: [] };

  const backend = await tryBackendJson('/api/connectors-v2/search-web', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: cleanQ, maxResults, includeWikipedia: true }),
  });
  if (backend?.results?.length) return backend;

  const [wikiR, ddgR] = await Promise.allSettled([
    fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanQ)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) =>
        d?.title
          ? [{
              source: 'Wikipedia',
              title: d.title,
              url: d.content_urls?.desktop?.page || '',
              snippet: `${d.extract || ''}`.slice(0, 320),
              imageUrl: d.thumbnail?.source || '',
            }]
          : [],
      ),
    fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQ)}&format=json&no_html=1&skip_disambig=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = [];
        if (d?.AbstractText) {
          list.push({
            source: d.AbstractSource || 'DuckDuckGo',
            title: d.Heading || cleanQ,
            url: d.AbstractURL || '',
            snippet: `${d.AbstractText}`.slice(0, 320),
          });
        }
        return list;
      }),
  ]);

  const wiki = wikiR.status === 'fulfilled' ? wikiR.value : [];
  const ddg = ddgR.status === 'fulfilled' ? ddgR.value : [];
  const results = [...ddg, ...wiki].slice(0, maxResults);

  return {
    query: cleanQ,
    provider: results.length ? (ddg.length ? 'duckduckgo+wikipedia' : 'wikipedia') : 'offline',
    summary: results[0]?.snippet || '',
    results,
    offlineFallback: results.length === 0,
  };
}

export async function fetchWikimediaCommonsClient(query, limit = 4) {
  const cleanQ = `${query || ''}`.trim();
  if (!cleanQ) return [];

  const backend = await tryBackendJson(
    `/api/connectors-v2/commons-image?q=${encodeURIComponent(cleanQ)}&limit=${limit}`,
  );
  if (Array.isArray(backend?.images) && backend.images.length) {
    return backend.images;
  }

  try {
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.searchParams.set('action', 'query');
    url.searchParams.set('generator', 'search');
    url.searchParams.set('gsrnamespace', '6');
    url.searchParams.set('gsrsearch', cleanQ);
    url.searchParams.set('gsrlimit', String(Math.min(8, Math.max(1, limit)) * 2));
    url.searchParams.set('prop', 'imageinfo');
    url.searchParams.set('iiprop', 'url|extmetadata|mime');
    url.searchParams.set('iiurlwidth', '1280');
    url.searchParams.set('format', 'json');
    url.searchParams.set('origin', '*');

    const res = await fetch(url.toString());
    if (!res.ok) return [];
    const data = await res.json();
    return Object.values(data?.query?.pages || {})
      .map((page) => {
        const info = page?.imageinfo?.[0];
        if (!info || !/^image\/(jpeg|png|webp|gif)$/i.test(info.mime || '')) return null;
        const meta = info.extmetadata || {};
        return {
          id: `commons:${page.pageid}`,
          source: 'Wikimedia Commons',
          title: `${page.title || cleanQ}`.replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' '),
          imageUrl: info.thumburl || info.url,
          description: `${meta.ImageDescription?.value || ''}`.replace(/<[^>]+>/g, '').slice(0, 240),
          credit: `${meta.Artist?.value || 'Wikimedia Commons'}`.replace(/<[^>]+>/g, '').slice(0, 80),
          url: info.descriptionurl || info.url,
        };
      })
      .filter(Boolean)
      .slice(0, limit);
  } catch {
    return [];
  }
}

export async function fetchWikipediaPageImagesClient(query, limit = 6) {
  const cleanQ = `${query || ''}`.trim();
  if (!cleanQ) return [];
  try {
    const url = new URL('https://en.wikipedia.org/w/api.php');
    url.searchParams.set('action', 'query');
    url.searchParams.set('generator', 'search');
    url.searchParams.set('gsrsearch', cleanQ);
    url.searchParams.set('gsrlimit', String(Math.min(12, Math.max(4, limit * 2))));
    url.searchParams.set('prop', 'pageimages|description');
    url.searchParams.set('piprop', 'thumbnail');
    url.searchParams.set('pithumbsize', '640');
    url.searchParams.set('format', 'json');
    url.searchParams.set('origin', '*');

    const res = await fetch(url.toString());
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    return pages
      .sort((a, b) => (a.index || 999) - (b.index || 999))
      .map((page) => {
        const src = page?.thumbnail?.source;
        if (!src) return null;
        return {
          id: `wiki:${page.pageid}`,
          source: 'Wikipedia',
          title: page.title || cleanQ,
          imageUrl: src,
          description: `${page.description || ''}`.slice(0, 220),
          credit: 'Wikipedia · Wikimedia',
          url: `https://en.wikipedia.org/?curid=${page.pageid}`,
        };
      })
      .filter(Boolean)
      .slice(0, limit);
  } catch {
    return [];
  }
}

export async function fetchVisualCardsClient(query, { preferNasa = false, limit = 3 } = {}) {
  if (preferNasa) {
    const nasa = await fetchNasaSpaceImages(query, limit).catch(() => []);
    if (nasa.length) return nasa;
  }
  const [wikiR, commonsR] = await Promise.allSettled([
    fetchWikipediaPageImagesClient(query, limit),
    fetchWikimediaCommonsClient(query, limit),
  ]);
  const wiki = wikiR.status === 'fulfilled' && Array.isArray(wikiR.value) ? wikiR.value : [];
  const commons = commonsR.status === 'fulfilled' && Array.isArray(commonsR.value) ? commonsR.value : [];
  const seen = new Set();
  const merged = [];
  for (const item of [...wiki, ...commons]) {
    if (!item?.imageUrl || seen.has(item.imageUrl)) continue;
    seen.add(item.imageUrl);
    merged.push(item);
    if (merged.length >= limit) break;
  }
  if (merged.length) return merged;
  return fetchNasaSpaceImages(query, limit).catch(() => []);
}

export async function saveVisualMemoryCardClient(card) {
  const savedLocal = await localCache.saveMemoryCard(card);
  // Best-effort sync to backend JSONL / ChromaDB / Qdrant when running locally
  void tryBackendJson('/api/connectors-v2/memory-cards', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(savedLocal),
  });
  return savedLocal;
}

export async function recallVisualMemoryCardsClient(query = '', limit = 5) {
  const localCards = await localCache.recallMemoryCards(query, limit);
  if (localCards.length) return localCards;
  const backend = await tryBackendJson(
    `/api/connectors-v2/memory-cards?q=${encodeURIComponent(query)}&limit=${limit}`,
  );
  return Array.isArray(backend?.cards) ? backend.cards : [];
}

export async function searchEmbeddableYouTubeClient(query = 'lofi focus beats', { mode = 'music', limit = 6 } = {}) {
  const cleanQ = `${query || 'lofi focus beats'}`.trim();
  const v2 = await tryBackendJson(
    `/api/connectors-v2/youtube-search?q=${encodeURIComponent(cleanQ)}&mode=${encodeURIComponent(mode)}&limit=${limit}`,
  );
  if (Array.isArray(v2?.items) && v2.items.length > 0) {
    return v2;
  }

  const legacy = await tryBackendJson(`/api/youtube/search?q=${encodeURIComponent(cleanQ)}`);
  if (Array.isArray(legacy?.items) && legacy.items.length > 0) {
    return {
      query: cleanQ,
      provider: 'youtube-legacy-proxy',
      embeddableOnly: true,
      items: legacy.items,
    };
  }

  return {
    query: cleanQ,
    provider: 'offline-sample',
    embeddableOnly: true,
    items: [
      {
        videoId: 'jfKfPfyJRdk',
        title: 'Lofi Girl · Beats to relax/study to',
        channel: 'Lofi Girl',
        thumb: 'https://i.ytimg.com/vi/jfKfPfyJRdk/mqdefault.jpg',
        embedUrl: 'https://www.youtube.com/embed/jfKfPfyJRdk?enablejsapi=1',
        watchUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
      },
      {
        videoId: '4xDzrJKXOOY',
        title: 'Synthwave Radio · Beats to chill/game to',
        channel: 'Lofi Girl',
        thumb: 'https://i.ytimg.com/vi/4xDzrJKXOOY/mqdefault.jpg',
        embedUrl: 'https://www.youtube.com/embed/4xDzrJKXOOY?enablejsapi=1',
        watchUrl: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
      },
    ],
  };
}

export async function dispatchYouTubeToolAction(result) {
  if (result?.playerCommand) {
    dispatchPlayerCommand(result.playerCommand);
  }
}
