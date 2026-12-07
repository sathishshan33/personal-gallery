import dotenv from 'dotenv';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../../..');

// Load .env from monorepo root first, then local server .env if present
dotenv.config({ path: path.join(rootDir, '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_URL: z.string().url().default('http://localhost:4000/web'),
  SERVER_URL: z.string().url().default('http://localhost:4000/api'),
  SESSION_SECRET: z.string().optional(),
  ALLOWED_EMAILS: z.string().optional().default(''),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_REDIRECT_URI: z
    .string()
    .url()
    .default('http://localhost:4000/api/auth/google/callback'),
  MAX_UPLOAD_MB: z.coerce.number().int().positive().max(10240).default(500),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;

if (data.NODE_ENV === 'production') {
  if (!data.SESSION_SECRET || data.SESSION_SECRET.length < 32) {
    console.error('FATAL: SESSION_SECRET must be at least 32 characters in production.');
    process.exit(1);
  }
  if (!data.GOOGLE_CLIENT_ID || !data.GOOGLE_CLIENT_SECRET) {
    console.error('FATAL: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are required in production.');
    process.exit(1);
  }
}

const sessionSecret =
  data.SESSION_SECRET && data.SESSION_SECRET.length >= 32
    ? data.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

if (!data.SESSION_SECRET || data.SESSION_SECRET.length < 32) {
  console.warn(
    '[SECURITY] Using ephemeral SESSION_SECRET for development. Set a 32+ char SESSION_SECRET in .env.'
  );
}

const allowedEmails = data.ALLOWED_EMAILS.split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const env = {
  ...data,
  ROOT_DIR: rootDir,
  DATA_DIR: path.join(rootDir, '.data'),
  SESSION_SECRET: sessionSecret,
  ALLOWED_EMAILS: allowedEmails,
  MAX_UPLOAD_BYTES: data.MAX_UPLOAD_MB * 1024 * 1024,
  IS_GOOGLE_CONFIGURED:
    Boolean(data.GOOGLE_CLIENT_ID) &&
    Boolean(data.GOOGLE_CLIENT_SECRET) &&
    !data.GOOGLE_CLIENT_ID.startsWith('your_'),
} as const;
