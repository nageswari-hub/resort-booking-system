import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';

export const ACCESSIBILITY_FEATURES = [
  'step_free_access',
  'wheelchair_accessible_room',
  'roll_in_shower',
  'bathroom_grab_bars',
  'visual_alerts',
  'hearing_accessible_alerts',
] as const;

export const accessibilityFeatureSchema = z.enum(ACCESSIBILITY_FEATURES);

export const accessibilityFeaturesSchema = z
  .array(accessibilityFeatureSchema)
  .max(ACCESSIBILITY_FEATURES.length)
  .refine((features) => new Set(features).size === features.length, {
    message: 'Accessibility features cannot contain duplicates.',
  })
  .optional();

export function parseAccessibilityFeatureQuery(value: unknown) {
  if (value === undefined) return [];
  const values = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : [value];
  const parsed = z.array(accessibilityFeatureSchema).safeParse(values);
  if (!parsed.success) throw new AppError(400, 'Unsupported accessibility feature filter.');
  return [...new Set(parsed.data)];
}
