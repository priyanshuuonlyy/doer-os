/**
 * Doer OS - Client-side Free Student & NASA Open Knowledge Engine
 * Works directly on static Hosting (doerweb.web.app) with zero API keys required,
 * and uses the backend /api/knowledge aggregator when available.
 */

import { hasBackendApi } from './apiAvailability.js';

const SPACE_KEYWORDS_REGEX =
  /\b(space|nasa|mars|moon|lunar|jupiter|saturn|venus|mercury|neptune|uranus|earth|sun|solar|star|stars|galaxy|galaxies|nebula|black hole|supernova|quasar|pulsar|cosmos|cosmic|universe|astronomy|astrophysics|orbit|rocket|iss|james webb|jwst|hubble|exoplanet|comet|asteroid|aurora|eclipse|milky way|andromeda|antariksh|tara|brahmand|chandra|mangal)\b/i;

export function detectSpaceTopic(text = '') {
  const cleaned = `${text || ''}`.trim();
  if (!cleaned || !SPACE_KEYWORDS_REGEX.test(cleaned)) return null;

  const match = cleaned.match(SPACE_KEYWORDS_REGEX);
  const keyword = match ? match[0].toLowerCase() : 'deep space';

  const hindiMap = {
    antariksh: 'deep space nebula',
    tara: 'stars galaxy',
    brahmand: 'universe galaxies jwst',
    chandra: 'moon lunar surface',
    mangal: 'mars planet surface',
    space: 'deep space nebula',
    cosmos: 'cosmic nebula jwst',
    universe: 'deep field galaxies hubble',
  };

  return hindiMap[keyword] || keyword;
}

export const STUDENT_TOPIC_PRESETS = [
  { id: 'neuroscience', label: 'Neuroscience', query: 'neuroscience neuroplasticity brain' },
  { id: 'nervous-system', label: 'Nervous System', query: 'autonomic nervous system vagus nerve' },
  { id: 'philosophy', label: 'Philosophy', query: 'philosophy of consciousness stoicism' },
  { id: 'space-nasa', label: 'Space · NASA', query: 'james webb nebula' },
  { id: 'human-body', label: 'Human Body', query: 'human physiology homeostasis circadian rhythm' },
];

export async function fetchNasaSpaceImages(query = 'james webb nebula', limit = 4) {
  const q = `${query || 'james webb nebula'}`.trim();
  // Try backend proxy only when a local dev server or configured API base is available
  if (hasBackendApi()) {
    try {
      const res = await fetch(`/api/knowledge/nasa-images?q=${encodeURIComponent(q)}&limit=${limit}`, {
        headers: { Accept: 'application/json' },
      });
      const ct = res.headers?.get?.('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const payload = await res.json();
        if (Array.isArray(payload?.items) && payload.items.length > 0) {
          return payload.items;
        }
      }
    } catch {
      // Fallback to direct public CORS-enabled NASA API
    }
  }

  const res = await fetch(
    `https://images-api.nasa.gov/search?q=${encodeURIComponent(q)}&media_type=image&page_size=${limit}`,
    { headers: { Accept: 'application/json' } },
  );
  if (!res.ok) return [];
  const data = await res.json();
  return (data?.collection?.items || [])
    .map((item) => {
      const meta = item?.data?.[0] || {};
      const link = (item?.links || []).find((l) => l?.href);
      if (!link?.href) return null;
      return {
        id: meta.nasa_id || link.href,
        source: 'NASA Image Library',
        title: meta.title || q,
        imageUrl: link.href,
        description: `${meta.description || ''}`.replace(/<[^>]+>/g, '').slice(0, 240),
        date: (meta.date_created || '').slice(0, 10),
        credit: meta.center ? `NASA · ${meta.center}` : 'NASA Public Domain',
        url: meta.nasa_id ? `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id)}` : link.href,
      };
    })
    .filter(Boolean)
    .slice(0, limit);
}

