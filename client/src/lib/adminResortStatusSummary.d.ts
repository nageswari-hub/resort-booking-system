import type { Resort } from '../types';

export interface AdminResortStatusSummary {
  total: number;
  active: number;
  inactive: number;
}

export function getAdminResortStatusSummary(resorts?: Array<Pick<Resort, 'status'>>): AdminResortStatusSummary;
