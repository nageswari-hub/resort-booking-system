import type { Resort } from '../types';

export type ResortNameSortDirection = 'asc' | 'desc';
export function sortResortsByName(resorts: Resort[], direction?: ResortNameSortDirection): Resort[];
