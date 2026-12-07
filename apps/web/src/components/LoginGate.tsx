import { ShieldCheck, Lock, AlertTriangle } from 'lucide-react';
import { apiUrl } from '../api';

interface LoginGateProps {
  googleConfigured: boolean;
  authError: string | null;
}

const ERROR_MESSAGES: Record<string, string> = {
  access_denied: 'Your Google account is not on the allowed list for this private server.',
  invalid_state: 'Security check failed (invalid OAuth state). Please try signing in again.',
  unverified_email: 'A verified Google email address is required.',
  oauth_failed: 'Google authentication failed. Please try again.',
};

export function LoginGate({ googleConfigured, authError }: LoginGateProps) {
  const errorText = authError
    ? ERROR_MESSAGES[authError] ?? `Authentication error: ${authError}`
    : null;

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg-app)] p-6">
      <div className="relative w-full max-w-sm rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-7 shadow-[var(--shadow-dialog)]">
        <div className="mb-5 flex items-center justify-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-white/[0.03]">
            <Lock className="h-5 w-5 text-sky-400" />
          </div>
        </div>

        <h1 className="text-center text-lg font-semibold tracking-tight text-white">
          Personal Gallery
        </h1>
        <p className="mt-1.5 text-center text-[13px] leading-relaxed text-zinc-400">
          Sign in to access your Google Drive <span className="text-zinc-200">personal-gallery/</span> media library.
        </p>

        {errorText && (
          <div className="mt-5 flex items-start gap-2.5 rounded-[6px] border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
            <span>{errorText}</span>
          </div>
        )}

        {!googleConfigured && (
          <div className="mt-5 flex items-start gap-2.5 rounded-[6px] border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              Set <code className="text-sky-300">GOOGLE_CLIENT_ID</code> and{' '}
              <code className="text-sky-300">GOOGLE_CLIENT_SECRET</code> in{' '}
              <code className="text-sky-300">.env</code> to enable Google OAuth.
            </span>
          </div>
        )}

        <div className="mt-6">
          <a
            href={apiUrl('/api/auth/google')}
            className="flex h-9 w-full items-center justify-center gap-2.5 rounded-[6px] bg-white px-4 text-[13px] font-medium text-zinc-950 transition-colors hover:bg-zinc-200"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            Continue with Google
          </a>
        </div>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
          <span>Private authenticated session</span>
        </div>
      </div>
    </div>
  );
}
