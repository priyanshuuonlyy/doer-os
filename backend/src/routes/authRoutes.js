import { Router } from 'express';

import {
  buildPublicUserFromClaims,
  clearAuthCookie,
  createSessionToken,
  setAuthCookie,
  verifyGoogleCredential,
} from '../services/googleAuthService.js';
import { ensureDashboardSession } from '../services/sessionVault.js';
import { checkHandleAvailable, registerIdentity, getAllIdentities, saveResearch, getResearches } from '../services/identityDatabaseService.js';
import { requireAuth } from '../middleware/authGuard.js';

const router = Router();

router.get('/session', (req, res) => {
  ensureDashboardSession(req, res);

  res.json({
    authenticated: Boolean(req.authUser),
    user: req.authUser,
  });
});

router.get('/google/callback', (_req, res) => {
  res.json({
    message:
      'Doer uses Google Identity Services credential sign-in on the frontend. This callback path is reserved for future server-side auth-code upgrades.',
  });
});

router.post('/google', async (req, res) => {
  ensureDashboardSession(req, res);

  try {
    const user = await verifyGoogleCredential(req.body?.credential);
    const sessionToken = createSessionToken(user);

    setAuthCookie(res, sessionToken);

    res.json({
      authenticated: true,
      user,
    });
  } catch (error) {
    res.status(401).json({
      error: error.message ?? 'Google authentication failed.',
    });
  }
});

router.get('/identity/all', requireAuth, async (req, res) => {
  ensureDashboardSession(req, res);
  try {
    const identities = await getAllIdentities();
    res.json(identities);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load creator directory.' });
  }
});

router.get('/identity/check', requireAuth, async (req, res) => {
  ensureDashboardSession(req, res);
  const handle = (req.query.handle || '').trim();
  const userId = req.sessionContext.userId;

  try {
    const result = await checkHandleAvailable(handle, userId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to execute telemetry check.' });
  }
});

router.post('/identity/register', requireAuth, async (req, res) => {
  ensureDashboardSession(req, res);
  const userId = req.sessionContext.userId;
  const identityData = req.body;

  if (!identityData || !identityData.handle) {
    return res.status(400).json({ error: 'Identity handle is required.' });
  }

  try {
    const identity = await registerIdentity(identityData, userId);
    res.json({ success: true, identity });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Identity registration failed.' });
  }
});

router.get('/identity/researches', requireAuth, async (req, res) => {
  ensureDashboardSession(req, res);
  try {
    const researches = await getResearches();
    res.json(researches);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load shared researches.' });
  }
});

router.post('/identity/researches', requireAuth, async (req, res) => {
  ensureDashboardSession(req, res);
  const { researchData, handle } = req.body;
  
  if (!handle) {
    return res.status(400).json({ error: 'Identity handle is required to share research.' });
  }
  if (!researchData) {
    return res.status(400).json({ error: 'Research data is required.' });
  }

  try {
    const currentUserId = req.sessionContext.userId;
    const identities = await getAllIdentities();
    const userIdentity = identities.find(id => id.userId === currentUserId);

    if (!userIdentity) {
      return res.status(403).json({ error: 'You must establish an identity handle before sharing research.' });
    }

    if (userIdentity.handle.toLowerCase() !== handle.toLowerCase()) {
      return res.status(403).json({ error: 'You are not authorized to share research on behalf of this handle.' });
    }

    const research = await saveResearch(researchData, handle);
    res.json({ success: true, research });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to share research.' });
  }
});

router.post('/logout', (req, res) => {
  clearAuthCookie(res);

  res.json({
    authenticated: false,
    user: null,
  });
});

export default router;
