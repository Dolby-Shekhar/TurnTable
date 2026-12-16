import { createHash } from 'node:crypto';
import { ApiError } from '../utils/ApiError.js';

/**
 * Anonymous ownership: each browser holds a random secret. Only its hash is stored,
 * and every settings query is scoped to it. This is isolation, not user login.
 */
export function requireOwner(req, _res, next) {
  const token = req.get('x-owner-token') ?? '';
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) return next(new ApiError(401, 'Missing or invalid owner token'));
  req.owner = createHash('sha256').update(token).digest('hex');
  next();
}
