import { Component, computed, inject, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { swapHorizontal } from 'ionicons/icons';
import { LanguageService } from '../language/language-service';
import { CurrentSpace } from '../space/current-space';
import { formatDay } from './calendar';
import { Transfer } from './settling';
import { SettlingStore } from './settling-store';

type Translate = (key: string, params?: object) => string;

/** In grey and without a sign, because a transfer is not an expense. */
@Component({
  imports: [IonIcon, TranslocoDirective],
  selector: 'pl-transfer-row',
  template: `
    <button *transloco="let t" type="button" [attr.aria-label]="label(t)" (click)="opened.emit()">
      <span class="icon"><ion-icon aria-hidden="true" [icon]="icon" /></span>
      <span class="text">
        <strong>{{ title(t) }}</strong>
        <small>{{ t('household.transfer.title') }}</small>
      </span>
      <span class="amount">{{ amount() }}</span>
    </button>
  `,
  styleUrls: ['./entry-row.scss', './transfer-row.scss'],
})
export class TransferRow {
  readonly transfer = input.required<Transfer>();
  readonly opened = output();
  private readonly store = inject(SettlingStore);
  private readonly currentSpace = inject(CurrentSpace);
  private readonly locale = inject(LanguageService).locale;
  protected readonly icon = swapHorizontal;
  protected readonly amount = computed(() => this.store.amountOf(this.transfer()));

  protected title(t: Translate): string {
    const { fromId, toId } = this.transfer();
    const me = this.currentSpace.myId();
    const names = { from: this.store.nameOf(fromId, t), to: this.store.nameOf(toId, t) };
    if (fromId === me) return t('household.transfer.youPaid', names);
    return t(`household.transfer.${toId === me ? 'paidYou' : 'paid'}`, names);
  }

  /** Outside its day, a row needs its date too. */
  protected label(t: Translate): string {
    const date = formatDay(this.transfer().date, this.locale());
    return [t('household.transfer.title'), this.title(t), this.amount(), date].join(', ');
  }
}