export async function searchFreeStudentKnowledge(query) {
  const cleanQ = `${query || ''}`.trim();
  if (!cleanQ) return { query: '', results: [], sourceBreakdown: {} };

  // Prefer backend aggregator (includes arXiv XML + PubMed too) when available
  if (hasBackendApi()) {
    try {
      const res = await fetch(`/api/knowledge/search?q=${encodeURIComponent(cleanQ)}`, {
        headers: { Accept: 'application/json' },
      });
      const ct = res.headers?.get?.('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const payload = await res.json();
        if (Array.isArray(payload?.results) && payload.results.length > 0) {
          return payload;
        }
      }
    } catch {
      // Fall back to direct zero-key CORS-enabled public APIs
    }
  }

  const [nasaR, openAlexR, epmcR, wikiR, booksR, newsR] = await Promise.allSettled([
    fetchNasaSpaceImages(cleanQ, 2),
    fetch(`https://api.openalex.org/works?search=${encodeURIComponent(cleanQ)}&per-page=3&sort=cited_by_count:desc`)
      .then((r) => (r.ok ? r.json() : { results: [] }))
      .then((d) =>
        (d.results || []).map((w) => ({
          source: 'OpenAlex',
          title: w.title || 'Scholarly work',
          year: w.publication_year || null,
          snippet: `${(w.authorships || []).slice(0, 2).map((a) => a.author?.display_name).filter(Boolean).join(', ')} · Cited by ${w.cited_by_count || 0}`,
          url: w.open_access?.oa_url || w.doi || w.id || '',
        })),
      ),
    fetch(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(cleanQ)}&format=json&pageSize=3`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((d) =>
        (d?.resultList?.result || []).map((r) => ({
          source: 'Europe PMC',
          title: r.title || 'Life sciences article',
          year: r.pubYear || null,
          snippet: r.journalTitle || 'Biomedical & neuroscience paper',
          url: r.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/` : r.doi ? `https://doi.org/${r.doi}` : '',
        })),
      ),
    fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanQ)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) =>
        d?.title
          ? [{
              source: 'Wikipedia',
              title: d.title,
              imageUrl: d.thumbnail?.source || '',
              snippet: `${d.extract || ''}`.slice(0, 240),
              url: d.content_urls?.desktop?.page || '',
            }]
          : [],
      ),
    fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(cleanQ)}&limit=2&fields=key,title,author_name,first_publish_year`)
      .then((r) => (r.ok ? r.json() : { docs: [] }))
      .then((d) =>
        (d.docs || []).map((b) => ({
          source: 'Open Library',
          title: b.title || 'Book',
          year: b.first_publish_year || null,
          snippet: `Book · ${(b.author_name || ['Unknown']).slice(0, 2).join(', ')}`,
          url: b.key ? `https://openlibrary.org${b.key}` : 'https://openlibrary.org',
        })),
      ),
    SPACE_KEYWORDS_REGEX.test(cleanQ)
      ? fetch(`https://api.spaceflightnewsapi.net/v4/articles/?limit=2&search=${encodeURIComponent(cleanQ)}`)
          .then((r) => (r.ok ? r.json() : { results: [] }))
          .then((d) =>
            (d.results || []).map((a) => ({
              source: 'Spaceflight News',
              title: a.title || 'Space news',
              year: (a.published_at || '').slice(0, 4) || null,
              snippet: `${a.summary || ''}`.slice(0, 200),
              url: a.url || '',
            })),
          )
      : Promise.resolve([]),
  ]);

  const buckets = [
    ['nasa', nasaR],
    ['openalex', openAlexR],
    ['europepmc', epmcR],
    ['wikipedia', wikiR],
    ['openlibrary', booksR],
    ['spaceflight', newsR],
  ];

  const results = [];
  const sourceBreakdown = {};
  for (const [key, res] of buckets) {
    if (res.status === 'fulfilled' && Array.isArray(res.value) && res.value.length > 0) {
      sourceBreakdown[key] = res.value.length;
      results.push(...res.value);
    }
  }

  return { query: cleanQ, totalResults: results.length, sourceBreakdown, results };
}
