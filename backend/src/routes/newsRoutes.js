import { Router } from 'express';

import { getDashboardSeed } from '../data/mockDashboardData.js';
import { buildNewsModule } from '../services/newsSignalService.js';

const router = Router();

router.get('/signals', (_req, res) => {
  const seed = getDashboardSeed();
  const module = buildNewsModule(seed);

  res.json({
    signals: module.signals,
    widgets: module.temporaryWidgets,
  });
});

export default router;
