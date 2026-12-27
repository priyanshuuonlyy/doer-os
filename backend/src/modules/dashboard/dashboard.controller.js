import { Router } from 'express';

import { composeDashboardBootstrap } from './dashboard.service.js';

const router = Router();

router.get('/bootstrap', (_req, res) => {
  res.json(
    composeDashboardBootstrap({
      dockApps: [],
      widgets: [],
      discoveryEvents: [],
      personalization: {
        last7DaysTopics: [],
        last30DaysThemes: [],
        recommendedWidgets: [],
      },
    }),
  );
});

export default router;
