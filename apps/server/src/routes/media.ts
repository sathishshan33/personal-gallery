import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import type { Archiver, ArchiverOptions } from 'archiver';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { streamLimiter, uploadLimiter } from '../middleware/security.js';
import {
  deleteDriveMedia,
  getDriveFileStream,
  getDriveQuota,
  isGoogleAuthError,
  listDriveMedia,
  proxyDriveThumbnail,
  streamDriveMedia,
  uploadDriveMedia,
} from '../services/drive.js';
import {
  bulkSetFavorites,
  cleanupDeletedMedia,
  getUserGalleryState,
  recordMediaView,
  toggleFavorite,
} from '../services/galleryStore.js';
import { getExtension, isSupportedExtension, resolveMimeType } from '../utils/mediaTypes.js';

const require = createRequire(import.meta.url);
const archiver = require('archiver') as (format: 'zip' | 'tar', options?: ArchiverOptions) => Archiver;

const router = Router();
router.use(requireAuth);

const tempUploadDir = path.join(os.tmpdir(), 'personal-gallery-uploads');
fs.mkdirSync(tempUploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, tempUploadDir),
    filename: (_req, file, cb) => {
      const ext = getExtension(file.originalname);
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
    },
  }),
  limits: {
    fileSize: env.MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = getExtension(file.originalname);
    if (!isSupportedExtension(ext)) {
      cb(
        new Error(
          `Unsupported file format "${ext || 'unknown'}". Supported: images, videos, audio, and documents.`
        )
      );
      return;
    }
    cb(null, true);
  },
});

router.get('/', async (req, res) => {
  const session = req.session!;

  try {
    const [items, userState] = await Promise.all([
      listDriveMedia(session),
      getUserGalleryState(session.user.email),
    ]);

    const favSet = new Set(userState.favorites);
    const albumMap = new Map<string, string[]>();
    for (const album of userState.albums) {
      for (const key of album.mediaKeys) {
        const existing = albumMap.get(key);
        if (existing) existing.push(album.id);
        else albumMap.set(key, [album.id]);
      }
    }

    for (const item of items) {
      item.isFavorite = favSet.has(item.id);
      item.albumIds = albumMap.get(item.id) ?? [];
      item.lastViewedAt = userState.recentlyViewed[item.id];
    }

    items.sort((a, b) => Date.parse(b.createdTime) - Date.parse(a.createdTime));
    res.json({ items, errors: [] });
  } catch (err) {
    console.error('[MEDIA] Drive list error:', err);
    if (isGoogleAuthError(err)) {
      res.status(401).json({ error: 'Google Drive session expired. Please sign in again.' });
      return;
    }
    res.status(502).json({ error: 'Could not read media from Google Drive personal-gallery/.' });
  }
});

router.get('/storage', async (req, res) => {
  const session = req.session!;
  try {
    const drive = await getDriveQuota(session);
    res.json({
      drive,
      maxUploadMb: env.MAX_UPLOAD_MB,
    });
  } catch (err) {
    console.error('[STORAGE] Drive quota error:', err);
    if (isGoogleAuthError(err)) {
      res.status(401).json({ error: 'Google Drive session expired. Please sign in again.' });
      return;
    }
    res.json({
      drive: null,
      maxUploadMb: env.MAX_UPLOAD_MB,
    });
  }
});

router.post(
  '/upload',
  uploadLimiter,
  (req, res, next) => {
    upload.fields([
      { name: 'file', maxCount: 1 },
      { name: 'video', maxCount: 1 },
    ])(req, res, (err) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Upload failed';
        res.status(400).json({ error: message });
        return;
      }
      next();
    });
  },
  async (req, res) => {
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const file = files?.file?.[0] ?? files?.video?.[0];
    if (!file) {
      res.status(400).json({ error: 'No media file provided' });
      return;
    }

    const session = req.session!;
    const resolvedMime = resolveMimeType(file.mimetype, file.originalname);

    try {
      const item = await uploadDriveMedia(session, file.path, file.originalname, resolvedMime);
      item.isFavorite = false;
      item.albumIds = [];
      res.status(201).json({ item });
    } catch (err) {
      console.error('[UPLOAD] Failed to upload media to Google Drive:', err);
      if (isGoogleAuthError(err)) {
        res.status(401).json({ error: 'Google Drive session expired. Please sign in again.' });
        return;
      }
      res.status(500).json({
        error: 'Failed to upload file to Google Drive personal-gallery/',
      });
    } finally {
      await fsp.unlink(file.path).catch(() => {});
    }
  }
);

