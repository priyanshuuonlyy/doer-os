import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';

import { authSession } from './middleware/authSession.js';
import assistantController from './modules/ai/assistant.controller.js';
import dashboardController from './modules/dashboard/dashboard.controller.js';
import newsController from './modules/news/news.controller.js';
import sessionController from './modules/session/session.controller.js';
import widgetController from './modules/widgets/widget.controller.js';
import { env } from './config/env.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import mediaRoutes from './routes/mediaRoutes.js';
import newsRoutes from './routes/newsRoutes.js';
import authRoutes from './routes/authRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import sessionRoutes from './routes/sessionRoutes.js';
import sourceRoutes from './routes/sourceRoutes.js';
import ttsRoutes from './routes/ttsRoutes.js';
import webWidgetRoutes from './routes/webWidgetRoutes.js';
import youtubeRoutes from './routes/youtubeRoutes.js';
import knowledgeRoutes from './routes/knowledgeRoutes.js';
import connectorRoutes from './routes/connectorRoutes.js';
import { startConnectorAutoSync } from './services/sourceConnectorService.js';
import { rateLimiter } from './middleware/rateLimiter.js';
import { requireAuth } from './middleware/authGuard.js';
import { getDefaultMultiAgentSystem } from './agents/multiAgentOrchestrator.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=()');
    next();
  });

  startConnectorAutoSync();

  app.use(
    cors({
      credentials: true,
      origin(origin, callback) {
        const isLocalDevOrigin =
          env.nodeEnv !== 'production' &&
          typeof origin === 'string' &&
          /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);

        if (!origin || isLocalDevOrigin || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }

        callback(new Error(`Origin ${origin} is not allowed by CORS`));
      },
    }),
  );
  app.use(cookieParser());
  const defaultJsonParser = express.json();
  app.use((req, res, next) => {
    if (req.path === '/api/media/identify') return next();
    return defaultJsonParser(req, res, next);
  });
  app.use(authSession);
  app.use(rateLimiter(150)); // Global API Rate Limiter (150 req/min)

  const chatLimiter = rateLimiter(20); // AI chat rate limiter (20 req/min)
  const mediaLimiter = rateLimiter(30); // Media search rate limiter (30 req/min)

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/admin-health', async (_req, res, next) => {
    try {
      const snapshot = await getDefaultMultiAgentSystem().getHealthSnapshot();
      res.json(snapshot);
    } catch (error) {
      next(error);
    }
  });

  app.use('/api/v2/dashboard', dashboardController);
  app.use('/api/v2/widgets', widgetController);
  app.use('/api/v2/news', newsController);
  app.use('/api/v2/assistant/chat', chatLimiter);
  app.use('/api/v2/assistant', requireAuth, assistantController);
  app.use('/api/v2/sessions', requireAuth, sessionController);

  app.use('/api/assistant/chat', chatLimiter);
  app.use('/api/assistant', requireAuth, assistantController);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/connectors', requireAuth, sourceRoutes);
  app.use('/api/connectors-v2', mediaLimiter, connectorRoutes);
  app.use('/api/media', mediaLimiter, requireAuth, mediaRoutes);
  app.use('/api/news', newsRoutes);
  app.use('/api/voice', mediaLimiter, ttsRoutes);
  app.use('/api/knowledge', knowledgeRoutes);
  app.use('/api/search', requireAuth, searchRoutes);
  app.use('/api/session', requireAuth, sessionRoutes);
  app.use('/api/web-widgets', requireAuth, webWidgetRoutes);
  app.use('/api/youtube', mediaLimiter, requireAuth, youtubeRoutes);

  // Always return structured JSON errors without leaking stack traces in production
  app.use((err, _req, res, _next) => {
    const status = err.status || (String(err.message || '').includes('CORS') ? 403 : 500);
    const safeMessage =
      env.nodeEnv === 'production' && status >= 500
        ? 'Internal server error'
        : err.message || 'Internal server error';
    res.status(status).json({
      error: safeMessage,
    });
  });

  return app;
}
