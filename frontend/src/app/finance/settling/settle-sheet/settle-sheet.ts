import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { arrowForward, card } from 'ionicons/icons';
import { HouseholdStore } from '../../../household/household-store';
import { LanguageService } from '../../../language/language-service';
import { CurrentSpace } from '../../../space/current-space';
import { Avatar } from '../../../ui/avatar/avatar';
import { Confirmation } from '../../../ui/confirmation/confirmation';
import { LoadState } from '../../../ui/load-state/load-state';
import { SaveButton } from '../../../ui/save-button/save-button';
import { SheetHeader } from '../../../ui/sheet-header/sheet-header';
import { amountToType, parseAmount } from '../../amounts/amount';
import { AmountField } from '../../amounts/amount-field/amount-field';
import { formatMonth, today } from '../../dates/calendar';
import { DateField } from '../../dates/date-field/date-field';
import { DayCalendar } from '../../dates/day-calendar/day-calendar';
import { FormSaving } from '../../shared/form-saving';
import { keepFirst } from '../../shared/keep-first';
import { MemberPicker } from '../../splits/member-picker/member-picker';
import { SelectedPeriod } from '../../dates/selected-period';
import { Transfer, TransferDetails, withTransfer } from '../settling';
import { SettlingStore } from '../settling-store';
import { SharedAccountStore } from '../../shared/shared-account-store';

type Suggestion = Omit<TransferDetails, 'date'>;

@Component({
  imports: [
    AmountField,
    Avatar,
    Confirmation,
    DateField,
    DayCalendar,
    IonIcon,
    LoadState,
    MemberPicker,
    SaveButton,
    SheetHeader,
    TranslocoDirective,
  ],
  selector: 'pl-settle-sheet',
  templateUrl: './settle-sheet.html',
  styleUrls: ['../../entries/entry-form/entry-form.scss', './settle-sheet.scss'],
  providers: [FormSaving],
  host: { class: 'ion-content-scroll-host' },
})
export class SettleSheet implements OnInit {
  /** The transfer to change. Without one, the sheet records a new one. */
  readonly transfer = input<Transfer>();

  protected readonly store = inject(SettlingStore);
  protected readonly household = inject(HouseholdStore);
  protected readonly sharedAccount = inject(SharedAccountStore);
  protected readonly saving = inject(FormSaving);
  private readonly period = inject(SelectedPeriod);
  private readonly locale = inject(LanguageService).locale;
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly deleteButton = viewChild<ElementRef<HTMLElement>>('deleteButton');
  private readonly dateField = viewChild(DateField);
  private readonly saveId = crypto.randomUUID();
  private readonly myId = inject(CurrentSpace).myId();
  private readonly defaultCurrency = inject(CurrentSpace).defaultCurrency();
  protected readonly arrowIcon = arrowForward;
  protected readonly accountIcon = card;
  /** Also while it is off, for an old transfer that used it. */
  protected readonly offersAccount = computed(() => {
    const before = this.transfer();
    return this.sharedAccount.isOn() || before?.fromId === null || before?.toId === null;
  });

  /** From when the sheet opened, so that nothing moves under the user or is counted twice. */
  private readonly atStart = keepFirst(this.store.resource, this.store.value);
  protected readonly ready = computed(() => !!this.transfer() || !!this.atStart());
  /** The user's own come first. */
  protected readonly suggested = computed<Suggestion[]>(() =>
    (this.atStart() ?? [])
      .flatMap(({ currency, suggestedTransfers }) =>
        suggestedTransfers.map((each) => ({ ...each, currency })),
      )
      .sort((a, b) => Number(this.isMine(b)) - Number(this.isMine(a))),
  );
  private readonly start = computed<Suggestion>(
    () =>
      this.transfer() ??
      this.suggested().at(0) ?? {
        fromId: this.myId,
        toId: untracked(() => this.someoneBut(this.myId)),
        amount: '',
        currency: this.defaultCurrency,
      },
  );

  protected readonly fromId = linkedSignal(() => this.start().fromId);
  protected readonly toId = linkedSignal(() => this.start().toId);
  protected readonly usesAccount = computed(() => this.fromId() === null || this.toId() === null);
  protected readonly currency = linkedSignal(() => this.start().currency);
  protected readonly amount = linkedSignal(() =>
    amountToType(this.start().amount, untracked(this.locale)),
  );
  private readonly startDate = linkedSignal(() => this.transfer()?.date ?? today());
  protected readonly date = linkedSignal(() => this.startDate());
  protected readonly choosingDate = signal(false);

