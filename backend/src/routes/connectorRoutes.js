/**
 * Doer OS - Free Connectors REST API (/api/connectors-v2)
 * Serves Ollama tool definitions, execution dispatcher, live research, NASA/Wikimedia images,
 * local visual memory cards, and embeddable YouTube search.
 */

import { Router } from 'express';
import { env } from '../config/env.js';
import { OLLAMA_TOOLS, executeToolCall } from '../connectors/toolRegistry.js';
import { searchWeb } from '../connectors/researchConnector.js';
import {
  fetchNasaImage,
  fetchReferenceImage,
  recallMemoryCards,
  saveMemoryCard,
} from '../connectors/visualMemoryConnector.js';
import { searchEmbeddableYouTube } from '../connectors/youtubeConnector.js';

const router = Router();

router.get('/tools', (_req, res) => {
  res.json({
    ok: true,
    tools: OLLAMA_TOOLS,
    status: {
      tavilyConfigured: Boolean(env.tavilyApiKey),
      duckDuckGoFallback: true,
      wikipediaRest: true,
      nasaConfigured: env.nasaApiKey && env.nasaApiKey !== 'DEMO_KEY' ? 'custom-key' : 'demo-key',
      wikimediaCommons: true,
      youtubeApiConfigured: Boolean(env.youtubeApiKey),
      chromaConfigured: Boolean(env.chromaUrl),
      qdrantConfigured: Boolean(env.qdrantUrl),
      localMemoryJsonl: true,
    },
  });
});

router.post('/execute', async (req, res) => {
  const name = `${req.body?.name || ''}`.trim();
  if (!name) {
    return res.status(400).json({ error: 'Tool "name" is required.' });
  }
  try {
    const result = await executeToolCall(name, req.body?.arguments || req.body?.args || {});
    return res.json({ ok: true, name, result });
  } catch (error) {
    const status = `${error.message || ''}`.includes('Unknown connector tool') ? 404 : 500;
    return res.status(status).json({ error: error.message || 'Tool execution failed.' });
  }
});

router.post('/search-web', async (req, res) => {
  try {
    const payload = await searchWeb({
      query: req.body?.query,
      maxResults: req.body?.maxResults,
      includeWikipedia: req.body?.includeWikipedia !== false,
    });
    res.json(payload);
  } catch (error) {
    res.status(502).json({ error: error.message || 'Web search failed.' });
  }
});

router.get('/nasa-image', async (req, res) => {
  try {
    const payload = await fetchNasaImage({
      query: `${req.query.q || 'hubble nebula'}`,
      includeApod: `${req.query.apod || ''}` === 'true',
      limit: Number(req.query.limit || 4),
    });
    res.json(payload);
  } catch (error) {
    res.status(502).json({ error: error.message || 'NASA image lookup failed.' });
  }
});

router.get('/commons-image', async (req, res) => {
  try {
    const payload = await fetchReferenceImage({
      query: `${req.query.q || ''}`,
      limit: Number(req.query.limit || 4),
      preferNasa: false,
    });
    res.json(payload);
  } catch (error) {
    res.status(502).json({ error: error.message || 'Reference image lookup failed.' });
  }
});

router.get('/memory-cards', async (req, res) => {
  try {
    const payload = await recallMemoryCards({
      query: `${req.query.q || ''}`,
      limit: Number(req.query.limit || 10),
    });
    res.json(payload);
  } catch (error) {
    res.status(500).json({ error: error.message || 'Memory card recall failed.' });
  }
});

router.post('/memory-cards', async (req, res) => {
  try {
    const payload = await saveMemoryCard(req.body || {});
    res.status(201).json(payload);
  } catch (error) {
    res.status(400).json({ error: error.message || 'Memory card save failed.' });
  }
});

router.get('/youtube-search', async (req, res) => {
  try {
    const payload = await searchEmbeddableYouTube(`${req.query.q || 'lofi focus beats'}`, {
      mode: `${req.query.mode || 'music'}`,
      limit: Number(req.query.limit || 6),
    });
    res.json(payload);
  } catch (error) {
    res.status(502).json({ error: error.message || 'YouTube search failed.' });
  }
});

export default router;
