import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { Resort } from '../models/Resort.js';
import { User } from '../models/User.js';

const router = Router();
router.use(requireAuth, requireRole('guest'));

const resortIdSchema = z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid resort ID.');

async function getFavoriteResorts(userId: string) {
  const user = await User.findById(userId).select('favoriteResortIds').lean();
  if (!user) throw new AppError(404, 'User not found.');

  const favoriteIds = user.favoriteResortIds || [];
  const resorts = await Resort.find({ _id: { $in: favoriteIds } }).lean();
  const sortOrder = new Map<string, number>();
  favoriteIds.forEach((id, index) => sortOrder.set(id.toString(), index));

  return resorts.sort(
    (left, right) =>
      (sortOrder.get(left._id.toString()) ?? 0) - (sortOrder.get(right._id.toString()) ?? 0)
  );
}

router.get(
  '/favorites',
  asyncHandler(async (req, res) => {
    const favorites = await getFavoriteResorts(req.user!.userId);
    res.json({ favorites });
  })
);

router.put(
  '/favorites/:resortId',
  asyncHandler(async (req, res) => {
    const parsedId = resortIdSchema.safeParse(req.params.resortId);
    if (!parsedId.success) throw new AppError(400, 'Invalid resort ID.');

    const resort = await Resort.findOne({ _id: parsedId.data, status: 'active' })
      .select('_id')
      .lean();
    if (!resort) throw new AppError(404, 'Active resort not found.');

    const update = await User.updateOne(
      { _id: req.user!.userId },
      { $addToSet: { favoriteResortIds: resort._id } }
    );
    if (update.matchedCount === 0) throw new AppError(404, 'User not found.');

    const favorites = await getFavoriteResorts(req.user!.userId);
    res.json({ favorites });
  })
);

router.delete(
  '/favorites/:resortId',
  asyncHandler(async (req, res) => {
    const parsedId = resortIdSchema.safeParse(req.params.resortId);
    if (!parsedId.success) throw new AppError(400, 'Invalid resort ID.');

    const update = await User.updateOne(
      { _id: req.user!.userId },
      { $pull: { favoriteResortIds: parsedId.data } }
    );
    if (update.matchedCount === 0) throw new AppError(404, 'User not found.');

    const favorites = await getFavoriteResorts(req.user!.userId);
    res.json({ favorites });
  })
);

export default router;
