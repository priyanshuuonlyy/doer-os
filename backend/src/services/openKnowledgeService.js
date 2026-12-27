/**
 * Doer OS - Open Knowledge & Student Research API Suite (2027 Edition)
 * Zero-cost public APIs covering Space/NASA, Research Papers, Neuroscience,
 * Nervous System/Biology, Philosophy, Open Books, and Definitions.
 * No API keys required (NASA APOD defaults to DEMO_KEY unless NASA_API_KEY is set).
 */

const CACHE_TTL_MS = 10 * 60 * 1000;
const responseCache = new Map();

export const FREE_STUDENT_API_CATALOG = [
  { id: 'nasa-images', name: 'NASA Image & Video Library', domain: 'Space & ZenSpace', keyRequired: false, endpoint: 'https://images-api.nasa.gov/search' },
  { id: 'nasa-apod', name: 'NASA Astronomy Picture of the Day', domain: 'Space & Astronomy', keyRequired: 'DEMO_KEY default', endpoint: 'https://api.nasa.gov/planetary/apod' },
  { id: 'spaceflight-news', name: 'Spaceflight News API v4', domain: 'Live Space News', keyRequired: false, endpoint: 'https://api.spaceflightnewsapi.net/v4/articles/' },
  { id: 'openalex', name: 'OpenAlex Scholarly Graph', domain: 'All Academic Research & Philosophy', keyRequired: false, endpoint: 'https://api.openalex.org/works' },
  { id: 'arxiv', name: 'arXiv Preprints', domain: 'Physics, AI, Math, Q-Bio & Neurons', keyRequired: false, endpoint: 'https://export.arxiv.org/api/query' },
  { id: 'europepmc', name: 'Europe PMC', domain: 'Neuroscience, Nervous System & Biology', keyRequired: false, endpoint: 'https://www.ebi.ac.uk/europepmc/webservices/rest/search' },
  { id: 'pubmed', name: 'PubMed (NCBI E-utilities)', domain: 'Neuroscience, Brain & Human Body', keyRequired: false, endpoint: 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/' },
  { id: 'crossref', name: 'Crossref Works', domain: 'DOI & Citation Metadata', keyRequired: false, endpoint: 'https://api.crossref.org/works' },
  { id: 'wikipedia', name: 'Wikipedia REST API', domain: 'Open Encyclopedia & Summaries', keyRequired: false, endpoint: 'https://en.wikipedia.org/api/rest_v1/page/summary/' },
  { id: 'openlibrary', name: 'Open Library', domain: 'Free Books (Philosophy, Bio, Science)', keyRequired: false, endpoint: 'https://openlibrary.org/search.json' },
  { id: 'dictionary', name: 'Free Dictionary API', domain: 'Definitions, Phonetics & Etymology', keyRequired: false, endpoint: 'https://api.dictionaryapi.dev/api/v2/entries/en/' },
  { id: 'wikidata', name: 'Wikidata Knowledge Graph', domain: 'Structured Entities (Thinkers, Organs, Planets)', keyRequired: false, endpoint: 'https://www.wikidata.org/w/api.php' },
];

function getCached(key) {
  const entry = responseCache.get(key);
  if (entry && entry.expiresAt > Date.now()) return entry.value;
  if (entry) responseCache.delete(key);
  return null;
}

function setCached(key, value) {
  if (responseCache.size > 150) {
    const oldest = responseCache.keys().next().value;
    if (oldest) responseCache.delete(oldest);
  }
  responseCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  const opts = { headers: { Accept: 'application/json', 'User-Agent': 'DoerOS-StudentHub/1.0' } };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    opts.signal = AbortSignal.timeout(timeoutMs);
  }
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchTextWithTimeout(url, timeoutMs = 8000) {
  const opts = { headers: { 'User-Agent': 'DoerOS-StudentHub/1.0' } };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    opts.signal = AbortSignal.timeout(timeoutMs);
  }
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

function reconstructAbstract(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const words = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      words[pos] = word;
    }
  }
  return words.filter(Boolean).join(' ').slice(0, 320);
}

export async function fetchNasaApod() {
  const cacheKey = 'nasa:apod';
  const cached = getCached(cacheKey);
  if (cached) return cached;
  const apiKey = process.env.NASA_API_KEY || 'DEMO_KEY';
  const data = await fetchJsonWithTimeout(
    `https://api.nasa.gov/planetary/apod?api_key=${encodeURIComponent(apiKey)}`,
  );
  return setCached(cacheKey, {
    source: 'NASA APOD',
    title: data.title || 'Astronomy Picture of the Day',
    imageUrl: data.url || data.hdurl || '',
    hdUrl: data.hdurl || data.url || '',
    mediaType: data.media_type || 'image',
    description: `${data.explanation || ''}`.slice(0, 420),
    date: data.date || '',
    credit: data.copyright || 'NASA Public Domain',
    url: data.url || 'https://apod.nasa.gov/',
  });
}

