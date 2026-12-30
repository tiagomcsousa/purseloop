/** The same for names that differ only in accents, case or extra spaces. */
export function sameName(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

/** Only letters and digits, so "McDonald's" and "mcdonalds" are the same words. */
export function wordsOf(name: string): string {
  return sameName(name)
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
