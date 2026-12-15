import { Request, Router } from 'express';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { Types } from 'mongoose';
import { z } from 'zod';
import { Resort } from '../models/Resort.js';
import { ResortOnboardingDraft, ResortOnboardingStepId } from '../models/ResortOnboardingDraft.js';
import { User } from '../models/User.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { recordAudit } from '../services/audit.js';
import {
  buildResortOnboardingChecklist,
  evidenceRequiredSteps,
  getChecklistIncompleteSteps,
  isValidEvidenceBuffer,
  privateOnboardingRoot,
  resortOnboardingEvidenceMimes,
} from '../services/resortOnboarding.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

const emailSchema = z.string().trim().email();
const partialString = (max: number) => z.string().trim().max(max);
const draftUpdateSchema = z.object({
  profile: z.object({ name: partialString(120).optional(), tagline: partialString(200).optional(), description: partialString(5000).optional() }).partial().optional(),
  contact: z.object({ email: partialString(254).optional(), phone: partialString(32).optional() }).partial().optional(),
  location: z.object({ city: partialString(120).optional(), country: partialString(80).optional() }).partial().optional(),
  amenities: z.array(partialString(60)).max(30).optional(),
  images: z.object({ heroImage: partialString(2048).optional(), gallery: z.array(partialString(2048)).max(20).optional() }).partial().optional(),
  managerId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  operations: z.object({ checkInTime: partialString(5).optional(), checkOutTime: partialString(5).optional() }).partial().optional(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), 'Provide at least one draft field to update.');

const uploadEvidenceSchema = z.object({
  mimeType: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  originalName: z.string().trim().min(1).max(255),
  dataBase64: z.string().min(1).max(7_100_000),
});

const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;
const mimeExtensions: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

async function getDraft(resortId: string) {
  const draft = await ResortOnboardingDraft.findOne({ resortId });
  if (!draft) throw new AppError(404, 'Resort onboarding draft not found.');
  return draft;
}

function getResortIdParam(req: Request) {
  const value = req.params.resortId;
  return Array.isArray(value) ? value[0] : value;
}

function draftIsClosed(draft: { publishedAt?: Date | null }) {
  if (draft.publishedAt) throw new AppError(409, 'This resort onboarding draft has already been published.');
}

async function auditCompletedSteps(
  req: Parameters<typeof recordAudit>[0]['req'],
  resortId: string,
  before: Awaited<ReturnType<typeof buildResortOnboardingChecklist>>,
  after: Awaited<ReturnType<typeof buildResortOnboardingChecklist>>
) {
  for (const step of after) {
    const wasComplete = before.find((item) => item.id === step.id)?.status === 'complete';
    if (!wasComplete && step.status === 'complete') {
      await recordAudit({
        req,
        action: 'RESORT_ONBOARDING_STEP_COMPLETED',
        entityType: 'Resort',
        entityId: resortId,
        details: `Completed onboarding checklist step: ${step.label}`,
      });
    }
  }
}

function getSafeEvidencePath(resortId: string, fileName: string) {
  const resortDirectory = path.resolve(privateOnboardingRoot, resortId);
  const safeName = path.basename(fileName);
  const filePath = path.resolve(resortDirectory, safeName);
  if (path.dirname(filePath) !== resortDirectory) throw new AppError(400, 'Invalid evidence reference.');
  return { resortDirectory, filePath };
}

async function removeEvidenceFiles(resortId: string, fileNames: string[]) {
  const { resortDirectory } = getSafeEvidencePath(resortId, 'placeholder');
  await Promise.all(fileNames.map(async (fileName) => {
    const { filePath } = getSafeEvidencePath(resortId, fileName);
    await fs.unlink(filePath).catch(() => undefined);
  }));
  await fs.rmdir(resortDirectory).catch(() => undefined);
}

router.get('/drafts', asyncHandler(async (_req, res) => {
  const drafts = await ResortOnboardingDraft.find({ publishedAt: null }).sort({ updatedAt: -1 }).lean();
  const results = await Promise.all(drafts.map(async (draft) => ({
    draft,
    checklist: await buildResortOnboardingChecklist(draft as never),
  })));
  res.json({ drafts: results });
}));

router.post('/drafts', asyncHandler(async (req, res) => {
  const resortId = new Types.ObjectId();
  const draft = await ResortOnboardingDraft.create({ resortId });
  const checklist = await buildResortOnboardingChecklist(draft);
  await recordAudit({
    req,
    action: 'RESORT_ONBOARDING_DRAFT_CREATED',
    entityType: 'Resort',
    entityId: resortId.toString(),
    details: 'Created resort onboarding draft.',
  });
  res.status(201).json({ draft, checklist });
}));

router.get('/drafts/:resortId', asyncHandler(async (req, res) => {
  const draft = await getDraft(getResortIdParam(req));
  const checklist = await buildResortOnboardingChecklist(draft);
  res.json({ draft, checklist });
}));

router.patch('/drafts/:resortId', validateBody(draftUpdateSchema), asyncHandler(async (req, res) => {
  const draft = await getDraft(getResortIdParam(req));
  draftIsClosed(draft);
  const before = await buildResortOnboardingChecklist(draft);
  const update = draftUpdateSchema.parse(req.body);

  if (update.managerId) {
    const manager = await User.findById(update.managerId).select('role isActive assignedResortId');
    if (!manager || manager.role !== 'manager' || !manager.isActive) {
      throw new AppError(400, 'Select an active resort manager.');
    }
    if (manager.assignedResortId && manager.assignedResortId.toString() !== draft.resortId.toString()) {
      throw new AppError(409, 'This manager is already assigned to another resort.');
    }
  }

  if (update.profile) Object.assign(draft.profile, update.profile);
  if (update.contact) Object.assign(draft.contact, update.contact);
  if (update.location) Object.assign(draft.location, update.location);
  if (update.amenities) draft.amenities = update.amenities;
  if (update.images) Object.assign(draft.images, update.images);
  if (update.managerId !== undefined) draft.managerId = update.managerId ? new Types.ObjectId(update.managerId) : null;
  if (update.operations) Object.assign(draft.operations, update.operations);
  await draft.save();

  const checklist = await buildResortOnboardingChecklist(draft);
  await recordAudit({
    req,
    action: 'RESORT_ONBOARDING_DRAFT_UPDATED',
    entityType: 'Resort',
    entityId: draft.resortId.toString(),
    details: 'Updated resort onboarding draft.',
  });
  await auditCompletedSteps(req, draft.resortId.toString(), before, checklist);
  res.json({ draft, checklist });
}));

router.post(
  '/drafts/:resortId/evidence/:step',
  validateBody(uploadEvidenceSchema),
  asyncHandler(async (req, res) => {
    const resortId = getResortIdParam(req);
    const draft = await getDraft(resortId);
    draftIsClosed(draft);
    const stepParam = req.params.step;
    const step = (Array.isArray(stepParam) ? stepParam[0] : stepParam) as ResortOnboardingStepId;
    if (!evidenceRequiredSteps.includes(step)) {
      throw new AppError(400, 'Evidence uploads are not applicable to this checklist step.');
    }
    const { mimeType, originalName, dataBase64 } = uploadEvidenceSchema.parse(req.body);
    const dataUri = /^data:([^;]+);base64,/.exec(dataBase64);
    if (dataUri && dataUri[1] !== mimeType) throw new AppError(400, 'Evidence content type does not match the selected file type.');
    const rawBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(rawBase64) || rawBase64.length % 4 === 1) {
      throw new AppError(400, 'Evidence file data is invalid.');
    }
    const buffer = Buffer.from(rawBase64, 'base64');
    if (!buffer.length || buffer.length > MAX_EVIDENCE_BYTES) {
      throw new AppError(400, 'Evidence must be between 1 byte and 5MB.');
    }
    if (!resortOnboardingEvidenceMimes.includes(mimeType) || !isValidEvidenceBuffer(mimeType, buffer)) {
      throw new AppError(400, 'Evidence must be a valid PDF, JPEG, PNG, or WebP file.');
    }

    const before = await buildResortOnboardingChecklist(draft);
    const fileName = `${crypto.randomUUID()}.${mimeExtensions[mimeType]}`;
    const { resortDirectory, filePath } = getSafeEvidencePath(draft.resortId.toString(), fileName);
    await fs.mkdir(resortDirectory, { recursive: true });
    await fs.writeFile(filePath, buffer, { flag: 'wx' });
    const previousEvidence = draft.evidence.find((entry) => entry.step === step);
    if (previousEvidence) draft.evidence = draft.evidence.filter((entry) => entry.step !== step);
    draft.evidence.push({
      step,
      fileName,
      originalName: path.basename(originalName),
      mimeType,
      size: buffer.length,
      uploadedBy: new Types.ObjectId(req.user!.userId),
      uploadedAt: new Date(),
    });
    try {
      await draft.save();
    } catch (error) {
      await fs.unlink(filePath).catch(() => undefined);
      throw error;
    }
    if (previousEvidence) await removeEvidenceFiles(draft.resortId.toString(), [previousEvidence.fileName]);

    const checklist = await buildResortOnboardingChecklist(draft);
    await recordAudit({
      req,
      action: 'RESORT_ONBOARDING_EVIDENCE_UPLOADED',
      entityType: 'Resort',
      entityId: draft.resortId.toString(),
      details: `Attached ${path.basename(originalName)} as evidence for the ${step} checklist step.`,
    });
    await auditCompletedSteps(req, draft.resortId.toString(), before, checklist);
    res.json({ draft, checklist });
  })
);