export async function searchNasaImages(query = 'nebula galaxy', limit = 6) {
  const cleanQ = `${query || ''}`.trim() || 'deep space nebula';
  const cacheKey = `nasa:img:${cleanQ.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const data = await fetchJsonWithTimeout(
    `https://images-api.nasa.gov/search?q=${encodeURIComponent(cleanQ)}&media_type=image&page_size=${Math.min(12, Math.max(1, limit))}`,
  );
  const items = (data?.collection?.items || [])
    .map((item) => {
      const meta = item?.data?.[0] || {};
      const link = (item?.links || []).find((l) => l?.href);
      if (!link?.href) return null;
      return {
        id: meta.nasa_id || link.href,
        source: 'NASA Image Library',
        title: meta.title || cleanQ,
        imageUrl: link.href,
        description: `${meta.description || ''}`.replace(/<[^>]+>/g, '').slice(0, 320),
        date: (meta.date_created || '').slice(0, 10),
        credit: meta.center ? `NASA · ${meta.center}` : 'NASA Public Domain',
        url: meta.nasa_id ? `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id)}` : link.href,
      };
    })
    .filter(Boolean)
    .slice(0, limit);

  return setCached(cacheKey, items);
}

export async function searchOpenAlexPapers(query, limit = 4) {
  if (!query?.trim()) return [];
  const cacheKey = `openalex:${query.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const data = await fetchJsonWithTimeout(
    `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=${limit}&sort=cited_by_count:desc`,
  );
  const results = (data?.results || []).map((w) => ({
    source: 'OpenAlex',
    title: w.title || 'Untitled work',
    year: w.publication_year || null,
    citations: w.cited_by_count || 0,
    authors: (w.authorships || []).slice(0, 3).map((a) => a.author?.display_name).filter(Boolean),
    snippet: reconstructAbstract(w.abstract_inverted_index) || 'Peer-reviewed scholarly record from OpenAlex.',
    url: w.open_access?.oa_url || w.doi || w.id || '',
  }));
  return setCached(cacheKey, results);
}

export async function searchArxivPreprints(query, limit = 4) {
  if (!query?.trim()) return [];
  const cacheKey = `arxiv:${query.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const xml = await fetchTextWithTimeout(
    `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${limit}`,
  );
  const entries = xml.split('<entry>').slice(1);
  const results = entries.map((entry) => {
    const extract = (tag) => {
      const m = entry.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
      return m ? m[1].replace(/\s+/g, ' ').trim() : '';
    };
    const idUrl = extract('id');
    const authors = [...entry.matchAll(/<name>([\s\S]*?)<\/name>/gi)].slice(0, 3).map((m) => m[1].trim());
    return {
      source: 'arXiv',
      title: extract('title') || 'arXiv Preprint',
      year: extract('published').slice(0, 4) || null,
      authors,
      snippet: extract('summary').slice(0, 320),
      url: idUrl,
    };
  });
  return setCached(cacheKey, results);
}

export async function searchEuropePmc(query, limit = 4) {
  if (!query?.trim()) return [];
  const cacheKey = `epmc:${query.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const data = await fetchJsonWithTimeout(
    `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&format=json&pageSize=${limit}`,
  );
  const results = (data?.resultList?.result || []).map((r) => ({
    source: 'Europe PMC',
    title: r.title || 'Biomedical article',
    year: r.pubYear || null,
    authors: r.authorString ? r.authorString.split(',').slice(0, 3).map((s) => s.trim()) : [],
    snippet: r.journalTitle ? `${r.journalTitle} · Cited by ${r.citedByCount || 0}` : 'Open life sciences & neuroscience record.',
    url: r.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/` : r.doi ? `https://doi.org/${r.doi}` : '',
  }));
  return setCached(cacheKey, results);
}

export async function searchPubMed(query, limit = 4) {
  if (!query?.trim()) return [];
  const cacheKey = `pubmed:${query.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const search = await fetchJsonWithTimeout(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmode=json&retmax=${limit}`,
  );
  const ids = search?.esearchresult?.idlist || [];
  if (!ids.length) return [];

  const summary = await fetchJsonWithTimeout(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(',')}&retmode=json`,
  );
  const results = ids
    .map((id) => summary?.result?.[id])
    .filter(Boolean)
    .map((doc) => ({
      source: 'PubMed',
      title: doc.title || 'PubMed citation',
      year: `${doc.pubdate || ''}`.slice(0, 4) || null,
      authors: (doc.authors || []).slice(0, 3).map((a) => a.name).filter(Boolean),
      snippet: doc.fulljournalname || doc.source || 'Biomedical & neuroscience citation from NCBI PubMed.',
      url: `https://pubmed.ncbi.nlm.nih.gov/${doc.uid}/`,
    }));
  return setCached(cacheKey, results);
}

