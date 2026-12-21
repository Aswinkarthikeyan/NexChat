import express from 'express';
import cookieParser from 'cookie-parser';
import { env } from '../../shared/configuration/env.js';
import { connectDatabase, disconnectDatabase, getDbStatus } from '../../shared/configuration/database.js';
import { createCorsMiddleware, createHelmetMiddleware, nosqlSanitize } from '../../shared/middleware/security.js';
import { createErrorHandler, notFoundHandler } from '../../shared/middleware/errorHandler.js';
import { createLogger } from '../../shared/utilities/logger.js';
import authRoutes from './routes/auth.routes.js';

const SERVICE_NAME = 'auth-service';
const log = createLogger(SERVICE_NAME);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(createHelmetMiddleware());
app.use(createCorsMiddleware());
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(nosqlSanitize);

app.get('/health', (_req, res) => {
  res.json({
    service: SERVICE_NAME,
    status: 'ok',
    db: getDbStatus(),
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use(notFoundHandler);
app.use(createErrorHandler(SERVICE_NAME));

const start = async () => {
  await connectDatabase(SERVICE_NAME);
  const server = app.listen(env.ports.auth, () => {
    log.info(`Listening on port ${env.ports.auth}`);
  });

  const shutdown = async () => {
    log.info('Shutting down...');
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

start().catch((err) => {
  log.error('Fatal startup error:', err.message);
  process.exit(1);
});
