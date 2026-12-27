import { Router } from 'express';

import {
  buildAssistantTrainingBundle,
  getAssistantLearningProfile,
  recordAssistantInteraction,
  updateAssistantLearningProfile,
} from '../../services/assistantLearningService.js';
import {
  handleAIOrchestrator,
} from '../../services/aiEngineService.js';
import { getProviderHealthStatus } from '../../services/ai/providerAdapter.js';
import { ensureDashboardSession } from '../../services/sessionVault.js';
import { getGlobalDatasetPath } from '../../services/globalDatasetService.js';
import { getDefaultMultiAgentSystem } from '../../agents/multiAgentOrchestrator.js';

const router = Router();

function handleControllerError(error, res) {
  res.status(500).json({
    error: error.message || 'Assistant learning service failed.',
  });
}

router.get('/providers/health', (_req, res) => {
  res.json({ providers: getProviderHealthStatus() });
});

router.get('/profile', async (req, res) => {
  try {
    const profile = await getAssistantLearningProfile(req.sessionContext);
    res.json({ profile });
  } catch (error) {
    handleControllerError(error, res);
  }
});

router.post('/profile', async (req, res) => {
  try {
    const profile = await updateAssistantLearningProfile(
      req.sessionContext,
      req.body ?? {},
    );
    res.json({ profile });
  } catch (error) {
    handleControllerError(error, res);
  }
});

router.post('/interactions', async (req, res) => {
  try {
    const profile = await recordAssistantInteraction(
      req.sessionContext,
      req.body ?? {},
    );
    res.status(202).json({
      accepted: true,
      profile,
    });
  } catch (error) {
    handleControllerError(error, res);
  }
});

router.get('/training-bundle', async (req, res) => {
  try {
    const bundle = await buildAssistantTrainingBundle(req.sessionContext);
    res.json(bundle);
  } catch (error) {
    handleControllerError(error, res);
  }
});

router.get('/global-dataset', (req, res) => {
  try {
    const filePath = getGlobalDatasetPath();
    res.download(filePath, 'doer_global_dataset.jsonl', (err) => {
      if (err) {
        if (err.code === 'ENOENT') {
          res.status(404).json({ error: 'No global dataset has been generated yet. Have some conversations first!' });
        } else {
          handleControllerError(err, res);
        }
      }
    });
  } catch (error) {
    handleControllerError(error, res);
  }
});

router.post('/chat', async (req, res) => {
  try {
    const sessionId = ensureDashboardSession(req, res);
    const { input = '', language, model, history } = req.body ?? {};
    const result = await handleAIOrchestrator({
      input,
      language,
      sessionId,
      model,
      history,
    });

    if (result?.success === false) {
      res.status(503).json(result);
      return;
    }

    res.json({
      ...result,
      sessionId,
    });
  } catch (error) {
    handleControllerError(error, res);
  }
});

router.post('/execute', async (req, res) => {
  res.json({
    accepted: true,
  });
});

router.post('/feedback', async (req, res) => {
  try {
    const body = req.body ?? {};
    const result = await getDefaultMultiAgentSystem().submitFeedback({
      query: body.query ?? '',
      contextUsed: body.context_used ?? body.contextUsed ?? [],
      response: body.response ?? '',
      rating: body.rating ?? null,
      correction: body.correction ?? null,
      routeTier: body.routeTier ?? 'chat',
      cacheHit: Boolean(body.cacheHit),
      tokensSaved: body.tokensSaved ?? 0,
      timestamp: body.timestamp ?? new Date().toISOString(),
    });

    if (!result.accepted) {
      res.status(400).json(result);
      return;
    }

    res.status(202).json(result);
  } catch (error) {
    handleControllerError(error, res);
  }
});

router.get('/health-metrics', async (_req, res) => {
  try {
    const snapshot = await getDefaultMultiAgentSystem().getHealthSnapshot();
    res.json(snapshot);
  } catch (error) {
    handleControllerError(error, res);
  }
});

router.post('/notebook-sync', async (req, res) => {
  try {
    const result = await getDefaultMultiAgentSystem().importNotebookModelConfig(req.body ?? {});
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (error) {
    handleControllerError(error, res);
  }
});

router.get('/export-chatml', async (_req, res) => {
  try {
    const exported = await getDefaultMultiAgentSystem().exportChatMlJsonl();
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="doer_lora_chatml.jsonl"');
    res.send(exported.jsonl);
  } catch (error) {
    handleControllerError(error, res);
  }
});

export default router;
