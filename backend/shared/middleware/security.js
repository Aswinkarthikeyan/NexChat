
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { env } from '../configuration/env.js';
import { stripMongoOperators } from '../utilities/sanitize.js';

// Helmet security middleware
export const createHelmetMiddleware = () =>
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  });

// CORS middleware
export const createCorsMiddleware = () =>
  cors({
    origin: (origin, callback) => {
      // Allow same-origin/non-browser tools and internal service calls.
      if (!origin) return callback(null, true);

      if (env.clientOrigins.includes(origin)) {
        return callback(null, true);
      }

      const corsErr = new Error(`CORS origin not allowed: ${origin}`);
      corsErr.statusCode = 403;
      return callback(corsErr);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });

// NoSQL injection sanitization
export const nosqlSanitize = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = stripMongoOperators(req.body);
  }

  if (req.query && typeof req.query === 'object') {
    req.query = stripMongoOperators(req.query);
  }

  if (req.params && typeof req.params === 'object') {
    req.params = stripMongoOperators(req.params);
  }

  next();
};

// Global API rate limiter
export const apiRateLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,

  handler: (req, res) => {
    console.warn('[RATE LIMIT HIT]', {
      ip: req.ip,
      path: req.originalUrl,
      method: req.method,
      timestamp: new Date().toISOString(),
    });

    res.status(429).json({
      success: false,
      message: 'Too many requests. Please slow down and try again shortly.',
    });
  },
});

// Authentication rate limiter
export const authRateLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.authMax,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message:
      'Too many authentication attempts. Please wait a few minutes before retrying.',
  },
});

// File upload rate limiter
export const uploadRateLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.uploadMax,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message: 'Too many file uploads. Please try again later.',
  },
});
