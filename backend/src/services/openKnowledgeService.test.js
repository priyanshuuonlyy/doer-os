/**
 * Doer OS - Open Knowledge Service Unit Test Suite
 * Executable via Node.js: node backend/src/services/openKnowledgeService.test.js
 * Hermetic: mocks globalThis.fetch with zero network access.
 */
import assert from 'assert';
import {
  FREE_STUDENT_API_CATALOG,
  fetchNasaApod,
  searchNasaImages,
  searchOpenAlexPapers,
  searchArxivPreprints,
  searchEuropePmc,
  searchPubMed,
  searchSpaceflightNews,
  lookupWikipedia,
  searchOpenLibrary,
  lookupDefinition,
  searchWikidataEntities,
  aggregateStudentKnowledge,
} from './openKnowledgeService.js';

const ORIGINAL_FETCH = globalThis.fetch;
const ORIGINAL_NASA_API_KEY = process.env.NASA_API_KEY;

function createMockResponse({ ok = true, status = 200, jsonData = null, textData = '' } = {}) {
  return {
    ok,
    status,
    async json() {
      return jsonData;
    },
    async text() {
      return textData;
    },
  };
}

async function withMockFetch(handler, fn) {
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    const urlStr = String(url);
    calls.push({ url: urlStr, opts });
    return handler(urlStr, opts, calls);
  };
  try {
    return await fn(calls);
  } finally {
    globalThis.fetch = ORIGINAL_FETCH;
    if (ORIGINAL_NASA_API_KEY === undefined) {
      delete process.env.NASA_API_KEY;
    } else {
      process.env.NASA_API_KEY = ORIGINAL_NASA_API_KEY;
    }
  }
}

async function loadFreshService(tag) {
  return import(`./openKnowledgeService.js?test=${encodeURIComponent(tag)}`);
}

