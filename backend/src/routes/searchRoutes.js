import { Router } from 'express';

import { searchFederatedResults } from '../services/federatedSearchService.js';

const router = Router();

router.post('/federated', async (req, res) => {
  try {
    const query = req.body?.query ?? '';
    const payload = await searchFederatedResults(query);

    res.json(payload);
  } catch (error) {
    res.status(500).json({
      error: error.message,
    });
  }
});

export default router;
