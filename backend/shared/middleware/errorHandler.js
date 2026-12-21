import { sendError } from '../utilities/response.js';
import { createLogger } from '../utilities/logger.js';

export class ApiError extends Error {
  constructor(statusCode, message, errors = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export const notFoundHandler = (req, res) =>
  sendError(res, {
    statusCode: 404,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });

export const createErrorHandler = (serviceName = 'service') => {
  const log = createLogger(serviceName);

  return (err, _req, res, _next) => {
    // Handle Mongoose CastError (invalid ObjectId)
    if (err?.name === 'CastError') {
      return sendError(res, {
        statusCode: 400,
        message: 'Invalid resource identifier format',
      });
    }

    // Handle Mongoose duplicate key error
    if (err?.code === 11000) {
      const fields = Object.keys(err.keyPattern || {});
      const message = fields.includes('email')
        ? 'An account with this email already exists'
        : 'Duplicate resource conflict';
      return sendError(res, {
        statusCode: 409,
        message,
      });
    }

    // Handle Mongoose validation errors
    if (err?.name === 'ValidationError') {
      const errors = Object.values(err.errors || {}).map((e) => ({
        field: e.path,
        message: e.message,
      }));
      return sendError(res, {
        statusCode: 400,
        message: 'Validation failed',
        errors,
      });
    }

    // Handle Multer errors
    if (err?.name === 'MulterError') {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'File exceeds the maximum allowed size'
          : err.message || 'File upload failed';
      return sendError(res, {
        statusCode: 400,
        message,
      });
    }

    // Handle JSON parse errors
    if (err?.type === 'entity.parse.failed') {
      return sendError(res, {
        statusCode: 400,
        message: 'Malformed JSON payload',
      });
    }

    // Handle operational ApiError
    if (err instanceof ApiError) {
      return sendError(res, {
        statusCode: err.statusCode,
        message: err.message,
        errors: err.errors,
      });
    }

    // Log unexpected errors internally without leaking details to client
    log.error('Unhandled error:', err?.message || err);

    return sendError(res, {
      statusCode: err?.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500,
      message:
        err?.statusCode && err.statusCode < 500
          ? err.message
          : 'An unexpected server error occurred. Please try again later.',
    });
  };
};
