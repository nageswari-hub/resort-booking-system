import type { Resort } from '../types';

export type ResortProfileCompletenessStatus = 'complete' | 'partial' | 'incomplete';
export interface ResortProfileCompleteness {
  percentage: number;
  status: ResortProfileCompletenessStatus;
}

export function getResortProfileCompleteness(resort: Partial<Resort> & { contactPhone?: string; phone?: string }): ResortProfileCompleteness;
