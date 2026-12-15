export function formatResortLocation(location, country) {
  const city = typeof location === 'string' ? location.trim() : '';
  const countryName = typeof country === 'string' ? country.trim() : '';
  if (!city || !countryName) return 'Location unavailable';
  return `${city}, ${countryName}`;
}