router.get('/stream/:id', streamLimiter, async (req, res) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const session = req.session!;

  try {
    await streamDriveMedia(session, id, req, res);
  } catch (err) {
    console.error('[STREAM] Error streaming Drive media:', err);
    if (!res.headersSent) {
      if (isGoogleAuthError(err)) {
        res.status(401).json({ error: 'Google Drive session expired' });
      } else {
        res.status(500).json({ error: 'Failed to stream media from Google Drive' });
      }
    }
  }
});

router.get('/thumbnail/:id', streamLimiter, async (req, res) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const session = req.session!;

  try {
    await proxyDriveThumbnail(session, id, res);
  } catch (err) {
    console.error('[THUMBNAIL] Error fetching Drive thumbnail:', err);
    if (!res.headersSent) {
      res.status(isGoogleAuthError(err) ? 401 : 404).end();
    }
  }
});

const favoriteSchema = z.object({
  key: z.string().min(3),
  favorite: z.boolean().optional(),
});

router.post('/favorite', async (req, res) => {
  const parsed = favoriteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid favorite payload' });
    return;
  }
  const isFavorite = await toggleFavorite(
    req.session!.user.email,
    parsed.data.key,
    parsed.data.favorite
  );
  res.json({ isFavorite });
});

const bulkFavoriteSchema = z.object({
  keys: z.array(z.string().min(3)).min(1),
  favorite: z.boolean(),
});

router.post('/bulk-favorite', async (req, res) => {
  const parsed = bulkFavoriteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bulk-favorite payload' });
    return;
  }
  const favorites = await bulkSetFavorites(
    req.session!.user.email,
    parsed.data.keys,
    parsed.data.favorite
  );
  res.json({ favorites });
});

const viewSchema = z.object({
  key: z.string().min(3),
});

router.post('/view', async (req, res) => {
  const parsed = viewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid view payload' });
    return;
  }
  const lastViewedAt = await recordMediaView(req.session!.user.email, parsed.data.key);
  res.json({ lastViewedAt });
});

const bulkIdsSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(200),
});

router.post('/bulk-delete', async (req, res) => {
  const parsed = bulkIdsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bulk-delete payload' });
    return;
  }

  const session = req.session!;
  const deletedKeys: string[] = [];
  const failedKeys: string[] = [];

  for (const id of parsed.data.ids) {
    try {
      const ok = await deleteDriveMedia(session, id);
      if (ok) deletedKeys.push(id);
      else failedKeys.push(id);
    } catch {
      failedKeys.push(id);
    }
  }

  if (deletedKeys.length > 0) {
    await cleanupDeletedMedia(session.user.email, deletedKeys);
  }

  res.json({ deletedKeys, failedKeys });
});

router.post('/bulk-download', async (req, res) => {
  const parsed = bulkIdsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bulk-download payload' });
    return;
  }

  const session = req.session!;
  const archive = archiver('zip', { zlib: { level: 5 } });

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="personal-gallery-${new Date().toISOString().slice(0, 10)}.zip"`
  );

  archive.on('error', (err: Error) => {
    console.error('[BULK-DOWNLOAD] Archive error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to create archive' });
    } else {
      res.end();
    }
  });

  archive.pipe(res);

  const usedNames = new Set<string>();
  const uniqueName = (raw: string): string => {
    let candidate = path.basename(raw);
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
    const ext = path.extname(candidate);
    const stem = path.basename(candidate, ext);
    let idx = 2;
    while (usedNames.has(`${stem} (${idx})${ext}`)) idx += 1;
    candidate = `${stem} (${idx})${ext}`;
    usedNames.add(candidate);
    return candidate;
  };

  for (const id of parsed.data.ids) {
    try {
      const driveFile = await getDriveFileStream(session, id);
      if (driveFile) {
        archive.append(driveFile.stream as NodeJS.ReadableStream & fs.ReadStream, {
          name: uniqueName(driveFile.name),
        });
      }
    } catch (err) {
      console.error(`[BULK-DOWNLOAD] Skipping ${id}:`, err);
    }
  }

  await archive.finalize();
});

router.delete('/:id', async (req, res) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const session = req.session!;

  try {
    const ok = await deleteDriveMedia(session, id);
    if (!ok) {
      res.status(404).json({ error: 'Media not found in Google Drive personal-gallery/' });
      return;
    }
    await cleanupDeletedMedia(session.user.email, [id]);
    res.json({ ok: true });
  } catch (err) {
    console.error('[DELETE] Error deleting Drive media:', err);
    if (isGoogleAuthError(err)) {
      res.status(401).json({ error: 'Google Drive session expired. Please sign in again.' });
      return;
    }
    res.status(500).json({ error: 'Failed to delete media' });
  }
});

export default router;
