export const sendSuccess = (res, { statusCode = 200, message = 'Success', data = null, pagination = undefined } = {}) => {
  const payload = {
    success: true,
    message,
    data,
  };
  if (pagination !== undefined) {
    payload.pagination = pagination;
  }
  return res.status(statusCode).json(payload);
};

export const sendError = (res, { statusCode = 500, message = 'Internal server error', errors = undefined } = {}) => {
  const payload = {
    success: false,
    message,
  };
  if (errors !== undefined) {
    payload.errors = errors;
  }
  return res.status(statusCode).json(payload);
};
