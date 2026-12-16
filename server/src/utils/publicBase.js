import { env } from '../config/env.js';

// The Host header is attacker-controlled, so it is only used as a development fallback.
export const publicBase = (req) => env.publicBaseUrl || `${req.protocol}://${req.get('host')}`;
