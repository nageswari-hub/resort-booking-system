const typingTags = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function shouldFocusResortSearch(event, dialogOpen = false) {
  if (event.key !== '/' || dialogOpen) return false;

  const target = event.target;
  if (!target) return true;
  if (typingTags.has(String(target.tagName || '').toUpperCase())) return false;
  if (target.isContentEditable) return false;
  if (typeof target.closest === 'function' && target.closest('[contenteditable="true"], [contenteditable=""]')) return false;
  return true;
}
