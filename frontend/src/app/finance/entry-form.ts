import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { createOutline } from 'ionicons/icons';
import { HouseholdStore } from '../household/household-store';
import { LanguageService } from '../language/language-service';
import { CurrentSpace } from '../space/current-space';
import { Confirmation } from '../ui/confirmation';
import { SheetHeader } from '../ui/sheet-header';
import { amountToType, formatAmount, parseAmount } from './amount';
import { AmountField } from './amount-field';
import { formatMonth, today } from './calendar';
import { categoryName, EntryKind } from './category';
import { CategoryPicker } from './category-picker';
import { CategoryStore } from './category-store';
import { CategorySuggester } from './category-suggester';
import { CounterpartyField } from './counterparty-field';
import { DateField } from './date-field';
import { DayCalendar } from './day-calendar';
import { Entry, EntryDetails } from './entry';
import { EntryStore } from './entry-store';
import { FormSaving } from './form-saving';
import { keepFirst } from './keep-first';
import { SelectedPeriod } from './selected-period';
import { SharedAccountStore } from './shared-account-store';
import { SplitDraft } from './split-draft';
import { SplitFields } from './split-fields';
import { UsualSplitStore } from './usual-split-store';

@Component({
  imports: [
    AmountField,
    CategoryPicker,
    Confirmation,
    CounterpartyField,
    DateField,
    DayCalendar,
    IonIcon,
    SheetHeader,
    SplitFields,
    TranslocoDirective,
  ],
  selector: 'pl-entry-form',
  templateUrl: './entry-form.html',
  styleUrl: './entry-form.scss',
  providers: [FormSaving],
  host: { class: 'ion-content-scroll-host', '[class.income]': "kind() === 'INCOME'" },
})
export class EntryForm {
  readonly startKind = input<EntryKind>('EXPENSE');
  /** The entry to change. Without one, the form adds an entry. */
  readonly entry = input<Entry>();

  private readonly locale = inject(LanguageService).locale;
  protected readonly kinds = ['EXPENSE', 'INCOME'] as const;
  protected readonly noteIcon = createOutline;

  protected readonly kind = linkedSignal(() => this.entry()?.kind ?? this.startKind());
  protected readonly pickedCategoryId = linkedSignal(() => this.entry()?.categoryId ?? null);
  protected readonly amount = linkedSignal(() => {
    const entry = this.entry();
    return entry ? amountToType(entry.amount, untracked(this.locale)) : '';
  });
  private readonly currentSpace = inject(CurrentSpace);
  private readonly initialCurrency = this.currentSpace.defaultCurrency();
  protected readonly currency = linkedSignal(() => this.entry()?.currency ?? this.initialCurrency);
  protected readonly counterparty = linkedSignal(() => this.entry()?.counterparty ?? '');
  protected readonly suggestedCategory = computed(() => {
    if (this.pickedCategoryId()) return undefined;
    const id = this.suggester.suggest(this.kind(), this.counterparty());
    return id ? this.categories.find(id) : undefined;
  });
  protected readonly categoryId = computed(
    () => this.pickedCategoryId() ?? this.suggestedCategory()?.id ?? null,
  );
  protected readonly categoryName = categoryName;
  protected readonly date = linkedSignal(() => this.entry()?.date ?? today());
  protected readonly description = linkedSignal(() => this.entry()?.description ?? '');

  private readonly household = inject(HouseholdStore);
  protected readonly isHousehold = this.currentSpace.isHousehold();
  private readonly sharedAccount = inject(SharedAccountStore);
  protected readonly payerId = linkedSignal<string | null>(() =>
    this.entry()?.paidFromSharedAccount
      ? null
      : (this.entry()?.payerId ?? untracked(this.currentSpace.myId)),
  );
  /** Also while it is off, for an old expense that it paid. */
  protected readonly offersAccount = computed(
    () => this.sharedAccount.isOn() || !!this.entry()?.paidFromSharedAccount,
  );
  protected readonly addedBy = computed(() => {
    const id = this.entry()?.addedBy;
    return id ? this.household.nameOf(id) : undefined;
  });

