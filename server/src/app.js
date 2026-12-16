import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import modelRoutes from './routes/modelRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // correct https URLs behind Render/Heroku-style proxies

  // Uploaded models are fetched cross-origin by the SPA, so relax CORP for them.
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          scriptSrc: ["'self'", "'wasm-unsafe-eval'"], // wasm: Meshopt decoder
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'", 'data:', 'blob:', 'https://raw.githubusercontent.com', ...(env.publicBaseUrl ? [env.publicBaseUrl] : [])],
          upgradeInsecureRequests: env.isProd ? [] : null,
        },
      },
    }),
  );
  app.use(
    cors({
      origin: env.clientOrigins.includes('*') ? true : env.clientOrigins,
      methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    }),
  );
  if (process.env.NODE_ENV !== 'test') app.use(morgan('tiny'));

  app.get('/api/health', (_req, res) =>
    res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }),
  );

  const limiter = (limit) => rateLimit({ windowMs: 60_000, limit, standardHeaders: true, legacyHeaders: false });
  app.use('/uploads', limiter(300), express.static(env.uploadDir, { maxAge: '7d', index: false, dotfiles: 'deny' }));
  // Rate limit before parsing bodies, so floods are rejected cheaply.
  app.use('/api', limiter(120));
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/models', modelRoutes);
  app.use('/api/settings', settingsRoutes);

  // Single-service deploy: the same server hands out the React build.
  const indexHtml = path.join(env.clientDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use('/assets', express.static(path.join(env.clientDir, 'assets'), { maxAge: '1y', immutable: true, fallthrough: false }));
    app.use(express.static(env.clientDir, { index: false }));
    app.get('/{*path}', (req, res, next) => {
      if (/^\/(api|uploads)(\/|$)/.test(req.path)) return next();
      res.set('Cache-Control', 'no-cache').sendFile(indexHtml);
    });
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
