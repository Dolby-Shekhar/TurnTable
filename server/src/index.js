import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';

async function main() {
  await connectDb();
  const server = createApp().listen(env.port, () => console.log(`[api] listening on :${env.port}`));

  const shutdown = (signal) => {
    console.log(`[api] ${signal} received, shutting down`);
    setTimeout(() => process.exit(1), 10_000).unref(); // don't hang on stuck connections
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('[api] failed to start:', err.message);
  process.exit(1);
});
