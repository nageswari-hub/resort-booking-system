export const MAX_COMPARISON_ITEMS = 3;

export function toggleComparisonSelection(selectedIds, id, maxItems = MAX_COMPARISON_ITEMS) {
  if (selectedIds.includes(id)) {
    return selectedIds.filter((selectedId) => selectedId !== id);
  }
  if (selectedIds.length >= maxItems) return selectedIds;
  return [...selectedIds, id];
}

export function formatComparisonValue(value) {
  if (value === null || value === undefined || (typeof value === 'string' && !value.trim())) {
    return 'Not available';
  }
  return String(value);
}
