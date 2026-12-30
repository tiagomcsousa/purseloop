import { Component, computed, ElementRef, inject, model, output, viewChild } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { calendarOutline } from 'ionicons/icons';
import { LanguageService } from '../../../language/language-service';
import { addDays, formatShortDay } from '../calendar';
import { CurrentDate } from '../current-date';

/** Today, yesterday, or another day, for which the parent opens a calendar. */
@Component({
  imports: [IonIcon, TranslocoDirective],
  selector: 'pl-date-field',
  template: `
    <div *transloco="let t; prefix: 'entries'" role="group" [attr.aria-label]="t('date')">
      <button type="button" [attr.aria-pressed]="date() === today()" (click)="date.set(today())">
        {{ t('today') }}
      </button>
      <button
        type="button"
        [attr.aria-pressed]="date() === yesterday()"
        (click)="date.set(yesterday())"
      >
        {{ t('yesterday') }}
      </button>
      <button
        #other
        type="button"
        aria-haspopup="dialog"
        [attr.aria-label]="t('otherDay') + (otherDay() ? ', ' + otherDay() : '')"
        [attr.aria-pressed]="!!otherDay()"
        (click)="otherChosen.emit()"
      >
        <ion-icon aria-hidden="true" [icon]="icon" />
        {{ otherDay() || t('other') }}
      </button>
    </div>
  `,
  styleUrl: './date-field.scss',
})
export class DateField {
  readonly date = model.required<string>();
  readonly otherChosen = output();

  private readonly locale = inject(LanguageService).locale;
  private readonly other = viewChild<ElementRef<HTMLElement>>('other');
  protected readonly today = inject(CurrentDate).value;
  protected readonly yesterday = computed(() => addDays(this.today(), -1));
  protected readonly otherDay = computed(() =>
    [this.today(), this.yesterday()].includes(this.date())
      ? ''
      : formatShortDay(this.date(), this.locale()),
  );
  protected readonly icon = calendarOutline;

  focusOther(): void {
    this.other()?.nativeElement.focus();
  }
}