router.post('/drafts/:resortId/publish', asyncHandler(async (req, res) => {
  const draft = await getDraft(getResortIdParam(req));
  draftIsClosed(draft);
  const checklist = await buildResortOnboardingChecklist(draft);
  const incompleteSteps = getChecklistIncompleteSteps(checklist);
  if (incompleteSteps.length) {
    const details = incompleteSteps.map((step) => `${step.id}: ${step.message}`).join('; ');
    await recordAudit({
      req,
      action: 'RESORT_ONBOARDING_PUBLISH_VALIDATION_FAILED',
      entityType: 'Resort',
      entityId: draft.resortId.toString(),
      details: `Publication rejected. Incomplete steps: ${details}`,
    });
    res.status(422).json({ error: 'Complete all required checklist steps before publishing.', checklist });
    return;
  }

  const manager = await User.findOneAndUpdate(
    {
      _id: draft.managerId,
      role: 'manager',
      isActive: true,
      $or: [{ assignedResortId: null }, { assignedResortId: draft.resortId }],
    },
    { $set: { assignedResortId: draft.resortId } },
    { new: true }
  );
  if (!manager) {
    await recordAudit({
      req,
      action: 'RESORT_ONBOARDING_PUBLISH_VALIDATION_FAILED',
      entityType: 'Resort',
      entityId: draft.resortId.toString(),
      details: 'Publication rejected because the selected manager is no longer eligible.',
    });
    res.status(422).json({ error: 'The selected manager is no longer available. Choose another manager.', checklist });
    return;
  }

  const slugBase = draft.profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'resort';
  let slug = slugBase;
  let suffix = 1;
  while (await Resort.exists({ slug })) {
    suffix += 1;
    slug = `${slugBase}-${suffix}`;
  }

  let resortCreated = false;
  try {
    const resort = await Resort.create({
      _id: draft.resortId,
      slug,
      name: draft.profile.name.trim(),
      tagline: draft.profile.tagline.trim(),
      description: draft.profile.description.trim(),
      contactEmail: emailSchema.parse(draft.contact.email),
      contactPhone: draft.contact.phone.trim(),
      location: draft.location.city.trim(),
      country: draft.location.country.trim(),
      amenities: draft.amenities.map((item) => item.trim()).filter(Boolean),
      heroImage: draft.images.heroImage.trim(),
      gallery: draft.images.gallery.map((item) => item.trim()).filter(Boolean),
      checkInTime: draft.operations.checkInTime,
      checkOutTime: draft.operations.checkOutTime,
      status: 'active',
    });
    resortCreated = true;
    draft.publishedAt = new Date();
    await draft.save();
    await recordAudit({
      req,
      action: 'RESORT_ONBOARDING_PUBLISHED',
      entityType: 'Resort',
      entityId: resort._id.toString(),
      details: `Published resort "${resort.name}" with manager ${manager.email}.`,
    });
    res.status(201).json({ resort, checklist, publishedAt: draft.publishedAt });
  } catch (error) {
    if (resortCreated) await Resort.deleteOne({ _id: draft.resortId }).catch(() => undefined);
    await User.updateOne(
      { _id: manager._id, assignedResortId: draft.resortId },
      { $set: { assignedResortId: null } }
    ).catch(() => undefined);
    throw error;
  }
}));

export default router;
