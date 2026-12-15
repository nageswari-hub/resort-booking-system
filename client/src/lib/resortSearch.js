export function filterResortsByName(resorts, query) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return resorts;
  return resorts.filter((resort) =>
    resort.name.toLocaleLowerCase().includes(normalizedQuery)
  );
}

export function shouldClearResortSearchOnEscape(key, query) {
  return key === 'Escape' && query.length > 0;
}
