import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { chevronBack, chevronDown, chevronForward } from 'ionicons/icons';
import { LanguageService } from '../../../language/language-service';
import { formatMonth, formatMonthName, monthsOf } from '../calendar';
import { SelectedPeriod } from '../selected-period';

/** The selected month or year as the title of the screen or of a card on it, which opens a small calendar of months. */
@Component({
  imports: [IonIcon, NgTemplateOutlet, TranslocoDirective],
  selector: 'pl-period-picker',
  templateUrl: './period-picker.html',
  styleUrl: './period-picker.scss',
  host: {
    '(keydown.escape)': 'close()',
    '(document:click)': 'closeUnlessInside($event.target)',
    '(focusout)': '$event.relatedTarget && closeUnlessInside($event.relatedTarget)',
  },
})
export class PeriodPicker {
  readonly inCard = input(false);
  protected readonly period = inject(SelectedPeriod);
  private readonly locale = inject(LanguageService).locale;
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');

  /** The year whose months are shown, or null while the calendar is closed. */
  protected readonly year = signal<number | null>(null);
  protected readonly months = computed(() =>
    monthsOf(this.year() ?? 0).map((value) => ({
      value,
      name: formatMonthName(value, this.locale()),
      label: formatMonth(value, this.locale()),
    })),
  );
  protected readonly openIcon = chevronDown;
  protected readonly backIcon = chevronBack;
  protected readonly forwardIcon = chevronForward;

  protected toggle(): void {
    if (this.year() !== null) return this.year.set(null);
    this.year.set(Number(this.period.value().slice(0, 4)));
    afterNextRender(() => this.host.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(), {
      injector: this.injector,
    });
  }

  protected step(years: number): void {
    this.year.update((year) => year! + years);
  }

  protected choose(period: string): void {
    this.period.choose(period);
    this.close();
  }

  protected close(): void {
    if (this.year() === null) return;
    this.year.set(null);
    this.title()?.nativeElement.focus();
  }

  protected closeUnlessInside(target: EventTarget | null): void {
    if (!this.host.contains(target as Node | null)) this.year.set(null);
  }
}
