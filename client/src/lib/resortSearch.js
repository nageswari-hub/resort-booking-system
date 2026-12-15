export function filterResortsByName(resorts, query) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return resorts;
  return resorts.filter((resort) =>
    resort.name.toLocaleLowerCase().includes(normalizedQuery)
  );
}
