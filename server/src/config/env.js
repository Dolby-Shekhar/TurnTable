import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: ['.env', fileURLToPath(new URL('../../.env', import.meta.url))], quiet: true });

const toInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const trimSlash = (s) => s.trim().replace(/\/+$/, '');

const isProd = process.env.NODE_ENV === 'production';

export const env = {
  isProd,
  port: toInt(process.env.PORT, 5000),
  mongoUri: process.env.MONGODB_URI || (isProd ? '' : 'mongodb://127.0.0.1:27017/product_viewer'),
  clientOrigins: (process.env.CLIENT_ORIGIN || (isProd ? '' : 'http://localhost:5173'))
    .split(',')
    .map(trimSlash) // a trailing slash would never match the browser's Origin header
    .filter(Boolean),
  // Render sets RENDER_EXTERNAL_URL automatically.
  publicBaseUrl: trimSlash(process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL || ''),
  maxUploadMb: toInt(process.env.MAX_UPLOAD_MB, 50),
  maxStorageMb: toInt(process.env.MAX_STORAGE_MB, 500),
  // The built React app, served by Express when present.
  clientDir: path.resolve(process.env.CLIENT_DIR || fileURLToPath(new URL('../../../client/dist', import.meta.url))),
  uploadDir: path.resolve(process.env.UPLOAD_DIR || fileURLToPath(new URL('../../uploads', import.meta.url))),
};

// Fail at startup rather than run production with unsafe fallbacks.
if (isProd) {
  if (!env.mongoUri) throw new Error('MONGODB_URI is required in production');
  if (!env.publicBaseUrl) throw new Error('PUBLIC_BASE_URL is required in production');
  // CLIENT_ORIGIN is only needed if a separately hosted front end calls this API.
  if (env.clientOrigins.includes('*')) throw new Error('CLIENT_ORIGIN must list explicit origins in production');
}
