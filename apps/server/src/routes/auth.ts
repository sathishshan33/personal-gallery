import { Router } from 'express';
import { google } from 'googleapis';
import { env } from '../config/env.js';
import {
  createOAuthStateCookie,
  createSession,
  deleteSession,
  getSessionFromCookie,
  verifyOAuthState,
} from '../services/session.js';
import { getCookieOptions, SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { authLimiter } from '../middleware/security.js';
import { clearUserGalleryCache } from '../services/galleryStore.js';

const router = Router();
const OAUTH_STATE_COOKIE = 'pg_oauth_state';
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function createOAuthClient() {
  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI
  );
}

router.use(authLimiter);

router.get('/google', (_req, res) => {
  if (!env.IS_GOOGLE_CONFIGURED) {
    res.status(503).json({
      error:
        'Google OAuth is not configured on the server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.',
    });
    return;
  }

  const oauth2Client = createOAuthClient();
  const { state, signedState } = createOAuthStateCookie();

  res.cookie(OAUTH_STATE_COOKIE, signedState, getCookieOptions(10 * 60 * 1000));

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [
      'openid',
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/drive',
    ],
    state,
  });

  res.redirect(authUrl);
});

router.get('/google/callback', async (req, res) => {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const oauthError = typeof req.query.error === 'string' ? req.query.error : '';

  const stateCookie = req.cookies?.[OAUTH_STATE_COOKIE] as string | undefined;
  res.clearCookie(OAUTH_STATE_COOKIE, getCookieOptions());

  if (oauthError) {
    res.redirect(`${env.CLIENT_URL}/?auth_error=${encodeURIComponent(oauthError)}`);
    return;
  }

  if (!code || !verifyOAuthState(stateCookie, state)) {
    res.redirect(`${env.CLIENT_URL}/?auth_error=invalid_state`);
    return;
  }

  try {
    const oauth2Client = createOAuthClient();
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data: userInfo } = await oauth2.userinfo.get();

    const email = userInfo.email?.toLowerCase();
    if (!email || !userInfo.verified_email) {
      res.redirect(`${env.CLIENT_URL}/?auth_error=unverified_email`);
      return;
    }

    if (env.ALLOWED_EMAILS.length > 0 && !env.ALLOWED_EMAILS.includes(email)) {
      res.redirect(`${env.CLIENT_URL}/?auth_error=access_denied`);
      return;
    }

    const { signedCookie } = createSession(
      {
        id: userInfo.id ?? email,
        email,
        name: userInfo.name ?? email,
        picture: userInfo.picture ?? undefined,
      },
      tokens
    );

    res.cookie(SESSION_COOKIE_NAME, signedCookie, getCookieOptions(SESSION_MAX_AGE_MS));
    res.redirect(env.CLIENT_URL);
  } catch (err) {
    console.error('[AUTH] Google OAuth callback error:', err);
    res.redirect(`${env.CLIENT_URL}/?auth_error=oauth_failed`);
  }
});

router.get('/me', (req, res) => {
  const rawCookie = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSessionFromCookie(rawCookie);

  if (!session) {
    res.status(401).json({
      authenticated: false,
      googleConfigured: env.IS_GOOGLE_CONFIGURED,
    });
    return;
  }

  res.json({
    authenticated: true,
    googleConfigured: env.IS_GOOGLE_CONFIGURED,
    user: session.user,
  });
});

router.post('/logout', (req, res) => {
  const rawCookie = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSessionFromCookie(rawCookie);

  if (session) {
    clearUserGalleryCache(session.user.email);
    deleteSession(session.id);
  }

  res.clearCookie(SESSION_COOKIE_NAME, getCookieOptions());
  res.json({ ok: true });
});

export default router;