  private readonly parsedAmount = computed(() => parseAmount(this.amount(), this.currency()).value);
  protected readonly amountToSave = computed(() => {
    const amount = this.parsedAmount();
    return amount ? this.store.amountOf({ amount, currency: this.currency() }) : '';
  });
  /** What to send, or null while something is missing or wrong. */
  protected readonly details = computed<TransferDetails | null>(() => {
    const amount = this.parsedAmount();
    const [fromId, toId] = [this.fromId(), this.toId()];
    if (!this.ready() || !amount || fromId === '' || toId === '' || fromId === toId) return null;
    return { fromId, toId, amount, currency: this.currency(), date: this.date() };
  });
  /** What is left once this is saved, or null while that is not known. */
  protected readonly after = computed(() => {
    const now = this.atStart();
    const details = this.details();
    if (!now || !details) return null;
    const before = this.transfer();
    const without = before
      ? withTransfer(now, { ...before, fromId: before.toId, toId: before.fromId })
      : now;
    return this.store.headlines(withTransfer(without, details));
  });
  protected readonly addedBy = computed(() => {
    const id = this.transfer()?.addedBy;
    return id ? this.household.nameOf(id) : undefined;
  });

  constructor() {
    this.saving.protect(
      () => this.isChanged(),
      () => (this.transfer() ? 'common.discard.changes' : 'household.transfer.discard'),
    );
    this.household.reload();
    this.sharedAccount.resource.reload();
  }

  ngOnInit(): void {
    // Another member may have just recorded what would be suggested.
    if (!this.transfer()) this.store.resource.reload();
  }

  /** Choosing another suggestion loses nothing. */
  private isChanged(): boolean {
    if (this.date() !== this.startDate()) return true;
    return ![this.start(), ...(this.transfer() ? [] : this.suggested())].some(
      (each) =>
        each.fromId === this.fromId() &&
        each.toId === this.toId() &&
        each.currency === this.currency() &&
        amountToType(each.amount, this.locale()) === this.amount(),
    );
  }

  protected use({ fromId, toId, amount, currency }: Suggestion): void {
    this.fromId.set(fromId);
    this.toId.set(toId);
    this.currency.set(currency);
    this.amount.set(amountToType(amount, this.locale()));
  }

  protected wayKey({ fromId, toId }: Suggestion): string {
    const way = toId === null ? 'toAccount' : fromId === null ? 'fromAccount' : 'fromTo';
    return `household.transfer.${way}`;
  }

  protected chooseFrom(id: string | null): void {
    if (id === this.toId()) this.toId.set(this.fromId());
    this.fromId.set(id);
  }

  protected closeCalendar(date = this.date()): void {
    this.date.set(date);
    this.choosingDate.set(false);
    afterNextRender(() => this.dateField()?.focusOther(), { injector: this.injector });
  }

  protected async save(): Promise<void> {
    const details = this.details();
    const before = this.transfer();
    if (!details) return;
    await this.saving.sendAndClose(async () => {
      if (!before) {
        await this.store.add(this.saveId, details);
        return this.describe('recorded', 'recordedIn', details.date);
      }
      await this.store.update(before.id, details);
      return this.describe('changed', 'movedTo', details.date);
    });
  }

  protected async remove(): Promise<void> {
    await this.saving.sendAndClose(async () => {
      await this.store.remove(this.transfer()!.id);
      return this.transloco.translate('household.transfer.deleted');
    }, 'errors.deleteFailed');
  }

  protected keep(): void {
    this.saving.confirming.set(false);
    afterNextRender(() => this.deleteButton()?.nativeElement.focus(), { injector: this.injector });
  }

  /** Names the month when the transfer is not in the period on screen. */
  private describe(here: string, elsewhere: string, date: string): string {
    if (this.period.includes(date)) return this.transloco.translate(`household.transfer.${here}`);
    const month = formatMonth(date.slice(0, 7), this.locale());
    return this.transloco.translate(`household.transfer.${elsewhere}`, { month });
  }

  /** What the user does: paying, adding to the shared account or taking out of it. */
  private isMine({ fromId, toId }: Suggestion): boolean {
    return (fromId ?? toId) === this.myId;
  }

  /** Someone who lives alone can only add to the shared account. */
  private someoneBut(id: string): string | null {
    const other = this.household.shownMembers().find(({ userId }) => userId !== id)?.userId;
    return other ?? (this.sharedAccount.isOn() ? null : '');
  }
}
