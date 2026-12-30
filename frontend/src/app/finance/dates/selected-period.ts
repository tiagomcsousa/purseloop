import { computed, inject, Injectable, linkedSignal } from '@angular/core';
import { LanguageService } from '../../language/language-service';
import { formatMonth } from './calendar';
import { CurrentDate } from './current-date';

/** The period that the whole home screen shows: a month or a year. */
@Injectable({ providedIn: 'root' })
export class SelectedPeriod {
  private readonly locale = inject(LanguageService).locale;
  private readonly currentDate = inject(CurrentDate).value;
  private readonly currentMonth = computed(() => this.currentDate().slice(0, 7));
  /** Follows the current month until the user chooses another period. */
  private readonly chosen = linkedSignal<string, string>({
    source: this.currentMonth,
    computation: (current, previous) =>
      previous && previous.value !== previous.source ? previous.value : current,
  });

  /** As the API expects it, for example 2026-12 or 2026. */
  readonly value = this.chosen.asReadonly();
  readonly isYear = computed(() => this.value().length === 4);
  readonly title = computed(() =>
    this.isYear() ? this.value() : formatMonth(this.value(), this.locale()),
  );

  choose(period: string): void {
    this.chosen.set(period);
  }

  includes(date: string): boolean {
    return date.startsWith(this.value());
  }
}
