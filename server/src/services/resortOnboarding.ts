import fs from 'fs/promises';
import path from 'path';
import { IResortOnboardingDraft, ResortOnboardingStepId } from '../models/ResortOnboardingDraft.js';
import { User } from '../models/User.js';

export type ChecklistStepStatus = 'complete' | 'pending' | 'incomplete';

export interface ChecklistStep {
  id: ResortOnboardingStepId;
  label: string;
  status: ChecklistStepStatus;
  message: string;
}

export const evidenceRequiredSteps: ResortOnboardingStepId[] = ['contact', 'location', 'manager'];
export const privateOnboardingRoot = path.resolve(process.cwd(), 'private-uploads', 'resort-onboarding');

const imageMimes = ['image/jpeg', 'image/png', 'image/webp'];
const evidenceMimes = [...imageMimes, 'application/pdf'];

export function isValidEvidenceBuffer(mimeType: string, buffer: Buffer): boolean {
  if (mimeType === 'application/pdf') return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  if (mimeType === 'image/jpeg') return buffer.length > 2 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimeType === 'image/webp') return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  return false;
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isValidTime(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  return Boolean(match && Number(match[1]) <= 23 && Number(match[2]) <= 59);
}

function isImageReference(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

async function evidenceExists(draft: IResortOnboardingDraft, step: ResortOnboardingStepId) {
  const item = draft.evidence.find((entry) => entry.step === step);
  if (!item || !evidenceMimes.includes(item.mimeType)) return false;
  const filePath = path.resolve(privateOnboardingRoot, draft.resortId.toString(), item.fileName);
  if (path.dirname(filePath) !== path.resolve(privateOnboardingRoot, draft.resortId.toString())) return false;
  try {
    const file = await fs.readFile(filePath);
    return file.length === item.size && isValidEvidenceBuffer(item.mimeType, file);
  } catch {
    return false;
  }
}

function statusFor(hasAnyData: boolean, complete: boolean): ChecklistStepStatus {
  if (complete) return 'complete';
  return hasAnyData ? 'incomplete' : 'pending';
}

export async function buildResortOnboardingChecklist(draft: IResortOnboardingDraft): Promise<ChecklistStep[]> {
  const evidence = Object.fromEntries(
    await Promise.all(evidenceRequiredSteps.map(async (step) => [step, await evidenceExists(draft, step)] as const))
  ) as Record<ResortOnboardingStepId, boolean>;
  const manager = draft.managerId
    ? await User.findById(draft.managerId).select('role isActive assignedResortId').lean()
    : null;
  const managerAvailable = Boolean(
    manager && manager.role === 'manager' && manager.isActive &&
      (!manager.assignedResortId || manager.assignedResortId.toString() === draft.resortId.toString())
  );
  const profileHasData = Boolean(draft.profile.name || draft.profile.tagline || draft.profile.description);
  const contactHasData = Boolean(draft.contact.email || draft.contact.phone || evidence.contact);
  const locationHasData = Boolean(draft.location.city || draft.location.country || evidence.location);
  const amenitiesHasData = draft.amenities.length > 0;
  const imagesHasData = Boolean(draft.images.heroImage || draft.images.gallery.length);
  const managerHasData = Boolean(draft.managerId || evidence.manager);
  const operationsHasData = Boolean(draft.operations.checkInTime || draft.operations.checkOutTime);

  const steps: ChecklistStep[] = [
    {
      id: 'profile', label: 'Resort profile',
      status: statusFor(profileHasData, draft.profile.name.trim().length >= 3 && draft.profile.description.trim().length >= 10),
      message: 'Add a resort name and a description of at least 10 characters.',
    },
    {
      id: 'contact', label: 'Contact information',
      status: statusFor(contactHasData, isEmail(draft.contact.email) && draft.contact.phone.trim().length >= 7 && evidence.contact),
      message: 'Enter a valid contact email and phone, then attach evidence.',
    },
    {
      id: 'location', label: 'Location',
      status: statusFor(locationHasData, draft.location.city.trim().length >= 2 && draft.location.country.trim().length >= 2 && evidence.location),
      message: 'Enter a city and country, then attach location evidence.',
    },
    {
      id: 'amenities', label: 'Amenities',
      status: statusFor(amenitiesHasData, draft.amenities.some((item) => item.trim().length >= 2)),
      message: 'Add at least one amenity.',
    },
    {
      id: 'images', label: 'Resort images',
      status: statusFor(imagesHasData, isImageReference(draft.images.heroImage) && draft.images.gallery.some(isImageReference)),
      message: 'Add a valid hero image URL and at least one gallery image URL.',
    },
    {
      id: 'manager', label: 'Manager assignment',
      status: statusFor(managerHasData, managerAvailable && evidence.manager),
      message: 'Assign an available active manager and attach assignment evidence.',
    },
    {
      id: 'operations', label: 'Operational details',
      status: statusFor(operationsHasData, isValidTime(draft.operations.checkInTime) && isValidTime(draft.operations.checkOutTime)),
      message: 'Enter valid 24-hour check-in and check-out times.',
    },
  ];
  return steps;
}

export function getChecklistIncompleteSteps(steps: ChecklistStep[]) {
  return steps.filter((step) => step.status !== 'complete');
}

export const resortOnboardingEvidenceMimes = evidenceMimes;