async function runTests() {
  console.log('--- Starting Open Knowledge Service Unit Test Suite ---');
  let passed = 0;

  async function test(name, fn) {
    process.stdout.write(`Running: ${name}... `);
    await fn();
    passed += 1;
    console.log('PASSED');
  }

  // 1. Catalog verification
  await test('FREE_STUDENT_API_CATALOG lists >= 10 required free APIs with valid metadata', () => {
    assert.ok(Array.isArray(FREE_STUDENT_API_CATALOG), 'Catalog must be an array');
    assert.ok(
      FREE_STUDENT_API_CATALOG.length >= 10,
      `Expected at least 10 APIs, got ${FREE_STUDENT_API_CATALOG.length}`,
    );

    const ids = new Set(FREE_STUDENT_API_CATALOG.map((api) => api.id));
    assert.strictEqual(ids.size, FREE_STUDENT_API_CATALOG.length, 'API ids must be unique');

    const namesAndIds = FREE_STUDENT_API_CATALOG.map((api) => `${api.id} ${api.name}`.toLowerCase());
    const required = [
      { label: 'NASA', match: /nasa/ },
      { label: 'OpenAlex', match: /openalex/ },
      { label: 'arXiv', match: /arxiv/ },
      { label: 'Europe PMC', match: /europe\s?pmc/ },
      { label: 'PubMed', match: /pubmed/ },
      { label: 'Wikipedia', match: /wikipedia/ },
      { label: 'Open Library', match: /open\s?library/ },
      { label: 'Spaceflight News', match: /spaceflight\s?news/ },
      { label: 'Dictionary', match: /dictionary/ },
      { label: 'Wikidata', match: /wikidata/ },
    ];
    for (const req of required) {
      assert.ok(
        namesAndIds.some((entry) => req.match.test(entry)),
        `Catalog must include ${req.label}`,
      );
    }

    for (const api of FREE_STUDENT_API_CATALOG) {
      assert.ok(typeof api.id === 'string' && api.id.length > 0);
      assert.ok(typeof api.name === 'string' && api.name.length > 0);
      assert.ok(typeof api.domain === 'string' && api.domain.length > 0);
      assert.ok(api.keyRequired === false || typeof api.keyRequired === 'string');
      assert.ok(typeof api.endpoint === 'string' && api.endpoint.startsWith('https://'));
    }
  });

  // 2. fetchNasaApod: DEMO_KEY default, normalization, truncation, and caching
  await test('fetchNasaApod normalizes response, defaults to DEMO_KEY, and caches', async () => {
    delete process.env.NASA_API_KEY;
    const longExplanation = 'A'.repeat(500);
    await withMockFetch(
      async (url, opts) => {
        assert.ok(url.startsWith('https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY'));
        assert.strictEqual(opts?.headers?.Accept, 'application/json');
        assert.strictEqual(opts?.headers?.['User-Agent'], 'DoerOS-StudentHub/1.0');
        return createMockResponse({
          jsonData: {
            title: 'Carina Nebula Cliffs',
            url: 'https://apod.nasa.gov/apod/image/carina.jpg',
            hdurl: 'https://apod.nasa.gov/apod/image/carina_hd.jpg',
            media_type: 'image',
            explanation: longExplanation,
            date: '2026-12-25',
            copyright: 'NASA/ESA/CSA',
          },
        });
      },
      async (calls) => {
        const first = await fetchNasaApod();
        assert.deepStrictEqual(first, {
          source: 'NASA APOD',
          title: 'Carina Nebula Cliffs',
          imageUrl: 'https://apod.nasa.gov/apod/image/carina.jpg',
          hdUrl: 'https://apod.nasa.gov/apod/image/carina_hd.jpg',
          mediaType: 'image',
          description: 'A'.repeat(420),
          date: '2026-12-25',
          credit: 'NASA/ESA/CSA',
          url: 'https://apod.nasa.gov/apod/image/carina.jpg',
        });

        const second = await fetchNasaApod();
        assert.deepStrictEqual(second, first);
        assert.strictEqual(calls.length, 1, 'Repeated fetchNasaApod call must use cache');
      },
    );
  });

  // 3. fetchNasaApod: custom NASA_API_KEY, defaults, and HTTP failure propagation
  await test('fetchNasaApod uses NASA_API_KEY, applies fallbacks, and throws on HTTP error', async () => {
    const fresh = await loadFreshService('apod-custom-key');
    process.env.NASA_API_KEY = 'secret test/key';
    await withMockFetch(
      async (url) => {
        assert.ok(url.includes('api_key=secret%20test%2Fkey'));
        return createMockResponse({ ok: false, status: 429 });
      },
      async () => {
        await assert.rejects(() => fresh.fetchNasaApod(), /HTTP 429/);
      },
    );

    await withMockFetch(
      async () => createMockResponse({ jsonData: {} }),
      async () => {
        const res = await fresh.fetchNasaApod();
        assert.deepStrictEqual(res, {
          source: 'NASA APOD',
          title: 'Astronomy Picture of the Day',
          imageUrl: '',
          hdUrl: '',
          mediaType: 'image',
          description: '',
          date: '',
          credit: 'NASA Public Domain',
          url: 'https://apod.nasa.gov/',
        });
      },
    );
  });

  // 4. searchNasaImages
  await test('searchNasaImages strips HTML, filters missing links, clamps page_size, and normalizes', async () => {
    const longDesc = `<b>Orion</b> ${'x'.repeat(350)}`;
    await withMockFetch(
      async (url) => {
        assert.ok(url.includes('q=deep%20space%20nebula'));
        assert.ok(url.includes('media_type=image'));
        assert.ok(url.includes('page_size=12'));
        return createMockResponse({
          jsonData: {
            collection: {
              items: [
                {
                  data: [{
                    nasa_id: 'PIA 12345',
                    title: 'Orion Core',
                    description: longDesc,
                    date_created: '2026-04-12T10:20:30Z',
                    center: 'JPL',
                  }],
                  links: [{ href: 'https://images-assets.nasa.gov/image/orion.jpg' }],
                },
                {
                  data: [{ nasa_id: 'NO_LINK', title: 'Should Be Filtered' }],
                  links: [{}],
                },
                {
                  data: [{}],
                  links: [{ href: 'https://images-assets.nasa.gov/image/fallback.jpg' }],
                },
              ],
            },
          },
        });
      },
      async () => {
        const items = await searchNasaImages('', 20);
        assert.strictEqual(items.length, 2);
        assert.strictEqual(items[0].id, 'PIA 12345');
        assert.strictEqual(items[0].source, 'NASA Image Library');
        assert.strictEqual(items[0].title, 'Orion Core');
        assert.strictEqual(items[0].imageUrl, 'https://images-assets.nasa.gov/image/orion.jpg');
        assert.ok(!items[0].description.includes('<b>'), 'HTML tags must be stripped');
        assert.strictEqual(items[0].description.length, 320);
        assert.strictEqual(items[0].date, '2026-04-12');
        assert.strictEqual(items[0].credit, 'NASA · JPL');
        assert.strictEqual(items[0].url, 'https://images.nasa.gov/details/PIA%2012345');

        assert.strictEqual(items[1].id, 'https://images-assets.nasa.gov/image/fallback.jpg');
        assert.strictEqual(items[1].title, 'deep space nebula');
        assert.strictEqual(items[1].credit, 'NASA Public Domain');
        assert.strictEqual(items[1].url, 'https://images-assets.nasa.gov/image/fallback.jpg');
      },
    );

    await withMockFetch(
      async (url) => {
        assert.ok(url.includes('page_size=1'));
        return createMockResponse({
          jsonData: {
            collection: {
              items: [
                { data: [{ nasa_id: 'A' }], links: [{ href: 'https://example.com/a.jpg' }] },
                { data: [{ nasa_id: 'B' }], links: [{ href: 'https://example.com/b.jpg' }] },
              ],
            },
          },
        });
      },
      async () => {
        const limited = await searchNasaImages('saturn rings', 0);
        assert.strictEqual(limited.length, 0);
      },
    );
  });

  // 5. searchOpenAlexPapers
  await test('searchOpenAlexPapers reconstructs inverted abstracts, handles blanks, and caches', async () => {
    await withMockFetch(
      async () => {
        throw new Error('fetch should not be called for blank query');
      },
      async () => {
        assert.deepStrictEqual(await searchOpenAlexPapers('  '), []);
      },
    );

    await withMockFetch(
      async (url) => {
        assert.ok(url.startsWith('https://api.openalex.org/works?'));
        assert.ok(url.includes('search=Synaptic%20Plasticity'));
        assert.ok(url.includes('per-page=2'));
        assert.ok(url.includes('sort=cited_by_count:desc'));
        return createMockResponse({
          jsonData: {
            results: [
              {
                title: 'Long-Term Potentiation',
                publication_year: 2024,
                cited_by_count: 1420,
                authorships: [
                  { author: { display_name: 'Alice' } },
                  { author: {} },
                  { author: { display_name: 'Bob' } },
                  { author: { display_name: 'Carol' } },
                  { author: { display_name: 'Dave' } },
                ],
                abstract_inverted_index: {
                  Neural: [0],
                  circuits: [1, 4],
                  adapt: [2],
                  as: [3],
                  ignore: 'not-an-array',
                },
                open_access: { oa_url: 'https://oa.example.org/ltp.pdf' },
                doi: 'https://doi.org/10.1000/ltp',
                id: 'https://openalex.org/W1',
              },
              {
                abstract_inverted_index: null,
                doi: 'https://doi.org/10.1000/fallback',
              },
            ],
          },
        });
      },
      async (calls) => {
        const res = await searchOpenAlexPapers('Synaptic Plasticity', 2);
        assert.strictEqual(res.length, 2);
        assert.deepStrictEqual(res[0], {
          source: 'OpenAlex',
          title: 'Long-Term Potentiation',
          year: 2024,
          citations: 1420,
          authors: ['Alice', 'Bob'],
          snippet: 'Neural circuits adapt as circuits',
          url: 'https://oa.example.org/ltp.pdf',
        });
        assert.deepStrictEqual(res[1], {
          source: 'OpenAlex',
          title: 'Untitled work',
          year: null,
          citations: 0,
          authors: [],
          snippet: 'Peer-reviewed scholarly record from OpenAlex.',
          url: 'https://doi.org/10.1000/fallback',
        });

        const cached = await searchOpenAlexPapers('synaptic plasticity', 2);
        assert.deepStrictEqual(cached, res);
        assert.strictEqual(calls.length, 1, 'Case-insensitive cache hit expected');
      },
    );
  });

  // 6. searchArxivPreprints (XML parsing)
  await test('searchArxivPreprints parses Atom XML entries, collapses whitespace, and handles defaults', async () => {
    await withMockFetch(
      async () => {
        throw new Error('fetch should not be called for blank query');
      },
      async () => {
        assert.deepStrictEqual(await searchArxivPreprints(''), []);
      },
    );

    const longSummary = `Quantum   brain\n  dynamics ${'z'.repeat(340)}`;
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>ArXiv Query</title>
  <entry>
    <id>http://arxiv.org/abs/2601.12345v1</id>
    <published>2026-01-15T12:00:00Z</published>
    <title type="text">
      Spiking Neural
      Architectures
    </title>
    <summary>${longSummary}</summary>
    <author><name> Ada Lovelace </name></author>
    <author><name>Alan Turing</name></author>
    <author><name>Grace Hopper</name></author>
    <author><name>Donald Knuth</name></author>
  </entry>
  <entry>
    <id>http://arxiv.org/abs/2601.99999v1</id>
  </entry>
</feed>`;

    await withMockFetch(
      async (url, opts) => {
        assert.ok(url.startsWith('https://export.arxiv.org/api/query?'));
        assert.ok(url.includes('search_query=all:spiking%20neurons'));
        assert.ok(url.includes('max_results=3'));
        assert.strictEqual(opts?.headers?.['User-Agent'], 'DoerOS-StudentHub/1.0');
        return createMockResponse({ textData: sampleXml });
      },
      async () => {
        const res = await searchArxivPreprints('spiking neurons', 3);
        assert.strictEqual(res.length, 2);
        assert.strictEqual(res[0].source, 'arXiv');
        assert.strictEqual(res[0].title, 'Spiking Neural Architectures');
        assert.strictEqual(res[0].year, '2026');
        assert.deepStrictEqual(res[0].authors, ['Ada Lovelace', 'Alan Turing', 'Grace Hopper']);
        assert.ok(res[0].snippet.startsWith('Quantum brain dynamics zzz'));
        assert.strictEqual(res[0].snippet.length, 320);
        assert.strictEqual(res[0].url, 'http://arxiv.org/abs/2601.12345v1');

        assert.deepStrictEqual(res[1], {
          source: 'arXiv',
          title: 'arXiv Preprint',
          year: null,
          authors: [],
          snippet: '',
          url: 'http://arxiv.org/abs/2601.99999v1',
        });
      },
    );

    await withMockFetch(
      async () => createMockResponse({ textData: '<feed></feed>' }),
      async () => {
        assert.deepStrictEqual(await searchArxivPreprints('nonexistent topic xyz', 2), []);
      },
    );
  });

  // 7. searchEuropePmc
  await test('searchEuropePmc normalizes journal/citation snippets, authors, and DOI/PMID URLs', async () => {
    await withMockFetch(
      async () => createMockResponse({
        jsonData: {
          resultList: {
            result: [
              {
                title: 'Vagus Nerve Stimulation',
                pubYear: '2025',
                authorString: 'Smith J, Doe A, Lee K, Patel R',
                journalTitle: 'Nature Neuroscience',
                citedByCount: 42,
                pmid: '12345678',
                doi: '10.1038/example',
              },
              {
                doi: '10.1016/bio.2023',
              },
            ],
          },
        },
      }),
      async () => {
        const res = await searchEuropePmc('vagus nerve', 2);
        assert.deepStrictEqual(res, [
          {
            source: 'Europe PMC',
            title: 'Vagus Nerve Stimulation',
            year: '2025',
            authors: ['Smith J', 'Doe A', 'Lee K'],
            snippet: 'Nature Neuroscience · Cited by 42',
            url: 'https://pubmed.ncbi.nlm.nih.gov/12345678/',
          },
          {
            source: 'Europe PMC',
            title: 'Biomedical article',
            year: null,
            authors: [],
            snippet: 'Open life sciences & neuroscience record.',
            url: 'https://doi.org/10.1016/bio.2023',
          },
        ]);
      },
    );
    assert.deepStrictEqual(await searchEuropePmc(''), []);
  });

  // 8. searchPubMed (two-step esearch + esummary and empty idlist)
  await test('searchPubMed chains esearch and esummary and skips esummary on empty results', async () => {
    await withMockFetch(
      async (url) => {
        assert.ok(url.includes('esearch.fcgi'));
        return createMockResponse({ jsonData: { esearchresult: { idlist: [] } } });
      },
      async (calls) => {
        const empty = await searchPubMed('no matching pubmed query', 3);
        assert.deepStrictEqual(empty, []);
        assert.strictEqual(calls.length, 1, 'esummary must not be called when idlist is empty');
      },
    );

    await withMockFetch(
      async (url) => {
        if (url.includes('esearch.fcgi')) {
          assert.ok(url.includes('term=hippocampus'));
          assert.ok(url.includes('retmax=2'));
          return createMockResponse({
            jsonData: { esearchresult: { idlist: ['111', '999', '222'] } },
          });
        }
        assert.ok(url.includes('esummary.fcgi'));
        assert.ok(url.includes('id=111,999,222'));
        return createMockResponse({
          jsonData: {
            result: {
              '111': {
                uid: '111',
                title: 'Hippocampal Replay',
                pubdate: '2026 May',
                authors: [{ name: 'A1' }, { name: 'A2' }, { name: 'A3' }, { name: 'A4' }],
                fulljournalname: 'Neuron',
              },
              '222': {
                uid: '222',
                source: 'Cell',
              },
            },
          },
        });
      },
      async (calls) => {
        const res = await searchPubMed('hippocampus', 2);
        assert.strictEqual(calls.length, 2);
        assert.deepStrictEqual(res, [
          {
            source: 'PubMed',
            title: 'Hippocampal Replay',
            year: '2026',
            authors: ['A1', 'A2', 'A3'],
            snippet: 'Neuron',
            url: 'https://pubmed.ncbi.nlm.nih.gov/111/',
          },
          {
            source: 'PubMed',
            title: 'PubMed citation',
            year: null,
            authors: [],
            snippet: 'Cell',
            url: 'https://pubmed.ncbi.nlm.nih.gov/222/',
          },
        ]);
      },
    );
  });

  // 9. searchSpaceflightNews
  await test('searchSpaceflightNews omits empty search param and normalizes articles', async () => {
    await withMockFetch(
      async (url) => {
        assert.strictEqual(url, 'https://api.spaceflightnewsapi.net/v4/articles/?limit=2');
        return createMockResponse({
          jsonData: {
            results: [
              {
                title: 'Artemis Update',
                published_at: '2026-11-01T00:00:00Z',
                image_url: 'https://cdn.example.com/artemis.jpg',
                summary: 'S'.repeat(300),
                url: 'https://space.example.com/artemis',
              },
            ],
          },
        });
      },
      async () => {
        const res = await searchSpaceflightNews('', 2);
        assert.strictEqual(res.length, 1);
        assert.deepStrictEqual(res[0], {
          source: 'Spaceflight News',
          title: 'Artemis Update',
          year: '2026',
          imageUrl: 'https://cdn.example.com/artemis.jpg',
          snippet: 'S'.repeat(260),
          url: 'https://space.example.com/artemis',
        });
      },
    );

    await withMockFetch(
      async (url) => {
        assert.ok(url.includes('&search=Mars%20rover'));
        return createMockResponse({ jsonData: { results: [] } });
      },
      async () => {
        assert.deepStrictEqual(await searchSpaceflightNews('Mars rover', 3), []);
      },
    );
  });

  // 10. lookupWikipedia (normal, missing title, error swallowed to [])
  await test('lookupWikipedia normalizes summaries and degrades errors cleanly to []', async () => {
    assert.deepStrictEqual(await lookupWikipedia('   '), []);

    await withMockFetch(
      async (url) => {
        assert.strictEqual(
          url,
          'https://en.wikipedia.org/api/rest_v1/page/summary/Marcus%20Aurelius',
        );
        return createMockResponse({
          jsonData: {
            title: 'Marcus Aurelius',
            thumbnail: { source: 'https://upload.wikimedia.org/marcus.jpg' },
            extract: 'E'.repeat(400),
            content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Marcus_Aurelius' } },
          },
        });
      },
      async () => {
        const res = await lookupWikipedia('Marcus Aurelius');
        assert.deepStrictEqual(res, [{
          source: 'Wikipedia',
          title: 'Marcus Aurelius',
          imageUrl: 'https://upload.wikimedia.org/marcus.jpg',
          snippet: 'E'.repeat(320),
          url: 'https://en.wikipedia.org/wiki/Marcus_Aurelius',
        }]);
      },
    );

    await withMockFetch(
      async () => createMockResponse({ jsonData: { extract: 'Missing title' } }),
      async () => {
        assert.deepStrictEqual(await lookupWikipedia('NoTitleTopic'), []);
      },
    );

    await withMockFetch(
      async () => createMockResponse({ ok: false, status: 404 }),
      async () => {
        assert.deepStrictEqual(await lookupWikipedia('UnknownWikiPage'), []);
      },
    );
  });

  // 11. searchOpenLibrary
  await test('searchOpenLibrary normalizes books, authors, and fallback fields', async () => {
    assert.deepStrictEqual(await searchOpenLibrary(''), []);

    await withMockFetch(
      async (url) => {
        assert.ok(url.startsWith('https://openlibrary.org/search.json?'));
        assert.ok(url.includes('q=meditations'));
        assert.ok(url.includes('limit=2'));
        return createMockResponse({
          jsonData: {
            docs: [
              {
                key: '/works/OL123W',
                title: 'Meditations',
                author_name: ['Marcus Aurelius', 'Gregory Hays', 'Third Author', 'Fourth'],
                first_publish_year: 1559,
              },
              {
                title: 'Anonymous Treatise',
              },
              {
                title: 'Should Be Sliced',
              },
            ],
          },
        });
      },
      async () => {
        const res = await searchOpenLibrary('meditations', 2);
        assert.deepStrictEqual(res, [
          {
            source: 'Open Library',
            title: 'Meditations',
            year: 1559,
            authors: ['Marcus Aurelius', 'Gregory Hays', 'Third Author'],
            snippet: 'Book · Marcus Aurelius, Gregory Hays (1559)',
            url: 'https://openlibrary.org/works/OL123W',
          },
          {
            source: 'Open Library',
            title: 'Anonymous Treatise',
            year: null,
            authors: [],
            snippet: 'Book · Unknown (n.d.)',
            url: 'https://openlibrary.org',
          },
        ]);
      },
    );
  });

  // 12. lookupDefinition
  await test('lookupDefinition uses first word, limits meanings to 3, and handles empty results', async () => {
    assert.strictEqual(await lookupDefinition('   '), null);

    await withMockFetch(
      async (url) => {
        assert.strictEqual(
          url,
          'https://api.dictionaryapi.dev/api/v2/entries/en/epistemology',
        );
        return createMockResponse({
          jsonData: [
            {
              word: 'epistemology',
              phonetic: '/ɪˌpɪstəˈmɒlədʒi/',
              meanings: [
                {
                  partOfSpeech: 'noun',
                  definitions: [{ definition: 'Theory of knowledge.', example: 'Courses in epistemology.' }],
                },
                { partOfSpeech: 'verb', definitions: [{ definition: 'Def 2' }] },
                { partOfSpeech: 'adj', definitions: [{ definition: 'Def 3' }] },
                { partOfSpeech: 'adv', definitions: [{ definition: 'Def 4' }] },
              ],
            },
          ],
        });
      },
      async () => {
        const res = await lookupDefinition('  epistemology philosophy  ');
        assert.deepStrictEqual(res, {
          source: 'Free Dictionary API',
          word: 'epistemology',
          phonetic: '/ɪˌpɪstəˈmɒlədʒi/',
          meanings: [
            { partOfSpeech: 'noun', definition: 'Theory of knowledge.', example: 'Courses in epistemology.' },
            { partOfSpeech: 'verb', definition: 'Def 2', example: '' },
            { partOfSpeech: 'adj', definition: 'Def 3', example: '' },
          ],
        });
      },
    );

    await withMockFetch(
      async () => createMockResponse({ jsonData: [] }),
      async () => {
        assert.strictEqual(await lookupDefinition('nonexistentword'), null);
      },
    );
  });

  // 13. searchWikidataEntities
  await test('searchWikidataEntities normalizes entity records and concept URIs', async () => {
    assert.deepStrictEqual(await searchWikidataEntities(' '), []);

    await withMockFetch(
      async (url) => {
        assert.ok(url.startsWith('https://www.wikidata.org/w/api.php?action=wbsearchentities'));
        assert.ok(url.includes('search=cortisol'));
        assert.ok(url.includes('limit=2'));
        return createMockResponse({
          jsonData: {
            search: [
              {
                id: 'Q190875',
                label: 'cortisol',
                description: 'steroid hormone',
                concepturi: 'http://www.wikidata.org/entity/Q190875',
              },
              {
                id: 'Q999999',
              },
            ],
          },
        });
      },
      async () => {
        const res = await searchWikidataEntities('cortisol', 2);
        assert.deepStrictEqual(res, [
          {
            source: 'Wikidata',
            title: 'cortisol',
            snippet: 'steroid hormone',
            url: 'http://www.wikidata.org/entity/Q190875',
          },
          {
            source: 'Wikidata',
            title: 'Q999999',
            snippet: 'Structured knowledge graph entity.',
            url: 'https://www.wikidata.org/wiki/Q999999',
          },
        ]);
      },
    );
  });

  // 14. aggregateStudentKnowledge: default sources + partial failures via Promise.allSettled
  await test('aggregateStudentKnowledge aggregates default sources and handles partial failures via Promise.allSettled', async () => {
    const query = 'neuroplasticity unique agg';
    await withMockFetch(
      async (url) => {
        if (url.includes('images-api.nasa.gov')) {
          return createMockResponse({
            jsonData: {
              collection: {
                items: [{
                  data: [{ nasa_id: 'NP1', title: 'Brain Imaging' }],
                  links: [{ href: 'https://images.nasa.gov/np1.jpg' }],
                }],
              },
            },
          });
        }
        if (url.includes('api.openalex.org')) {
          return createMockResponse({ ok: false, status: 503 });
        }
        if (url.includes('export.arxiv.org')) {
          return createMockResponse({
            textData: '<feed><entry><id>http://arxiv.org/abs/1</id><title>Plasticity Paper</title><published>2026-02-01</published><summary>Study</summary></entry></feed>',
          });
        }
        if (url.includes('europepmc')) {
          throw new Error('ECONNRESET');
        }
        if (url.includes('en.wikipedia.org')) {
          return createMockResponse({
            jsonData: { title: 'Neuroplasticity', extract: 'Brain reorganization.' },
          });
        }
        if (url.includes('openlibrary.org')) {
          return createMockResponse({
            jsonData: { docs: [{ key: '/works/OL9W', title: 'The Brain That Changes Itself' }] },
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
      async () => {
        const agg = await aggregateStudentKnowledge(query);
        assert.strictEqual(agg.query, query);
        assert.strictEqual(agg.totalResults, 4);
        assert.deepStrictEqual(agg.sourceBreakdown, {
          nasa: 1,
          arxiv: 1,
          wikipedia: 1,
          openlibrary: 1,
        });
        assert.strictEqual(agg.results.length, 4);
        assert.ok(!Number.isNaN(Date.parse(agg.fetchedAt)), 'fetchedAt must be a valid ISO date');
        const resultSources = new Set(agg.results.map((r) => r.source));
        assert.deepStrictEqual(
          resultSources,
          new Set(['NASA Image Library', 'arXiv', 'Wikipedia', 'Open Library']),
        );
      },
    );
  });

  // 15. aggregateStudentKnowledge: optional sources, normalization, unknown & all-failing
  await test('aggregateStudentKnowledge supports pubmed/spaceflight/wikidata and tolerates all failures', async () => {
    const query = 'stoic brain agg';
    await withMockFetch(
      async (url) => {
        if (url.includes('esearch.fcgi')) {
          return createMockResponse({ jsonData: { esearchresult: { idlist: ['77'] } } });
        }
        if (url.includes('esummary.fcgi')) {
          return createMockResponse({
            jsonData: { result: { '77': { uid: '77', title: 'Cortical Study', pubdate: '2025' } } },
          });
        }
        if (url.includes('spaceflightnewsapi.net')) {
          return createMockResponse({
            jsonData: { results: [{ title: 'Orbital Lab', published_at: '2026-03-01', url: 'https://sfn.example/1' }] },
          });
        }
        if (url.includes('wikidata.org')) {
          return createMockResponse({ ok: false, status: 500 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
      async () => {
        const agg = await aggregateStudentKnowledge(query, [
          ' PubMed ',
          'SPACEFLIGHT',
          'wikidata',
          'nonexistent-source',
        ]);
        assert.strictEqual(agg.totalResults, 2);
        assert.deepStrictEqual(agg.sourceBreakdown, {
          pubmed: 1,
          spaceflight: 1,
        });
      },
    );

    await withMockFetch(
      async () => {
        throw new Error('Network offline');
      },
      async () => {
        const agg = await aggregateStudentKnowledge('all fail query', ['openalex', 'arxiv', 'wikipedia']);
        assert.strictEqual(agg.totalResults, 0);
        assert.deepStrictEqual(agg.sourceBreakdown, { wikipedia: 0 });
        assert.deepStrictEqual(agg.results, []);
      },
    );
  });

  console.log('\n======================================================');
  console.log(`ALL ${passed} OPEN KNOWLEDGE SERVICE TESTS PASSED`);
  console.log('======================================================');
}

runTests().catch((error) => {
  console.error('\n❌ Open Knowledge Service Test Failed:', error.stack || error.message);
  process.exit(1);
});
