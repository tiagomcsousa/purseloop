export const LANGUAGES = ['en', 'pt'] as const;

export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'en';

// Each language is named in itself, so users can always find their own.
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', pt: 'Português' };

/** Angular locale used to format numbers, currencies and dates in each language. */
export const LOCALES: Record<Language, string> = { en: 'en', pt: 'pt-PT' };

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language === value);
}

/** Maps a browser language tag to a supported language: any `pt-*` is `pt`, unknown ones are `en`. */
export function languageFromTag(tag: string): Language {
  const primary = tag.toLowerCase().split('-')[0];
  return isLanguage(primary) ? primary : DEFAULT_LANGUAGE;
}
