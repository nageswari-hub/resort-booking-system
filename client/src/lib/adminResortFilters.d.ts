import type { Resort } from '../types';

export type AdminResortStatusFilter = 'all' | 'active' | 'inactive' | 'maintenance';
export function filterResortsByStatus(resorts: Resort[], status?: AdminResortStatusFilter): Resort[];
