import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import {
  addMediaToAlbum,
  createAlbum,
  deleteAlbum,
  listAlbums,
  removeMediaFromAlbum,
  updateAlbum,
} from '../services/galleryStore.js';

const router = Router();
router.use(requireAuth);

const createAlbumSchema = z.object({
  name: z.string().trim().min(1, 'Album name is required').max(100),
  description: z.string().max(400).optional(),
  mediaKeys: z.array(z.string().min(3)).optional(),
});

const updateAlbumSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().max(400).optional(),
  coverMediaKey: z.string().nullable().optional(),
});

const albumItemsSchema = z.object({
  mediaKeys: z.array(z.string().min(3)).min(1),
});

router.get('/', async (req, res) => {
  const albums = await listAlbums(req.session!.user.email);
  res.json({ albums });
});

router.post('/', async (req, res) => {
  const parsed = createAlbumSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid album payload' });
    return;
  }

  const album = await createAlbum(
    req.session!.user.email,
    parsed.data.name,
    parsed.data.description,
    parsed.data.mediaKeys
  );
  res.status(201).json({ album });
});

router.patch('/:id', async (req, res) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const parsed = updateAlbumSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid album update payload' });
    return;
  }

  const album = await updateAlbum(req.session!.user.email, id, parsed.data);
  if (!album) {
    res.status(404).json({ error: 'Album not found' });
    return;
  }
  res.json({ album });
});

router.delete('/:id', async (req, res) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const ok = await deleteAlbum(req.session!.user.email, id);
  if (!ok) {
    res.status(404).json({ error: 'Album not found' });
    return;
  }
  res.json({ ok: true });
});

router.post('/:id/items', async (req, res) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const parsed = albumItemsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid album items payload' });
    return;
  }

  const album = await addMediaToAlbum(req.session!.user.email, id, parsed.data.mediaKeys);
  if (!album) {
    res.status(404).json({ error: 'Album not found' });
    return;
  }
  res.json({ album });
});

router.delete('/:id/items', async (req, res) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const parsed = albumItemsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid album items payload' });
    return;
  }

  const album = await removeMediaFromAlbum(req.session!.user.email, id, parsed.data.mediaKeys);
  if (!album) {
    res.status(404).json({ error: 'Album not found' });
    return;
  }
  res.json({ album });
});

export default router;
