import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

export function notFound(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// Single place that shapes every error into { error: { message, details? } }.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let status = err.status || 500;
  let message = err.message || 'Internal server error';

  if (err instanceof multer.MulterError) {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message;
  }
  if (status >= 500 && status !== 507) {
    console.error(err);
    message = 'Internal server error';
  }
  res.status(status).json({ error: { message, ...(err.details ? { details: err.details } : {}) } });
}
