import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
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
import { Sheets } from '../ui/sheets';
import { Toasts } from '../ui/toasts';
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
import { errorKey } from './error-message';
import { SelectedPeriod } from './selected-period';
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
  protected readonly payerId = linkedSignal(
    () => this.entry()?.payerId ?? untracked(this.currentSpace.myId),
  );
  protected readonly addedBy = computed(() => {
    const id = this.entry()?.addedBy;
    return id ? this.household.nameOf(id) : undefined;
  });

  private readonly usualSplit = inject(UsualSplitStore);
  private readonly firstUsualSplit = this.usualSplit.keepFirst();

  protected readonly choosingDate = signal(false);
  protected readonly confirming = signal(false);
  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);

  private readonly store = inject(EntryStore);
  private readonly categories = inject(CategoryStore);
  private readonly suggester = inject(CategorySuggester);
  private readonly period = inject(SelectedPeriod);
  private readonly sheets = inject(Sheets);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  private readonly deleteButton = viewChild<ElementRef<HTMLElement>>('deleteButton');
  private readonly dateField = viewChild(DateField);
  private readonly injector = inject(Injector);
  private open = true;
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
  private readonly payerAndSplit = computed<Pick<EntryDetails, 'payerId' | 'split'> | null>(() => {
    if (!this.isHousehold) return {};
    const { members } = this.household;
    const split = this.split.details();
    if (!members.hasValue() || members.isLoading() || !split) return null;
    return { payerId: this.payerId(), split };
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.open = false));
    if (this.isHousehold) {
      this.household.members.reload();
      this.usualSplit.resource.reload();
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
    await this.send(async () => {
      if (!before)
        return this.describe('added', 'addedTo', await this.store.add(this.saveId, details));
      return this.describe('changed', 'movedTo', await this.store.update(before.id, details));
    });
  }

  protected async remove(): Promise<void> {
    const { id, kind } = this.entry()!;
    await this.send(async () => {
      await this.store.remove(id);
      return this.transloco.translate(`entries.deleted.${kind}`);
    }, 'errors.deleteFailed');
  }

  protected keep(): void {
    this.confirming.set(false);
    afterNextRender(() => this.deleteButton()?.nativeElement.focus(), { injector: this.injector });
  }

  /** The work returns the message to show when it is done. */
  private async send(work: () => Promise<string>, generalFailure?: string): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.failure.set(null);
    try {
      const message = await work();
      if (this.open) void this.sheets.close();
      void this.toasts.show(message);
    } catch (error) {
      const failure = errorKey(error, generalFailure);
      this.failure.set(failure);
      this.saving.set(false);
      this.confirming.set(false);
      // The user may have closed the form before the answer came.
      if (!this.open) void this.toasts.show(this.transloco.translate(failure));
    }
  }

  /** Names the month when the entry is not in the period on screen. */
  private describe(here: string, elsewhere: string, { kind, date }: Entry): string {
    if (this.isHousehold || this.period.includes(date))
      return this.transloco.translate(`entries.${here}.${kind}`);
    const month = formatMonth(date.slice(0, 7), this.locale());
    return this.transloco.translate(`entries.${elsewhere}.${kind}`, { month });
  }
}
