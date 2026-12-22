import { computed, inject, Injectable, signal } from '@angular/core';
import { LanguageService } from '../language/language-service';
import { addMonths, formatMonth, today } from './calendar';

/** The period that the whole home screen shows. */
@Injectable({ providedIn: 'root' })
export class SelectedPeriod {
  private readonly locale = inject(LanguageService).locale;
  private readonly month = signal(today().slice(0, 7));

  /** As the API expects it, for example 2026-12. */
  readonly value = this.month.asReadonly();
  readonly title = computed(() => formatMonth(this.month(), this.locale()));

  step(direction: 1 | -1): void {
    this.month.update((month) => addMonths(month, direction));
  }

  includes(date: string): boolean {
    return date.startsWith(this.value());
  }
}
