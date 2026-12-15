export const MAX_COMPARISON_ITEMS: number;

export interface ComparisonRow {
  label: string;
  value: string | number | null | undefined;
}

export function toggleComparisonSelection(
  selectedIds: string[],
  id: string,
  maxItems?: number
): string[];

export function formatComparisonValue(value: string | number | null | undefined): string;
