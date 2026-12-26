/** Phones have a share menu that people know. Elsewhere a link is easier to paste. */
export const sharesFromMenu = (): boolean =>
  matchMedia('(pointer: coarse)').matches && !!navigator.share;

/**
 * Opens the share menu on a phone, and copies the link elsewhere. Call it directly from a click, because browsers only
 * allow both after one. Fails if the browser refuses.
 */
export async function shareLink(url: string, text: string): Promise<'shared' | 'copied'> {
  if (sharesFromMenu()) {
    try {
      await navigator.share({ url, text });
    } catch (error) {
      if ((error as DOMException).name !== 'AbortError') throw error;
    }
    return 'shared';
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}
