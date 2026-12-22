import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(backendRoot, '.env') });

const parseIntEnv = (val, fallback) => {
  const parsed = Number.parseInt(val, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseOrigins = (raw) =>
  (raw || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

if (isProd && (!process.env.JWT_SECRET || !process.env.INTERNAL_SERVICE_SECRET)) {
  throw new Error('JWT_SECRET and INTERNAL_SERVICE_SECRET must be set in production.');
}

export const env = {
  nodeEnv,
  isProd,
  backendRoot,
  ports: {
    gateway: parseIntEnv(process.env.PORT || process.env.GATEWAY_PORT, 5000),
    auth: parseIntEnv(process.env.AUTH_SERVICE_PORT, 5001),
    user: parseIntEnv(process.env.USER_SERVICE_PORT, 5002),
    conversation: parseIntEnv(process.env.CONVERSATION_SERVICE_PORT, 5003),
    message: parseIntEnv(process.env.MESSAGE_SERVICE_PORT, 5004),
  },
  services: {
    auth: process.env.AUTH_SERVICE_URL || `http://127.0.0.1:${parseIntEnv(process.env.AUTH_SERVICE_PORT, 5001)}`,
    user: process.env.USER_SERVICE_URL || `http://127.0.0.1:${parseIntEnv(process.env.USER_SERVICE_PORT, 5002)}`,
    conversation:
      process.env.CONVERSATION_SERVICE_URL ||
      `http://127.0.0.1:${parseIntEnv(process.env.CONVERSATION_SERVICE_PORT, 5003)}`,
    message:
      process.env.MESSAGE_SERVICE_URL || `http://127.0.0.1:${parseIntEnv(process.env.MESSAGE_SERVICE_PORT, 5004)}`,
  },
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/howdy',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  allowRedisFallback: process.env.ALLOW_REDIS_FALLBACK === 'true',
  presenceTtlSeconds: parseIntEnv(process.env.PRESENCE_TTL_SECONDS, 90),
  jwtSecret: process.env.JWT_SECRET || 'howdy-dev-only-jwt-secret-change-in-env',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.COOKIE_NAME || 'howdy_token',
  internalServiceSecret: process.env.INTERNAL_SERVICE_SECRET || 'howdy-dev-only-internal-secret-change-in-env',
  clientOrigins: parseOrigins(process.env.CLIENT_ORIGIN),
  uploadDir: path.resolve(backendRoot, process.env.UPLOAD_DIR || 'uploads'),
  maxFileSizeBytes: parseIntEnv(process.env.MAX_FILE_SIZE_MB, 10) * 1024 * 1024,
  maxImageSizeBytes: parseIntEnv(process.env.MAX_IMAGE_SIZE_MB, 5) * 1024 * 1024,
  rateLimit: {
    windowMs: parseIntEnv(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    max: parseIntEnv(process.env.RATE_LIMIT_MAX_REQUESTS, 600),
    authMax: parseIntEnv(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS, 25),
    uploadMax: parseIntEnv(process.env.UPLOAD_RATE_LIMIT_MAX_REQUESTS, 40),
  },
};

export const getCookieOptions = (isLogout = false) => ({
  httpOnly: true,
  secure: env.isProd,
  sameSite: env.isProd ? 'none' : 'lax',
  path: '/',
  maxAge: isLogout ? 0 : 7 * 24 * 60 * 60 * 1000,
});
