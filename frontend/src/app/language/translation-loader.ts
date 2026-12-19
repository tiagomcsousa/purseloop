import { Injectable } from '@angular/core';
import { Translation, TranslocoLoader } from '@jsverse/transloco';
import { Language } from './language';

// Dynamic imports turn each file into a hashed JavaScript chunk, so the service worker
// caches translations together with the app version that uses them.
const TRANSLATIONS: Record<Language, () => Promise<{ default: Translation }>> = {
  en: () => import('../../i18n/en.json'),
  pt: () => import('../../i18n/pt.json'),
};

@Injectable({ providedIn: 'root' })
export class TranslationLoader implements TranslocoLoader {
  async getTranslation(language: string): Promise<Translation> {
    return (await TRANSLATIONS[language as Language]()).default;
  }
}
