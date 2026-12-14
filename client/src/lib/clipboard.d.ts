export function copyTextToClipboard(
  text: string,
  clipboard?: Pick<Clipboard, 'writeText'>
): Promise<void>;
