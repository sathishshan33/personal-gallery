import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import {
  botBlocker,
  csrfOriginGuard,
  globalLimiter,
  noIndexHeaders,
  securityHeaders,
} from './middleware/security.js';
import authRoutes from './routes/auth.js';
import mediaRoutes from './routes/media.js';
import albumRoutes from './routes/albums.js';
import preferenceRoutes from './routes/preferences.js';
import videoRoutes from './routes/videos.js';

const app = express();

// Trust first reverse proxy if deployed behind Nginx / Cloudflare / Caddy
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Core security edge: headers, anti-indexing, bot/scanner blocker
app.use(securityHeaders);
app.use(noIndexHeaders);

// Explicit robots.txt disallowing all crawlers
app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send('User-agent: *\nDisallow: /\n');
});

app.use(botBlocker);

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '64kb' }));
app.use(csrfOriginGuard);

app.use('/api', globalLimiter);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', authRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/albums', albumRoutes);
app.use('/api/preferences', preferenceRoutes);
app.use('/api/videos', videoRoutes);

// Serve built frontend under /web only (root / stays 404)
const webDistDir = path.join(env.ROOT_DIR, 'apps', 'web', 'dist');
app.use('/web', express.static(webDistDir, { index: false }));

app.get(['/web', '/web/*'], (_req, res) => {
  const indexHtml = path.join(webDistDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    res.sendFile(indexHtml);
    return;
  }
  res.status(503).send('Frontend build not found. Run "npm run build" first.');
});

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Global error handler (never leak internal details)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[SERVER] Unhandled error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.listen(env.PORT, () => {
  console.log(`[SERVER] Personal Gallery API listening on ${env.SERVER_URL}`);
  console.log('[SERVER] Storage backend: Google Drive (personal-gallery/)');
  if (!env.IS_GOOGLE_CONFIGURED) {
    console.warn(
      '[SERVER] Google OAuth is NOT configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.'
    );
  }
});
