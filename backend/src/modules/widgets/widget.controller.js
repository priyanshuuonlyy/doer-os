import { Router } from 'express';

const router = Router();

router.get('/', (_req, res) => {
  res.json({ items: [] });
});

router.post('/temporary', (_req, res) => {
  res.status(202).json({ accepted: true });
});

export default router;
