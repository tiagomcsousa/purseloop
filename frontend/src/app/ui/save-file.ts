export type SaveResult = 'shared' | 'downloaded' | 'cancelled';

/**
 * Opens the share menu on a phone, where a downloaded file is hard to find, and downloads the file elsewhere. Call it
 * directly from a click, because browsers only share after one.
 */
export async function saveFile(file: File): Promise<SaveResult> {
  const isPhone = matchMedia('(pointer: coarse)').matches;
  if (isPhone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if ((error as DOMException).name === 'AbortError') return 'cancelled';
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  // Safari still reads the address after the click.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return 'downloaded';
}