  private readonly usualSplit = inject(UsualSplitStore);
  private readonly firstUsualSplit = keepFirst(this.usualSplit.resource, this.usualSplit.value);

  protected readonly choosingDate = signal(false);
  protected readonly saving = inject(FormSaving);

  private readonly store = inject(EntryStore);
  private readonly categories = inject(CategoryStore);
  private readonly suggester = inject(CategorySuggester);
  private readonly period = inject(SelectedPeriod);
  private readonly transloco = inject(TranslocoService);
  private readonly deleteButton = viewChild<ElementRef<HTMLElement>>('deleteButton');
  private readonly dateField = viewChild(DateField);
  private readonly injector = inject(Injector);
  private readonly saveId = crypto.randomUUID();

  protected readonly parsedAmount = computed(
    () => parseAmount(this.amount(), this.currency()).value,
  );
  protected readonly split = new SplitDraft({
    members: this.household.shownMembers,
    start: computed(() => this.entry()?.split ?? this.firstUsualSplit()),
    amount: this.parsedAmount,
    currency: this.currency,
    payerId: this.payerId,
    locale: this.locale,
  });
  protected readonly amountToSave = computed(() => {
    const amount = this.parsedAmount();
    return amount ? formatAmount(amount, this.currency(), this.locale()) : '';
  });
  /** What to send, or null while something is missing or wrong. */
  protected readonly details = computed<EntryDetails | null>(() => {
    const amount = this.parsedAmount();
    const categoryId = this.categoryId();
    const payerAndSplit = this.payerAndSplit();
    if (!amount || !categoryId || !payerAndSplit) return null;
    return {
      kind: this.kind(),
      amount,
      currency: this.currency(),
      date: this.date(),
      categoryId,
      counterparty: this.counterparty() || null,
      description: this.description() || null,
      ...payerAndSplit,
    };
  });
  /** Waits for the current members, because someone it does not know would lose their share. */
  private readonly payerAndSplit = computed<Pick<
    EntryDetails,
    'payerId' | 'paidFromSharedAccount' | 'split'
  > | null>(() => {
    if (!this.isHousehold) return {};
    const { members } = this.household;
    const split = this.split.details();
    if (!members.hasValue() || members.isLoading() || !split) return null;
    const payerId = this.payerId();
    return { payerId, paidFromSharedAccount: payerId === null, split };
  });

  constructor() {
    if (this.isHousehold) {
      this.household.members.reload();
      this.usualSplit.resource.reload();
      this.sharedAccount.resource.reload();
    }
  }

  protected chooseKind(kind: EntryKind): void {
    if (kind === this.kind()) return;
    this.kind.set(kind);
    this.pickedCategoryId.set(null);
  }

  protected closeCalendar(date = this.date()): void {
    this.date.set(date);
    this.choosingDate.set(false);
    afterNextRender(() => this.dateField()?.focusOther(), { injector: this.injector });
  }

  protected async save(): Promise<void> {
    const details = this.details();
    const before = this.entry();
    if (!details) return;
    await this.saving.send(async () => {
      if (!before)
        return this.describe('added', 'addedTo', await this.store.add(this.saveId, details));
      return this.describe(
        'changed',
        'movedTo',
        await this.store.update(this.urlOf(before), details),
      );
    });
  }

  protected async remove(): Promise<void> {
    const entry = this.entry()!;
    await this.saving.send(async () => {
      await this.store.remove(this.urlOf(entry));
      return this.transloco.translate(`entries.deleted.${entry.kind}`);
    }, 'errors.deleteFailed');
  }

  protected keep(): void {
    this.saving.confirming.set(false);
    afterNextRender(() => this.deleteButton()?.nativeElement.focus(), { injector: this.injector });
  }

  private urlOf({ id }: Entry): string {
    return this.currentSpace.url(`/entries/${id}`)!;
  }

  /** Names the month when the entry is not in the period on screen. */
  private describe(here: string, elsewhere: string, { kind, date }: Entry): string {
    if (this.period.includes(date)) return this.transloco.translate(`entries.${here}.${kind}`);
    const month = formatMonth(date.slice(0, 7), this.locale());
    return this.transloco.translate(`entries.${elsewhere}.${kind}`, { month });
  }
}
