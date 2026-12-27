import { Router } from 'express';

import {
  connectServiceSession,
  disconnectServiceSession,
  ensureDashboardSession,
} from '../services/sessionVault.js';

const router = Router();

router.post('/service/:serviceId/connect', (req, res) => {
  ensureDashboardSession(req, res);

  res.json({
    session: connectServiceSession(
      req.params.serviceId,
      req.sessionContext?.userId,
    ),
  });
});

router.post('/service/:serviceId/disconnect', (req, res) => {
  ensureDashboardSession(req, res);

  res.json({
    session: disconnectServiceSession(
      req.params.serviceId,
      req.sessionContext?.userId,
    ),
  });
});

export default router;
