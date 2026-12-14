export async function copyTextToClipboard(text, clipboard = navigator.clipboard) {
  await clipboard.writeText(text);
}
