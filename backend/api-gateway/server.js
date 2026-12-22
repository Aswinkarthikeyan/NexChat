import http from 'http';
import path from 'path';
import express from 'express';
import cookieParser from 'cookie-parser';
import axios from 'axios';
import { env } from '../shared/configuration/env.js';
import { createRedisContext } from '../shared/configuration/redis.js';
import {
  apiRateLimiter,
  createCorsMiddleware,
  createHelmetMiddleware,
} from '../shared/middleware/security.js';
import {
  requireAuth,
  stripUntrustedInternalHeaders,
} from '../shared/middleware/auth.js';
import { createErrorHandler, notFoundHandler } from '../shared/middleware/errorHandler.js';
import { createLogger } from '../shared/utilities/logger.js';
import { ALLOWED_IMAGE_EXTENSIONS } from '../shared/configuration/constants.js';
import { createServiceProxy } from './routes/proxy.js';
import { initializeSocketIO } from './socket/index.js';

const SERVICE_NAME = 'api-gateway';
const log = createLogger(SERVICE_NAME);

const start = async () => {
  const redisContext = await createRedisContext({
    withPubSub: true,
    serviceName: SERVICE_NAME,
  });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(createHelmetMiddleware());
  app.use(createCorsMiddleware());
  app.use(cookieParser());
  app.use(stripUntrustedInternalHeaders);

  // Serve uploaded files safely (never execute uploaded scripts/HTML)
  app.use(
    '/uploads',
    (req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const ext = path.extname(req.path || '').toLowerCase();
      if (!ALLOWED_IMAGE_EXTENSIONS.includes(ext)) {
        res.setHeader('Content-Disposition', 'attachment');
      }
      next();
    },
    express.static(env.uploadDir, {
      dotfiles: 'deny',
      fallthrough: true,
      index: false,
      maxAge: '1d',
    }),
    (_req, res) => res.status(404).json({ success: false, message: 'Requested file not found.' })
  );

  // Gateway & aggregated microservices health endpoint
  app.get('/api/health', async (_req, res) => {
    const targets = {
      authService: `${env.services.auth}/health`,
      userService: `${env.services.user}/health`,
      conversationService: `${env.services.conversation}/health`,
      messageService: `${env.services.message}/health`,
    };

    const services = {};
    await Promise.all(
      Object.entries(targets).map(async ([name, url]) => {
        try {
          const r = await axios.get(url, { timeout: 2500 });
          services[name] = { status: 'ok', ...r.data };
        } catch (err) {
          services[name] = { status: 'unreachable', error: err.message };
        }
      })
    );

    const allOk = Object.values(services).every((s) => s.status === 'ok');
    res.status(allOk ? 200 : 207).json({
      service: SERVICE_NAME,
      status: allOk ? 'ok' : 'degraded',
      redisMode: redisContext.mode,
      services,
      timestamp: new Date().toISOString(),
    });
  });

  // Global API rate limiter
  app.use('/api', apiRateLimiter);

  // NOTE: Do NOT mount express.json() before proxies so request streams (incl. multipart uploads)
  // forward intact to downstream microservices.

  // Auth Service routes (public login/register/logout; /me requires JWT)
  const authProxy = createServiceProxy(env.services.auth, 'Auth Service');
  app.use('/api/auth/me', requireAuth, authProxy);
  app.use('/api/auth', authProxy);

  // Protected microservice routes
  app.use('/api/users', requireAuth, createServiceProxy(env.services.user, 'User Service'));
  app.use(
    '/api/conversations',
    requireAuth,
    createServiceProxy(env.services.conversation, 'Conversation Service')
  );
  app.use(
    '/api/messages',
    requireAuth,
    createServiceProxy(env.services.message, 'Message Service')
  );
  app.use(
    '/api/files',
    requireAuth,
    createServiceProxy(env.services.message, 'Message Service')
  );

  // Convenience endpoint: fetch all currently online user IDs from Redis
  app.get('/api/presence/online', requireAuth, async (_req, res, next) => {
    try {
      const onlineUserIds = await redisContext.presence.getAllOnlineUserIds();
      res.json({
        success: true,
        message: 'Online users retrieved.',
        data: { onlineUserIds, redisMode: redisContext.mode },
      });
    } catch (err) {
      next(err);
    }
  });

  app.use(notFoundHandler);
  app.use(createErrorHandler(SERVICE_NAME));

  const httpServer = http.createServer(app);
  const io = initializeSocketIO(httpServer, redisContext);

  // Expose io helper if needed
  app.set('io', io);

  httpServer.listen(env.ports.gateway, () => {
    log.info(`API Gateway + Socket.IO listening on port ${env.ports.gateway} (redisMode=${redisContext.mode})`);
    log.info(
      `Upstream routes -> Auth:${env.ports.auth}, User:${env.ports.user}, Conv:${env.ports.conversation}, Msg:${env.ports.message}`
    );
  });

  const shutdown = async () => {
    log.info('Shutting down API Gateway...');
    io.close();
    httpServer.close(async () => {
      await redisContext.presence.quit?.();
      await redisContext.pubClient?.quit?.();
      await redisContext.subClient?.quit?.();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

start().catch((err) => {
  console.error('Fatal startup error:', err.stack);
  process.exit(1);
});