export async function searchSpaceflightNews(query = '', limit = 4) {
  const cacheKey = `sfn:${query.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const qParam = query?.trim() ? `&search=${encodeURIComponent(query.trim())}` : '';
  const data = await fetchJsonWithTimeout(
    `https://api.spaceflightnewsapi.net/v4/articles/?limit=${limit}${qParam}`,
  );
  const results = (data?.results || []).map((a) => ({
    source: 'Spaceflight News',
    title: a.title || 'Space mission update',
    year: (a.published_at || '').slice(0, 4) || null,
    imageUrl: a.image_url || '',
    snippet: `${a.summary || ''}`.slice(0, 260),
    url: a.url || '',
  }));
  return setCached(cacheKey, results);
}

export async function lookupWikipedia(query) {
  if (!query?.trim()) return [];
  const cacheKey = `wiki:${query.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const data = await fetchJsonWithTimeout(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query.trim())}`,
    );
    if (!data?.title) return [];
    return setCached(cacheKey, [{
      source: 'Wikipedia',
      title: data.title,
      imageUrl: data.thumbnail?.source || '',
      snippet: `${data.extract || ''}`.slice(0, 320),
      url: data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(data.title)}`,
    }]);
  } catch {
    return [];
  }
}

export async function searchOpenLibrary(query, limit = 4) {
  if (!query?.trim()) return [];
  const cacheKey = `ol:${query.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const data = await fetchJsonWithTimeout(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${limit}&fields=key,title,author_name,first_publish_year`,
  );
  const results = (data?.docs || []).slice(0, limit).map((b) => ({
    source: 'Open Library',
    title: b.title || 'Book',
    year: b.first_publish_year || null,
    authors: (b.author_name || []).slice(0, 3),
    snippet: `Book · ${(b.author_name || ['Unknown']).slice(0, 2).join(', ')} (${b.first_publish_year || 'n.d.'})`,
    url: b.key ? `https://openlibrary.org${b.key}` : 'https://openlibrary.org',
  }));
  return setCached(cacheKey, results);
}

export async function lookupDefinition(word) {
  const clean = `${word || ''}`.trim().split(/\s+/)[0];
  if (!clean) return null;
  const cacheKey = `dict:${clean.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const data = await fetchJsonWithTimeout(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`,
  );
  const entry = Array.isArray(data) ? data[0] : null;
  if (!entry) return null;
  return setCached(cacheKey, {
    source: 'Free Dictionary API',
    word: entry.word || clean,
    phonetic: entry.phonetic || '',
    meanings: (entry.meanings || []).slice(0, 3).map((m) => ({
      partOfSpeech: m.partOfSpeech || '',
      definition: m.definitions?.[0]?.definition || '',
      example: m.definitions?.[0]?.example || '',
    })),
  });
}

export async function searchWikidataEntities(query, limit = 4) {
  if (!query?.trim()) return [];
  const cacheKey = `wd:${query.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const data = await fetchJsonWithTimeout(
    `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(query)}&language=en&format=json&limit=${limit}`,
  );
  const results = (data?.search || []).map((item) => ({
    source: 'Wikidata',
    title: item.label || item.id,
    snippet: item.description || 'Structured knowledge graph entity.',
    url: item.concepturi || `https://www.wikidata.org/wiki/${item.id}`,
  }));
  return setCached(cacheKey, results);
}

export async function aggregateStudentKnowledge(query, sources = ['nasa', 'openalex', 'arxiv', 'europepmc', 'wikipedia', 'openlibrary']) {
  const enabled = new Set(sources.map((s) => `${s}`.trim().toLowerCase()));
  const tasks = [];

  if (enabled.has('nasa')) tasks.push(searchNasaImages(query, 3).then((r) => ({ key: 'nasa', items: r })));
  if (enabled.has('openalex')) tasks.push(searchOpenAlexPapers(query, 3).then((r) => ({ key: 'openalex', items: r })));
  if (enabled.has('arxiv')) tasks.push(searchArxivPreprints(query, 3).then((r) => ({ key: 'arxiv', items: r })));
  if (enabled.has('europepmc')) tasks.push(searchEuropePmc(query, 3).then((r) => ({ key: 'europepmc', items: r })));
  if (enabled.has('pubmed')) tasks.push(searchPubMed(query, 3).then((r) => ({ key: 'pubmed', items: r })));
  if (enabled.has('spaceflight')) tasks.push(searchSpaceflightNews(query, 3).then((r) => ({ key: 'spaceflight', items: r })));
  if (enabled.has('wikipedia')) tasks.push(lookupWikipedia(query).then((r) => ({ key: 'wikipedia', items: r })));
  if (enabled.has('openlibrary')) tasks.push(searchOpenLibrary(query, 3).then((r) => ({ key: 'openlibrary', items: r })));
  if (enabled.has('wikidata')) tasks.push(searchWikidataEntities(query, 3).then((r) => ({ key: 'wikidata', items: r })));

  const settled = await Promise.allSettled(tasks);
  const bySource = {};
  const results = [];
  for (const s of settled) {
    if (s.status === 'fulfilled' && s.value) {
      bySource[s.value.key] = s.value.items.length;
      results.push(...s.value.items);
    }
  }

  return {
    query,
    totalResults: results.length,
    sourceBreakdown: bySource,
    results,
    fetchedAt: new Date().toISOString(),
  };
}
