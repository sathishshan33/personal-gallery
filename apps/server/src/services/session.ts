import crypto from 'node:crypto';
import type { Credentials } from 'google-auth-library';
import { env } from '../config/env.js';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

export interface SessionData {
  id: string;
  user: UserProfile;
  tokens: Credentials;
  createdAt: number;
  lastSeenAt: number;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const sessions = new Map<string, SessionData>();

// Periodically prune expired sessions every hour
setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now - session.lastSeenAt > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }
}, 60 * 60 * 1000).unref();

function signValue(value: string): string {
  const sig = crypto
    .createHmac('sha256', env.SESSION_SECRET)
    .update(value)
    .digest('base64url');
  return `${value}.${sig}`;
}

function verifySignedValue(signed: string): string | null {
  const dotIndex = signed.lastIndexOf('.');
  if (dotIndex <= 0) return null;

  const value = signed.slice(0, dotIndex);
  const expected = signValue(value);

  const a = Buffer.from(signed, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return null;

  return crypto.timingSafeEqual(a, b) ? value : null;
}

export function createSession(user: UserProfile, tokens: Credentials): {
  session: SessionData;
  signedCookie: string;
} {
  const id = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const session: SessionData = {
    id,
    user,
    tokens,
    createdAt: now,
    lastSeenAt: now,
  };
  sessions.set(id, session);
  return { session, signedCookie: signValue(id) };
}

export function getSessionFromCookie(cookieValue: string | undefined): SessionData | null {
  if (!cookieValue) return null;
  const sessionId = verifySignedValue(cookieValue);
  if (!sessionId) return null;

  const session = sessions.get(sessionId);
  if (!session) return null;

  const now = Date.now();
  if (now - session.lastSeenAt > SESSION_TTL_MS) {
    sessions.delete(sessionId);
    return null;
  }

  session.lastSeenAt = now;
  return session;
}

export function updateSessionTokens(sessionId: string, tokens: Credentials): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  session.tokens = {
    ...session.tokens,
    ...tokens,
  };
}

export function deleteSession(sessionId: string): void {
  sessions.delete(sessionId);
}

export function createOAuthStateCookie(): { state: string; signedState: string } {
  const state = crypto.randomBytes(24).toString('hex');
  return { state, signedState: signValue(state) };
}

export function verifyOAuthState(signedCookie: string | undefined, queryState: string): boolean {
  if (!signedCookie || !queryState) return false;
  const expectedState = verifySignedValue(signedCookie);
  if (!expectedState) return false;

  const a = Buffer.from(expectedState, 'utf8');
  const b = Buffer.from(queryState, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
