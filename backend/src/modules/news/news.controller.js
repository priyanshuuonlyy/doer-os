import { Router } from 'express';

const router = Router();

router.get('/signals', (_req, res) => {
  res.json({ items: [] });
});

router.get('/highlights', (_req, res) => {
  res.json({ items: [] });
});

export default router;
