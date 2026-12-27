/**
 * Doer OS - Free Connectors Unit Test Suite (Hermetic / Mocked Network)
 * Executable via: node backend/src/connectors/connectors.test.js
 */

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { searchWeb } from './researchConnector.js';
import {
  fetchNasaImage,
  fetchReferenceImage,
  recallMemoryCards,
  saveMemoryCard,
} from './visualMemoryConnector.js';
import {
  controlYouTubePlayer,
  playYouTubeTrack,
  searchYouTubeApiDirect,
} from './youtubeConnector.js';
import {
  OLLAMA_TOOLS,
  executeToolCall,
  runOllamaToolLoop,
} from './toolRegistry.js';
import { localCache } from '../../../src/services/localCache.js';
import {
  dispatchPlayerCommand,
  subscribePlayerCommands,
} from '../../../src/services/youtubePlayerBus.js';

async function runTests() {
  console.log('--- Starting Free Connectors Test Suite ---');

  // 1. Ollama tool schemas validation
  console.log('Running: OLLAMA_TOOLS schemas...');
  const expectedNames = [
    'search_web',
    'fetch_nasa_image',
    'fetch_reference_image',
    'save_memory_card',
    'recall_memory_cards',
    'play_youtube_track',
    'control_youtube_player',
  ];
  assert.equal(OLLAMA_TOOLS.length, expectedNames.length);
  for (const name of expectedNames) {
    const def = OLLAMA_TOOLS.find((t) => t.type === 'function' && t.function?.name === name);
    assert.ok(def, `Missing tool schema: ${name}`);
    assert.equal(def.function.parameters.type, 'object');
  }
  console.log('✓ OLLAMA_TOOLS schemas Passed');

  // 2. Research connector: Tavily primary + Wiki enrichment
  console.log('Running: searchWeb (Tavily primary)...');
  const tavilyRes = await searchWeb({
    query: 'neuroplasticity',
    tavilyApiKey: 'test-key-only',
    fetchFn: async (url, opts) => {
      assert.equal(url, 'https://api.tavily.com/search');
      const body = JSON.parse(opts.body);
      assert.equal(body.query, 'neuroplasticity');
      return {
        ok: true,
        json: async () => ({
          answer: 'The brain reorganizes neural pathways.',
          results: [{ title: 'Neuroplasticity Overview', url: 'https://example.org/np', content: 'Synaptic remodeling.', score: 0.92 }],
        }),
      };
    },
    wikiLookupFn: async () => [{ source: 'Wikipedia', title: 'Neuroplasticity', url: 'https://en.wikipedia.org/wiki/Neuroplasticity', snippet: 'Wikipedia summary' }],
  });
  assert.equal(tavilyRes.provider, 'tavily');
  assert.equal(tavilyRes.results.length, 2);
  assert.equal(tavilyRes.offlineFallback, false);
  console.log('✓ searchWeb (Tavily primary) Passed');

  // 3. Research connector: DuckDuckGo zero-key fallback + Wiki + offline degradation
  console.log('Running: searchWeb (DuckDuckGo fallback & offline)...');
  const ddgRes = await searchWeb({
    query: 'vagus nerve',
    tavilyApiKey: '',
    fetchFn: async (url) => {
      assert.ok(url.startsWith('https://api.duckduckgo.com/'));
      return {
        ok: true,
        json: async () => ({
          Heading: 'Vagus nerve',
          AbstractText: 'Cranial nerve X regulating parasympathetic tone.',
          AbstractURL: 'https://en.wikipedia.org/wiki/Vagus_nerve',
          AbstractSource: 'Wikipedia',
          RelatedTopics: [{ Text: 'Autonomic nervous system - bodily regulation', FirstURL: 'https://example.org/ans' }],
        }),
      };
    },
    wikiLookupFn: async () => [],
  });
  assert.equal(ddgRes.provider, 'duckduckgo');
  assert.equal(ddgRes.results.length, 2);

  const offlineRes = await searchWeb({
    query: 'quantum consciousness',
    tavilyApiKey: '',
    fetchFn: async () => { throw new Error('ENETUNREACH'); },
    wikiLookupFn: async () => { throw new Error('ENETUNREACH'); },
  });
  assert.equal(offlineRes.provider, 'offline');
  assert.equal(offlineRes.offlineFallback, true);
  assert.ok(offlineRes.warnings.length >= 2);
  console.log('✓ searchWeb (DuckDuckGo fallback & offline) Passed');

  // 4. Visual connector: NASA APOD + Image Library + Wikimedia fallback
  console.log('Running: fetchNasaImage & fetchReferenceImage...');
  const nasaRes = await fetchNasaImage({
    query: 'pillars of creation',
    includeApod: true,
    limit: 3,
    nasaApodFn: async () => ({
      source: 'NASA APOD',
      title: 'Pillars APOD',
      imageUrl: 'https://apod.nasa.gov/pillars.jpg',
      hdUrl: 'https://apod.nasa.gov/pillars_hd.jpg',
      mediaType: 'image',
      description: 'Hubble iconic view',
      date: '2026-12-27',
      credit: 'NASA/ESA',
      url: 'https://apod.nasa.gov/',
    }),
    nasaSearchFn: async () => [{
      id: 'nasa-1',
      source: 'NASA Image Library',
      title: 'JWST Pillars',
      imageUrl: 'https://images-assets.nasa.gov/pillars.jpg',
      description: 'Infrared view',
      date: '2022-10-19',
      credit: 'NASA STScI',
      url: 'https://images.nasa.gov/details/nasa-1',
    }],
  });
  assert.equal(nasaRes.provider, 'nasa');
  assert.equal(nasaRes.images.length, 2);

  const commonsRes = await fetchReferenceImage({
    query: 'human neuron diagram',
    limit: 2,
    commonsFn: async (_q, opts) => {
      assert.equal(opts.limit, 2);
      return [{
        id: 'commons:42',
        source: 'Wikimedia Commons',
        title: 'Neuron diagram',
        imageUrl: 'https://upload.wikimedia.org/neuron.png',
        description: 'Schematic of a multipolar neuron',
        credit: 'Public domain',
        url: 'https://commons.wikimedia.org/wiki/File:Neuron.png',
      }];
    },
    nasaSearchFn: async () => [],
  });
  assert.equal(commonsRes.provider, 'wikimedia-commons');
  assert.equal(commonsRes.images[0].source, 'Wikimedia Commons');
  console.log('✓ fetchNasaImage & fetchReferenceImage Passed');

  // 5. Visual Memory Layer: PII-masked JSONL + optional Qdrant sync + recall + frontend IndexedDB fallback
  console.log('Running: Visual memory save/recall (backend JSONL + frontend localCache)...');
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'doer-mem-test-'));
  try {
    let qdrantUpserted = false;
    const saved = await saveMemoryCard({
      topic: 'JWST Deep Field',
      fact: 'Contact test@example.com for raw FITS files of SMACS 0723.',
      imageUrl: 'https://images-assets.nasa.gov/smacs.jpg',
      sourceUrl: 'https://images.nasa.gov/details/smacs',
      tags: ['jwst', 'space'],
      dataDir: tmpDir,
      qdrantUrl: 'http://127.0.0.1:6333',
      fetchFn: async (url) => {
        if (url.includes('/points')) qdrantUpserted = true;
        return { ok: true, json: async () => ({ status: 'ok' }) };
      },
    });
    assert.equal(saved.saved, true);
    assert.ok(!saved.card.fact.includes('test@example.com'), 'PII must be masked');
    assert.ok(saved.card.fact.includes('[REDACTED_EMAIL]'));
    assert.ok(qdrantUpserted);
    assert.ok(saved.backends.includes('qdrant'));

    const recalled = await recallMemoryCards({ query: 'SMACS deep field', dataDir: tmpDir });
    assert.equal(recalled.cards.length, 1);
    assert.equal(recalled.cards[0].imageUrl, 'https://images-assets.nasa.gov/smacs.jpg');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }

  // Frontend localCache v2 memory cards (Node fallback)
  const clientCard = await localCache.saveMemoryCard({
    topic: 'Vagus Nerve',
    fact: 'Slow exhales stimulate parasympathetic recovery.',
    imageUrl: 'https://upload.wikimedia.org/vagus.png',
    tags: ['neuroscience'],
  });
  const clientRecall = await localCache.recallMemoryCards('parasympathetic', 3);
  assert.ok(clientRecall.some((c) => c.id === clientCard.id));
  await localCache.deleteMemoryCard(clientCard.id);
  console.log('✓ Visual memory save/recall Passed');

  // 6. YouTube Data API v3 enforces type=video & videoEmbeddable=true + player bus
  console.log('Running: YouTube connector & player bus...');
  let capturedUrl = null;
  const ytItems = await searchYouTubeApiDirect('interstellar ambient', {
    apiKey: 'fake-yt-key',
    mode: 'music',
    limit: 3,
    fetchFn: async (url) => {
      capturedUrl = new URL(url);
      return {
        ok: true,
        json: async () => ({
          items: [{
            id: { videoId: 'abc123XYZ' },
            snippet: { title: 'Interstellar Piano', channelTitle: 'Ambient Lab', thumbnails: { medium: { url: 'https://i.ytimg.com/vi/abc123XYZ/mqdefault.jpg' } } },
          }],
        }),
      };
    },
  });
  assert.equal(capturedUrl.searchParams.get('type'), 'video');
  assert.equal(capturedUrl.searchParams.get('videoEmbeddable'), 'true');
  assert.equal(capturedUrl.searchParams.get('videoCategoryId'), '10');
  assert.equal(ytItems[0].videoId, 'abc123XYZ');

  const playRes = await playYouTubeTrack({
    query: 'interstellar',
    mode: 'audio',
    searchFn: async () => ({ provider: 'youtube-data-api-v3', items: ytItems }),
  });
  assert.equal(playRes.playerCommand.type, 'load');
  assert.equal(playRes.playerCommand.videoId, 'abc123XYZ');

  const volRes = controlYouTubePlayer({ command: 'set_volume', volume: 140 });
  assert.equal(volRes.playerCommand.volume, 100);

  let receivedCmd = null;
  const unsub = subscribePlayerCommands((cmd) => { receivedCmd = cmd; });
  dispatchPlayerCommand(volRes.playerCommand);
  unsub();
  assert.equal(receivedCmd?.type, 'set_volume');
  assert.equal(receivedCmd?.volume, 100);
  console.log('✓ YouTube connector & player bus Passed');

  // 7. Ollama tool dispatcher + multi-round loop
  console.log('Running: executeToolCall & runOllamaToolLoop...');
  const directCtrl = await executeToolCall('control_youtube_player', JSON.stringify({ command: 'pause' }));
  assert.equal(directCtrl.playerCommand.type, 'pause');

  let callCount = 0;
  const loopRes = await runOllamaToolLoop({
    baseUrl: 'http://127.0.0.1:11434/api',
    model: 'doer-philosopher',
    messages: [{ role: 'user', content: 'Show me Hubble nebula and play lofi' }],
    fetchFn: async (_url, opts) => {
      callCount += 1;
      const body = JSON.parse(opts.body);
      assert.ok(Array.isArray(body.tools) && body.tools.length === OLLAMA_TOOLS.length);
      if (callCount === 1) {
        return {
          ok: true,
          json: async () => ({
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{ function: { name: 'fetch_nasa_image', arguments: { query: 'hubble nebula' } } }],
            },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          message: { role: 'assistant', content: 'Here is the Hubble nebula image card.' },
        }),
      };
    },
    handlers: {
      fetch_nasa_image: async () => ({
        provider: 'nasa',
        images: [{ id: 'h1', source: 'NASA Image Library', title: 'Carina Nebula', imageUrl: 'https://images-assets.nasa.gov/carina.jpg' }],
      }),
    },
  });
  assert.equal(loopRes.toolResults.length, 1);
  assert.equal(loopRes.visualCards.length, 1);
  assert.equal(loopRes.message.content, 'Here is the Hubble nebula image card.');
  console.log('✓ executeToolCall & runOllamaToolLoop Passed');

  console.log('\n================================================');
  console.log('ALL FREE CONNECTOR TESTS PASSED');
  console.log('================================================');
}

runTests().catch((error) => {
  console.error('CONNECTORS TEST FAILED:', error);
  process.exit(1);
});
