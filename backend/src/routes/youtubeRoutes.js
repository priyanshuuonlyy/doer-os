import { Router } from 'express';
import { searchEmbeddableYouTube } from '../connectors/youtubeConnector.js';

const router = Router();

/**
 * Legacy-compatible /api/youtube/search route upgraded to guarantee
 * type=video & videoEmbeddable=true on YouTube Data API v3 queries
 * with graceful public search fallbacks when YOUTUBE_API_KEY is unset.
 */
router.get('/search', async (req, res) => {
  try {
    const q = `${req.query.q || ''}`.trim() || 'lofi';
    const mode = `${req.query.mode || 'music'}`.trim();
    const limit = Number(req.query.limit || 8);

    const payload = await searchEmbeddableYouTube(q, { mode, limit });
    const items = (payload.items || []).map((it) => ({
      videoId: it.videoId,
      title: it.title,
      channel: it.channel,
      thumb: it.thumb,
      embedUrl: it.embedUrl,
      watchUrl: it.watchUrl,
    }));

    res.json({
      items,
      provider: payload.provider,
      embeddableOnly: true,
    });
  } catch (error) {
    res.status(500).json({ error: error.message || 'YouTube search error' });
  }
});

export default router;
