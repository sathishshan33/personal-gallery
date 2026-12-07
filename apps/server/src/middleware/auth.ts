import type { Request, Response, NextFunction } from 'express';
import { getSessionFromCookie, type SessionData } from '../services/session.js';
import { env } from '../config/env.js';

export const SESSION_COOKIE_NAME = 'pg_session';

declare global {
  namespace Express {
    interface Request {
      session?: SessionData;
    }
  }
}

export function getCookieOptions(maxAgeMs?: number) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    ...(maxAgeMs !== undefined ? { maxAge: maxAgeMs } : {}),
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const rawCookie = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSessionFromCookie(rawCookie);

  if (!session) {
    if (rawCookie) {
      res.clearCookie(SESSION_COOKIE_NAME, getCookieOptions());
    }
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  req.session = session;
  next();
}
