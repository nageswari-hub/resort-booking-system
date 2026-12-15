import type { Resort } from '../types';

export function filterResortsByName(resorts: Resort[], query: string): Resort[];
export function getResortSearchResultLabel(count: number): string;
export function shouldClearResortSearchOnEscape(key: string, query: string): boolean;