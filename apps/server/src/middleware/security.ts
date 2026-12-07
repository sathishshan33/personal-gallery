import type { Request, Response, NextFunction, RequestHandler } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const BLOCKED_UA_PATTERNS: RegExp[] = [
  /bot\b/i,
  /crawl/i,
  /spider/i,
  /slurp/i,
  /scrapy/i,
  /python-requests/i,
  /python-urllib/i,
  /aiohttp/i,
  /httpx/i,
  /go-http-client/i,
  /curl\//i,
  /wget\//i,
  /libwww-perl/i,
  /nikto/i,
  /sqlmap/i,
  /nmap/i,
  /masscan/i,
  /gobuster/i,
  /dirbuster/i,
  /wfuzz/i,
  /ffuf/i,
  /nuclei/i,
  /zgrab/i,
  /censys/i,
  /shodan/i,
  /semrush/i,
  /ahrefs/i,
  /mj12bot/i,
  /dotbot/i,
  /petalbot/i,
  /bytespider/i,
  /gptbot/i,
  /claudebot/i,
  /ccbot/i,
  /headlesschrome/i,
  /phantomjs/i,
  /selenium/i,
  /puppeteer/i,
  /playwright/i,
];

const BLOCKED_PROBE_PATHS: RegExp[] = [
  /\/\.env/i,
  /\/\.git/i,
  /\/\.aws/i,
  /\/\.ssh/i,
  /\/wp-admin/i,
  /\/wp-login/i,
  /\/wp-content/i,
  /\/xmlrpc\.php/i,
  /\/phpmyadmin/i,
  /\/cgi-bin/i,
  /\/actuator/i,
  /\/boaform/i,
  /\.php$/i,
  /\.asp$/i,
  /\.aspx$/i,
];

// Temporary in-memory IP blocklist for repeated probe/bot hits
const ipStrikes = new Map<string, { count: number; blockedUntil: number }>();
const STRIKE_THRESHOLD = 5;
const BLOCK_DURATION_MS = 15 * 60 * 1000;

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function recordStrike(ip: string): void {
  const now = Date.now();
  const entry = ipStrikes.get(ip);
  if (!entry || entry.blockedUntil < now) {
    ipStrikes.set(ip, { count: 1, blockedUntil: 0 });
    return;
  }
  entry.count += 1;
  if (entry.count >= STRIKE_THRESHOLD) {
    entry.blockedUntil = now + BLOCK_DURATION_MS;
  }
}

export const securityHeaders: RequestHandler = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://lh3.googleusercontent.com'],
      mediaSrc: ["'self'", 'blob:'],
      connectSrc: ["'self'", env.CLIENT_URL, env.SERVER_URL],
      frameSrc: ["'self'", 'blob:'],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'same-site' },
  frameguard: { action: 'deny' },
  hsts:
    env.NODE_ENV === 'production'
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
  referrerPolicy: { policy: 'no-referrer' },
});

export function noIndexHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  next();
}

export function botBlocker(req: Request, res: Response, next: NextFunction): void {
  const ip = getClientIp(req);
  const now = Date.now();
  const strike = ipStrikes.get(ip);

  if (strike && strike.blockedUntil > now) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  // Block known vulnerability scanner / probe paths
  if (BLOCKED_PROBE_PATHS.some((pattern) => pattern.test(req.path))) {
    recordStrike(ip);
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const ua = req.get('user-agent')?.trim() ?? '';
  if (!ua || ua.length < 10) {
    recordStrike(ip);
    res.status(403).json({ error: 'Automated clients are not permitted' });
    return;
  }

  if (BLOCKED_UA_PATTERNS.some((pattern) => pattern.test(ua))) {
    recordStrike(ip);
    res.status(403).json({ error: 'Automated clients are not permitted' });
    return;
  }

  next();
}

export function csrfOriginGuard(req: Request, res: Response, next: NextFunction): void {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  if (safeMethods.has(req.method)) {
    next();
    return;
  }

  const allowedOrigins = new Set([
    new URL(env.CLIENT_URL).origin,
    new URL(env.SERVER_URL).origin,
  ]);

  const origin = req.get('origin');
  const referer = req.get('referer');

  if (origin) {
    if (!allowedOrigins.has(origin)) {
      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }
    next();
    return;
  }

  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (allowedOrigins.has(refOrigin)) {
        next();
        return;
      }
    } catch {
      // Invalid referer URL
    }
  }

  res.status(403).json({ error: 'Missing or invalid origin header' });
}

export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1500,
  skip: (req) =>
    req.path.startsWith('/media/thumbnail') ||
    req.path.startsWith('/media/stream') ||
    req.path.startsWith('/videos/thumbnail') ||
    req.path.startsWith('/videos/stream'),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please wait 15 minutes.' },
});

export const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 150,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Upload rate limit reached, please try again later.' },
});

export const streamLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many media stream requests, please slow down.' },
});
