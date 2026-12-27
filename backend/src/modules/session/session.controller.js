import { Router } from 'express';

import { persistProviderSession } from './session-vault.service.js';

const router = Router();

router.post('/service/:serviceId/connect', (req, res) => {
  res.json(
    persistProviderSession({
      provider: req.params.serviceId,
      userId: req.sessionContext?.userId ?? 'demo-user',
    }),
  );
});

export default router;
