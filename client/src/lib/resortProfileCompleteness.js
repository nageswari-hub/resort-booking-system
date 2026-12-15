const PROFILE_FIELDS = 5;

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function getResortProfileCompleteness(resort) {
  const completeFields = [
    hasText(resort?.name),
    hasText(resort?.description),
    hasText(resort?.location) && hasText(resort?.country),
    hasText(resort?.contactPhone) || hasText(resort?.phone),
    hasText(resort?.heroImage) || (Array.isArray(resort?.gallery) && resort.gallery.some(hasText)),
  ].filter(Boolean).length;
  const percentage = Math.round((completeFields / PROFILE_FIELDS) * 100);

  return {
    percentage,
    status: percentage === 100 ? 'complete' : percentage === 0 ? 'incomplete' : 'partial',
  };
}
