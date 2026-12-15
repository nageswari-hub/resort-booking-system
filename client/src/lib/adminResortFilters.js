export function filterResortsByStatus(resorts, status = 'all') {
  if (status === 'all') return resorts;
  if (status === 'active') return resorts.filter((resort) => resort.status === 'active');
  if (status === 'maintenance') return resorts.filter((resort) => resort.status === 'maintenance');
  if (status === 'inactive') return resorts.filter((resort) => resort.status === 'archived');
  return resorts;
}
