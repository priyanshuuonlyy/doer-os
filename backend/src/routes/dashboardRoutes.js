import { Router } from 'express';

import { getDashboardSeed } from '../data/mockDashboardData.js';
import { composeOptimizedDashboard } from '../services/componentOptimizer.js';
import { buildNewsModule } from '../services/newsSignalService.js';
import { createPersonalizationProfile } from '../services/personalizationEngine.js';
import {
  ensureDashboardSession,
  getServiceSessions,
} from '../services/sessionVault.js';

const router = Router();

router.get('/bootstrap', (req, res) => {
  ensureDashboardSession(req, res);

  const seed = getDashboardSeed();
  const personalization = createPersonalizationProfile(seed);
  const newsModule = buildNewsModule(seed);

  const dashboard = composeOptimizedDashboard({
    ...seed,
    newsSignals: newsModule.signals,
    widgets: [...seed.widgets, ...newsModule.temporaryWidgets],
    services: getServiceSessions(
      seed.services,
      req.sessionContext?.userId,
    ).map((service) => ({
      ...service,
      sessionMode: service.session.secureVault,
      connected: service.session.connected,
    })),
    personalization,
  });

  res.json({
    dashboard,
    meta: {
      generatedAt: new Date().toISOString(),
      isAuthenticated: req.sessionContext?.isAuthenticated ?? false,
      sessionMode: 'Secure cookie-backed session persistence',
      user: req.authUser ?? null,
    },
  });
});

export default router;
