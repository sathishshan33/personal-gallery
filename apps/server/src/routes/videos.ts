import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { streamLimiter, uploadLimiter } from '../middleware/security.js';
import {
  deleteDriveVideo,
  getDriveQuota,
  listDriveVideos,
  proxyDriveThumbnail,
  streamDriveVideo,
  uploadDriveVideo,
} from '../services/drive.js';
import { getExtension, isSupportedExtension, resolveMimeType } from '../utils/mediaTypes.js';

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
      cb(new Error('Unsupported file format.'));
      return;
    }
    cb(null, true);
  },
});

router.get('/', async (req, res) => {
  try {
    const items = await listDriveVideos(req.session!);
    const videos = items.filter((i) => i.category === 'video');
    res.json({ videos, errors: [] });
  } catch (err) {
    console.error('[VIDEOS] Drive list error:', err);
    res.status(502).json({
      videos: [],
      errors: [{ source: 'drive', message: 'Could not read videos from Google Drive personal-gallery/.' }],
    });
  }
});

router.get('/storage', async (req, res) => {
  const drive = await getDriveQuota(req.session!).catch(() => null);
  res.json({ drive, maxUploadMb: env.MAX_UPLOAD_MB });
});

router.post(
  '/upload',
  uploadLimiter,
  (req, res, next) => {
    upload.single('video')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed' });
        return;
      }
      next();
    });
  },
  async (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No video file provided' });
      return;
    }
    try {
      const mime = resolveMimeType(file.mimetype, file.originalname);
      const video = await uploadDriveVideo(req.session!, file.path, file.originalname, mime);
      res.status(201).json({ video });
    } catch (err) {
      console.error('[UPLOAD] Failed to upload video to Drive:', err);
      res.status(500).json({ error: 'Failed to upload video to Google Drive personal-gallery/' });
    } finally {
      await fsp.unlink(file.path).catch(() => {});
    }
  }
);

router.get('/stream/drive/:id', streamLimiter, async (req, res) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  await streamDriveVideo(req.session!, id, req, res);
});

router.get('/thumbnail/:id', streamLimiter, async (req, res) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  await proxyDriveThumbnail(req.session!, id, res);
});

router.delete('/drive/:id', async (req, res) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const ok = await deleteDriveVideo(req.session!, id);
  if (!ok) {
    res.status(404).json({ error: 'Video not found in Google Drive personal-gallery/' });
    return;
  }
  res.json({ ok: true });
});

export default router;
