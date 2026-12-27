import { Router } from 'express';
import {
  FREE_STUDENT_API_CATALOG,
  aggregateStudentKnowledge,
  fetchNasaApod,
  lookupDefinition,
  searchNasaImages,
} from '../services/openKnowledgeService.js';

const router = Router();

router.get('/catalog', (_req, res) => {
  res.json({
    ok: true,
    count: FREE_STUDENT_API_CATALOG.length,
    apis: FREE_STUDENT_API_CATALOG,
  });
});

router.get('/status', (_req, res) => {
  const customNasaKey = Boolean(process.env.NASA_API_KEY && process.env.NASA_API_KEY !== 'DEMO_KEY');
  res.json({
    ok: true,
    liveKnowledgeEnabled: (process.env.LIVE_KNOWLEDGE_ENABLED ?? 'true').toLowerCase() !== 'false',
    connectedCount: FREE_STUDENT_API_CATALOG.length,
    nasaKeyMode: customNasaKey ? 'custom-key' : 'DEMO_KEY',
    apis: FREE_STUDENT_API_CATALOG.map((api) => ({
      id: api.id,
      name: api.name,
      domain: api.domain,
      status: 'connected',
      authMode: api.id === 'nasa-apod' ? (customNasaKey ? 'NASA_API_KEY' : 'DEMO_KEY') : 'zero-key',
    })),
  });
});

router.get('/nasa-apod', async (_req, res) => {
  try {
    const apod = await fetchNasaApod();
    res.json({ ok: true, apod });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

router.get('/nasa-images', async (req, res) => {
  try {
    const q = `${req.query.q || 'deep space nebula'}`.trim();
    const limit = Math.min(12, Math.max(1, Number(req.query.limit || 6)));
    const items = await searchNasaImages(q, limit);
    res.json({ ok: true, query: q, count: items.length, items });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

router.get('/define', async (req, res) => {
  try {
    const word = `${req.query.word || ''}`.trim();
    if (!word) {
      res.status(400).json({ ok: false, error: 'word query param is required' });
      return;
    }
    const definition = await lookupDefinition(word);
    if (!definition) {
      res.status(404).json({ ok: false, error: 'Definition not found' });
      return;
    }
    res.json({ ok: true, definition });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

router.get('/search', async (req, res) => {
  try {
    const q = `${req.query.q || ''}`.trim();
    if (!q) {
      res.status(400).json({ ok: false, error: 'q query param is required' });
      return;
    }
    const sourcesParam = `${req.query.sources || 'nasa,openalex,arxiv,europepmc,pubmed,wikipedia,openlibrary,spaceflight'}`;
    const sources = sourcesParam.split(',').map((s) => s.trim()).filter(Boolean);
    const data = await aggregateStudentKnowledge(q, sources);
    res.json({ ok: true, ...data });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

export default router;
