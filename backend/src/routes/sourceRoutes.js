import { Router } from 'express';

import {
  addConnector,
  listConnectors,
  searchConnectors,
  syncAllConnectors,
  syncConnector,
} from '../services/sourceConnectorService.js';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    connectors: listConnectors(),
  });
});

router.post('/', async (req, res) => {
  try {
    const connector = await addConnector(req.body ?? {});

    res.status(201).json({
      connector,
      connectors: listConnectors(),
    });
  } catch (error) {
    res.status(400).json({
      error: error.message,
    });
  }
});

router.post('/sync', async (_req, res) => {
  try {
    const connectors = await syncAllConnectors();

    res.json({ connectors });
  } catch (error) {
    res.status(500).json({
      error: error.message,
    });
  }
});

router.post('/:connectorId/sync', async (req, res) => {
  try {
    const connector = await syncConnector(req.params.connectorId);

    res.json({
      connector,
    });
  } catch (error) {
    res.status(404).json({
      error: error.message,
    });
  }
});

router.post('/search', (req, res) => {
  const query = req.body?.query ?? '';

  res.json(searchConnectors(query));
});

export default router;
