import { ZodError } from 'zod';
import { ApiError } from './errorHandler.js';

export const formatZodErrors = (zodError) =>
  zodError.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));

export const validateRequest = ({ body, query, params } = {}) => (req, _res, next) => {
  try {
    if (body) {
      req.body = body.parse(req.body);
    }
    if (query) {
      req.query = query.parse(req.query);
    }
    if (params) {
      req.params = params.parse(req.params);
    }
    return next();
  } catch (err) {
    if (err instanceof ZodError) {
      return next(new ApiError(400, err.issues[0]?.message || 'Validation failed', formatZodErrors(err)));
    }
    return next(err);
  }
};
