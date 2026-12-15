export function filterResortsByName(resorts, query) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return resorts;
  return resorts.filter((resort) =>
    resort.name.toLocaleLowerCase().includes(normalizedQuery)
  );
}

export function getResortSearchResultLabel(count) {
  if (count <= 0) return 'No resorts found';
  return `${count} ${count === 1 ? 'resort' : 'resorts'} found`;
}
