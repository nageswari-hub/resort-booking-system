export function sortResortsByName(resorts, direction = 'asc') {
  const multiplier = direction === 'desc' ? -1 : 1;
  return [...resorts].sort((left, right) =>
    multiplier * left.name.localeCompare(right.name, undefined, { sensitivity: 'base' })
  );
}
