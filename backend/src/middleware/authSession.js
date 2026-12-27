import { env } from '../config/env.js';
import {
  buildPublicUserFromClaims,
  clearAuthCookie,
  verifySessionToken,
} from '../services/googleAuthService.js';

export function authSession(req, res, next) {
  const rawToken = req.cookies?.[env.authCookieName];
  const authClaims = rawToken ? verifySessionToken(rawToken) : null;

  if (rawToken && !authClaims) {
    clearAuthCookie(res);
  }

  const authUser = authClaims ? buildPublicUserFromClaims(authClaims) : null;
  const sessionId = req.cookies?.['doer.sid'] ?? 'anonymous-session';
  const fallbackUserId = req.headers['x-demo-user-id'] ?? sessionId;

  req.authUser = authUser;
  req.sessionContext = {
    authProvider: authUser?.authProvider ?? null,
    email: authUser?.email ?? null,
    isAuthenticated: Boolean(authUser),
    name: authUser?.name ?? null,
    sessionId,
    userId: authUser?.id ?? fallbackUserId,
  };

  next();
}
