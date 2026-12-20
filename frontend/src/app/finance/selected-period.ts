import { computed, inject, Injectable, linkedSignal, signal } from '@angular/core';
import { LanguageService } from '../language/language-service';
import { addMonths, formatMonth } from './calendar';
import { CurrentDate } from './current-date';

export type PeriodUnit = 'month' | 'year';

/** The period that the whole home screen shows: a month, or the year of that month. */
@Injectable({ providedIn: 'root' })
export class SelectedPeriod {
  private readonly locale = inject(LanguageService).locale;
  private readonly currentDate = inject(CurrentDate).value;
  private readonly currentMonth = computed(() => this.currentDate().slice(0, 7));
  /** Follows the current month until the user chooses another one. */
  private readonly month = linkedSignal<string, string>({
    source: this.currentMonth,
    computation: (current, previous) =>
      previous && previous.value !== previous.source ? previous.value : current,
  });
  private readonly year = computed(() => this.month().slice(0, 4));

  readonly unit = signal<PeriodUnit>('month');
  /** As the API expects it, for example 2026-12 or 2026. */
  readonly value = computed(() => (this.unit() === 'year' ? this.year() : this.month()));
  readonly title = computed(() =>
    this.unit() === 'year' ? this.year() : formatMonth(this.month(), this.locale()),
  );

  step(direction: 1 | -1): void {
    const months = this.unit() === 'year' ? 12 : 1;
    this.month.update((month) => addMonths(month, direction * months));
  }

  includes(date: string): boolean {
    return date.startsWith(this.value());
  }
}
