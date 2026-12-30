import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { chevronBack, chevronDown, chevronForward } from 'ionicons/icons';
import { LanguageService } from '../../../language/language-service';
import {
  addDays,
  addMonths,
  daysSinceMonday,
  formatDay,
  formatMonth,
  formatMonthName,
  monthsOf,
  moveToMonth,
  weekdayNames,
  weeksOf,
} from '../calendar';
import { CurrentDate } from '../current-date';

const FIRST_DATE = '1900-01-01';
const LAST_DATE = '2999-12-31';

@Component({
  imports: [IonIcon, TranslocoDirective],
  selector: 'pl-day-calendar',
  templateUrl: './day-calendar.html',
  styleUrl: './day-calendar.scss',
  host: { '(keydown.escape)': '$event.stopPropagation(); cancelled.emit()' },
})
export class DayCalendar {
  readonly date = input.required<string>();
  readonly picked = output<string>();
  readonly cancelled = output();

  private readonly locale = inject(LanguageService).locale;
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  protected readonly today = inject(CurrentDate).value;

  /** The day that the keyboard is on. Its month is the one on screen. */
  protected readonly current = linkedSignal(() => this.date());
  protected readonly choosingMonth = signal(false);
  protected readonly month = computed(() => this.current().slice(0, 7));
  protected readonly year = computed(() => this.current().slice(0, 4));
  protected readonly title = computed(() => formatMonth(this.month(), this.locale()));
  protected readonly weekdays = computed(() => {
    const names = weekdayNames(this.locale(), 'long');
    return weekdayNames(this.locale(), 'short').map((short, day) => ({ short, long: names[day] }));
  });
  protected readonly weeks = computed(() =>
    weeksOf(this.month()).map((week) =>
      week.map((date) => ({
        date,
        number: Number(date.slice(8)),
        label: `${formatDay(date, this.locale())} ${date.slice(0, 4)}`,
        isOutside: !date.startsWith(this.month()),
        isAllowed: isAllowed(date),
      })),
    ),
  );
  protected readonly months = computed(() =>
    monthsOf(Number(this.year())).map((value) => ({
      value,
      name: formatMonthName(value, this.locale()),
      label: formatMonth(value, this.locale()),
    })),
  );
  private readonly step = computed(() => (this.choosingMonth() ? 12 : 1));
  protected readonly previous = computed(() => this.monthsAway(-this.step()));
  protected readonly next = computed(() => this.monthsAway(this.step()));

  protected readonly backIcon = chevronBack;
  protected readonly forwardIcon = chevronForward;
  protected readonly openIcon = chevronDown;

  constructor() {
    this.focusCurrent();
  }

  protected showMonth(month: string): void {
    this.current.set(moveToMonth(this.current(), month));
    this.choosingMonth.set(false);
    this.focusCurrent();
  }

  protected onKey(event: KeyboardEvent): void {
    const target = this.dayFor(event);
    if (!target) return;
    event.preventDefault();
    if (!isAllowed(target)) return;
    this.current.set(target);
    this.focusCurrent();
  }

  private dayFor({ key, shiftKey }: KeyboardEvent): string | undefined {
    const day = this.current();
    const weekday = daysSinceMonday(day);
    switch (key) {
      case 'ArrowLeft':
        return addDays(day, -1);
      case 'ArrowRight':
        return addDays(day, 1);
      case 'ArrowUp':
        return addDays(day, -7);
      case 'ArrowDown':
        return addDays(day, 7);
      case 'Home':
        return addDays(day, -weekday);
      case 'End':
        return addDays(day, 6 - weekday);
      case 'PageUp':
        return this.monthsAway(shiftKey ? -12 : -1);
      case 'PageDown':
        return this.monthsAway(shiftKey ? 12 : 1);
      default:
        return undefined;
    }
  }

  /** The same day in another month, or undefined when no entry can have that date. */
  private monthsAway(months: number): string | undefined {
    const date = moveToMonth(this.current(), addMonths(this.month(), months));
    return isAllowed(date) ? date : undefined;
  }

  private focusCurrent(): void {
    afterNextRender(
      () => this.host.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')?.focus(),
      { injector: this.injector },
    );
  }
}

function isAllowed(date: string): boolean {
  return date >= FIRST_DATE && date <= LAST_DATE;
}
