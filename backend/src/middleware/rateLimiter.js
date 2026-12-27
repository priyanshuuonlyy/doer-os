import { env } from '../config/env.js';

// Route-isolated Rate Limiting Middleware
export function rateLimiter(limit = 100, windowMs = 60000) {
  const ipRequestCounts = new Map();

  // Clear counts periodically
  const interval = setInterval(() => {
    ipRequestCounts.clear();
  }, windowMs);

  // Prevent blocking Node process exit in tests
  if (interval.unref) {
    interval.unref();
  }

  return (req, res, next) => {
    const isDev = env.nodeEnv === 'development' || env.nodeEnv === 'test';
    const isLocal = ['localhost', '127.0.0.1', '::1'].includes(req.hostname) || 
                    req.ip === '127.0.0.1' || 
                    req.ip === '::1';

    if (isDev && isLocal) {
      return next();
    }

    const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    const currentCount = ipRequestCounts.get(ip) ?? 0;

    if (currentCount >= limit) {
      return res.status(429).json({
        error: `Too many requests. Limit is ${limit} per minute. Please try again later.`,
      });
    }

    ipRequestCounts.set(ip, currentCount + 1);
    next();
  };
}
