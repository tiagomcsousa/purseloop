import { computed, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { Translation, TranslocoService } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { DEFAULT_LANGUAGE, isLanguage, Language, languageFromTag, LOCALES } from './language';

const STORAGE_KEY = 'purseloop.language';

/**
 * The language of the UI. The choice is kept in localStorage until user settings exist in the
 * backend (see docs/deferred-decisions.md).
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);
  private readonly current = signal<Language>(DEFAULT_LANGUAGE);

  readonly language = this.current.asReadonly();
  readonly locale = computed(() => LOCALES[this.current()]);

  /** Activates the saved language, or the browser's, and loads its translations. */
  initialise(): Observable<Translation> {
    const language = this.saved() ?? languageFromTag(navigator.language);
    this.activate(language);
    return this.transloco.load(language);
  }

  /** Switches to a language the user picked and remembers it. */
  choose(language: Language): void {
    this.activate(language);
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Storage can be blocked by the browser. The choice then lasts until the next reload.
    }
  }

  private activate(language: Language): void {
    this.current.set(language);
    this.transloco.setActiveLang(language);
    this.document.documentElement.lang = LOCALES[language];
  }

  private saved(): Language | null {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return isLanguage(value) ? value : null;
    } catch {
      return null;
    }
  }
}
