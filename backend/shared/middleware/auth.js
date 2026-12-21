import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { env } from '../configuration/env.js';
import { INTERNAL_HEADERS } from '../configuration/constants.js';
import { ApiError } from './errorHandler.js';
import { isValidObjectId } from '../utilities/sanitize.js';

export const signAuthToken = (user) => {
  const payload = {
    sub: String(user._id || user.id),
    email: user.email,
    name: user.name,
  };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
};

export const verifyAuthToken = (token) => {
  return jwt.verify(token, env.jwtSecret);
};

export const extractTokenFromRequest = (req) => {
  const cookieToken = req.cookies?.[env.cookieName];
  if (cookieToken && typeof cookieToken === 'string') {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
};

const timingSafeMatch = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

/**
 * Strips any client-spoofed identity/internal headers at the API Gateway edge.
 */
export const stripUntrustedInternalHeaders = (req, _res, next) => {
  delete req.headers[INTERNAL_HEADERS.SECRET];
  delete req.headers[INTERNAL_HEADERS.USER_ID];
  delete req.headers[INTERNAL_HEADERS.USER_EMAIL];
  delete req.headers[INTERNAL_HEADERS.USER_NAME];
  next();
};

/**
 * Verifies JWT directly from HTTP-only cookie or Bearer header.
 * Used at the API Gateway and directly on Auth Service.
 */
export const requireAuth = (req, _res, next) => {
  const token = extractTokenFromRequest(req);
  if (!token) {
    return next(new ApiError(401, 'Authentication required. Please log in.'));
  }

  try {
    const decoded = verifyAuthToken(token);
    if (!decoded?.sub || !isValidObjectId(decoded.sub)) {
      return next(new ApiError(401, 'Invalid authentication token.'));
    }
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      name: decoded.name,
    };
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new ApiError(401, 'Session expired. Please log in again.'));
    }
    return next(new ApiError(401, 'Invalid authentication token.'));
  }
};

/**
 * Used by downstream microservices: accepts either a valid internal gateway
 * signature header OR a direct verified JWT (so services remain independently secure).
 */
export const requireServiceAuth = (req, res, next) => {
  const providedSecret = req.headers[INTERNAL_HEADERS.SECRET];
  const headerUserId = req.headers[INTERNAL_HEADERS.USER_ID];

  if (
    providedSecret &&
    timingSafeMatch(providedSecret, env.internalServiceSecret) &&
    headerUserId &&
    isValidObjectId(String(headerUserId))
  ) {
    req.user = {
      id: String(headerUserId),
      email: req.headers[INTERNAL_HEADERS.USER_EMAIL] ? String(req.headers[INTERNAL_HEADERS.USER_EMAIL]) : '',
      name: req.headers[INTERNAL_HEADERS.USER_NAME] ? String(req.headers[INTERNAL_HEADERS.USER_NAME]) : '',
    };
    return next();
  }

  return requireAuth(req, res, next);
};

/**
 * Restricts /internal/* service-to-service routes strictly to trusted internal callers.
 */
export const requireInternalSecret = (req, _res, next) => {
  const providedSecret = req.headers[INTERNAL_HEADERS.SECRET];
  if (!providedSecret || !timingSafeMatch(providedSecret, env.internalServiceSecret)) {
    return next(new ApiError(403, 'Forbidden: internal endpoint access denied.'));
  }
  return next();
};
