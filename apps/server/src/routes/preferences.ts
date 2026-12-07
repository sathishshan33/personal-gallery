import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { getPreferences, updatePreferences } from '../services/galleryStore.js';

const router = Router();
router.use(requireAuth);

const updatePrefsSchema = z.object({
  theme: z.enum(['obsidian', 'midnight', 'graphite']).optional(),
  gridDensity: z.enum(['compact', 'comfortable', 'spacious']).optional(),
  defaultView: z.enum(['grid', 'list']).optional(),
  defaultSort: z.enum(['newest', 'oldest', 'name', 'size', 'duration']).optional(),
  videoAutoplay: z.boolean().optional(),
});

router.get('/', async (req, res) => {
  const preferences = await getPreferences(req.session!.user.email);
  res.json({ preferences });
});

router.patch('/', async (req, res) => {
  const parsed = updatePrefsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preferences payload' });
    return;
  }
  const preferences = await updatePreferences(req.session!.user.email, parsed.data);
  res.json({ preferences });
});

export default router;
