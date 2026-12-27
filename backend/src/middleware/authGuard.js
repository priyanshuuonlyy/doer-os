import { env } from '../config/env.js';

// Authentication Guard Middleware
export function requireAuth(req, res, next) {
  if (req.sessionContext?.isAuthenticated) {
    return next();
  }

  const isDev = env.nodeEnv === 'development' || env.nodeEnv === 'test';
  const isLocal = ['localhost', '127.0.0.1', '::1'].includes(req.hostname) || 
                  req.ip === '127.0.0.1' || 
                  req.ip === '::1';
  
  const hasSession = Boolean(req.headers['x-demo-user-id'] || req.cookies?.['doer.sid'] || req.sessionContext?.sessionId);

  if (isDev && isLocal && hasSession) {
    return next();
  }

  return res.status(401).json({
    error: 'Authentication required. Please sign in to access this resource.',
  });
}
