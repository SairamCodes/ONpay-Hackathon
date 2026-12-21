import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { pool } from './config/db.js';
import { config } from './config/env.js';
import { attachUserIfPresent } from './middleware/auth.js';
import { apiRouter } from './routes/api.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const allowedOrigins = Array.from(
    new Set(
      [
        ...(config.frontendOrigins ?? [config.frontendOrigin]),
        'https://onpay-payments.netlify.app',
        'http://127.0.0.1:5173',
        'http://localhost:5173',
      ].filter(Boolean)
    )
  );

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    next();
  });

  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(attachUserIfPresent);

  app.use('/api', apiRouter);

  // 404 for unknown /api routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global error handler
  app.use((err, _req, res, _next) => {
    console.error('[ONPay Server] Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

const isMain =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());

if (isMain) {
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[ONPay] Backend server listening on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await pool.end().catch(() => {});
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
