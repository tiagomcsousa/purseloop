import {
  afterNextRender,
  Component,
  computed,
  createEnvironmentInjector,
  DestroyRef,
  ElementRef,
  EnvironmentInjector,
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
import { createOutline, homeOutline } from 'ionicons/icons';
import { HouseholdStore } from '../../../household/household-store';
import { LanguageService } from '../../../language/language-service';
import { CurrentSpace } from '../../../space/current-space';
import { Confirmation } from '../../../ui/confirmation/confirmation';
import { changesIn } from '../../../ui/changes-in';
import { SaveButton } from '../../../ui/save-button/save-button';
import { SheetHeader } from '../../../ui/sheet-header/sheet-header';
import { amountToType, formatAmount, parseAmount } from '../../amounts/amount';
import { AmountField } from '../../amounts/amount-field/amount-field';
import { formatMonth, today } from '../../dates/calendar';
import { Category, categoryName, EntryKind } from '../../categories/category';
import { CategoryPicker } from '../../categories/category-picker/category-picker';
import { CategoryStore } from '../../categories/category-store';
import { CategorySuggester } from '../../categories/category-suggester';
import { CounterpartyField } from '../counterparty-field/counterparty-field';
import { DateField } from '../../dates/date-field/date-field';
import { DayCalendar } from '../../dates/day-calendar/day-calendar';
import { Entry, EntryDetails } from '../entry';
import { EntryStore } from '../entry-store';
import { FormSaving } from '../../shared/form-saving';
import { HOUSEHOLD_SIDE } from '../household-side';
import { keepFirst } from '../../shared/keep-first';
import { SelectedPeriod } from '../../dates/selected-period';
import { SharedAccountStore } from '../../shared/shared-account-store';
import { SplitDraft } from '../../splits/split-draft';
import { SplitFields } from '../../splits/split-fields/split-fields';
import { UsualSplitStore } from '../../splits/usual-split-store';

interface HouseholdCategories {
  categories: CategoryStore;
  suggester: CategorySuggester;
}

interface CategoryChoice {
  id: string | null;
  category: Category | undefined;
  suggested?: boolean;
}

@Component({
  imports: [
    AmountField,
    CategoryPicker,
    Confirmation,
    CounterpartyField,
    DateField,
    DayCalendar,
    IonIcon,
    SaveButton,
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
  protected readonly householdIcon = homeOutline;

  protected readonly kind = linkedSignal(() => this.entry()?.kind ?? this.startKind());
  private readonly pickedCategoryId = linkedSignal(() => this.entry()?.categoryId ?? null);
  protected readonly amount = linkedSignal(() => {
    const entry = this.entry();
    return entry ? amountToType(entry.amount, untracked(this.locale)) : '';
  });
  private readonly currentSpace = inject(CurrentSpace);
  private readonly initialCurrency = this.currentSpace.defaultCurrency();
  protected readonly currency = linkedSignal(() => this.entry()?.currency ?? this.initialCurrency);
  protected readonly counterparty = linkedSignal(() => this.entry()?.counterparty ?? '');
  private readonly choice = computed<CategoryChoice>(() => {
    const picked = this.categories.find(this.pickedCategoryId() ?? '');
    // The picked one is known before the categories are loaded.
    if (this.pickedCategoryId()) return { id: this.pickedCategoryId(), category: picked };
    return this.suggestFrom(this.categories, this.suggester);
  });
  private readonly sharedChoice = computed<CategoryChoice>(() => {
    const { categories, suggester } = this.householdCategories()!;
    const picked = this.pickedForHousehold();
    if (picked) return { id: picked, category: categories.find(picked) };
    const { category, suggested } = this.choice();
    const match = category && categories.matching(category);
    if (match && !suggested) return { id: match.id, category: match };
    const suggestion = this.suggestFrom(categories, suggester);
    if (suggestion.id || !match) return suggestion;
    return { id: match.id, category: match, suggested: true };
  });
  private readonly shownChoice = computed(() =>
    this.sharing() ? this.sharedChoice() : this.choice(),
  );
  protected readonly categoryId = computed(() => this.shownChoice().id);
  protected readonly suggestedCategory = computed(() => {
    const { category, suggested } = this.shownChoice();
    return suggested ? category : undefined;
  });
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

  private readonly householdCategories = signal<HouseholdCategories | null>(null);
  private readonly pickedForHousehold = signal<string | null>(null);
  private readonly wantsToShare = signal(false);
  protected readonly canShare = computed(
    () => !this.isHousehold && !!this.currentSpace.household() && this.kind() === 'EXPENSE',
  );
  protected readonly sharing = computed(() => this.canShare() && this.wantsToShare());
  protected readonly hasSplit = computed(() => this.isHousehold || this.sharing());

  private readonly usualSplit = inject(UsualSplitStore);
  private readonly firstUsualSplit = keepFirst(this.usualSplit.resource, this.usualSplit.value);

  protected readonly choosingDate = signal(false);
  protected readonly saving = inject(FormSaving);
  /**
   * A new expense may already be stored in the space it was sent to. Trying again in the other one would store it twice.
   */
  protected readonly spaceIsFixed = computed(
    () => this.saving.busy() || (!this.entry() && this.saving.mayBeStored()),
  );

  private readonly store = inject(EntryStore);
  private readonly categories = inject(CategoryStore);
  protected readonly shownCategories = computed(() =>
    this.sharing() ? this.householdCategories()!.categories : this.categories,
  );
  private readonly suggester = inject(CategorySuggester);
  private readonly period = inject(SelectedPeriod);
  private readonly transloco = inject(TranslocoService);
  private readonly deleteButton = viewChild<ElementRef<HTMLElement>>('deleteButton');
  private readonly dateField = viewChild(DateField);
  private readonly injector = inject(Injector);
  private readonly environment = inject(EnvironmentInjector);
  private readonly destroyRef = inject(DestroyRef);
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
  protected readonly saveLabel = computed(() => {
    if (this.sharing()) return 'entries.sharing.save';
    return this.entry() ? 'entries.save' : 'entries.addAmount';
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
    if (!this.hasSplit()) return {};
    const { members } = this.household;
    const split = this.split.details();
    if (!members.hasValue() || members.isLoading() || !split) return null;
    const payerId = this.payerId();
    return { payerId, paidFromSharedAccount: payerId === null, split };
  });

  constructor() {
    const typed = changesIn(() => [
      // Alone, it loses nothing in a new entry.
      this.entry() && this.kind(),
      this.pickedCategoryId(),
      this.pickedForHousehold(),
      this.amount(),
      this.currency(),
      this.date(),
      this.counterparty(),
      this.description(),
      this.payerId(),
      this.sharing(),
    ]);
    this.saving.protect(
      () => typed() || (this.hasSplit() && this.split.isChanged()),
      () => (this.entry() ? 'common.discard.changes' : `entries.discard.${this.kind()}`),
    );
    if (this.isHousehold) this.loadHousehold();
  }

  private loadHousehold(): void {
    this.household.reload();
    this.usualSplit.resource.reload();
    this.sharedAccount.resource.reload();
  }

  protected toggleSharing(): void {
    if (this.spaceIsFixed()) return;
    if (!this.householdCategories()) {
      const side = createEnvironmentInjector(HOUSEHOLD_SIDE, this.environment);
      this.destroyRef.onDestroy(() => side.destroy());
      this.householdCategories.set({
        categories: side.get(CategoryStore),
        suggester: side.get(CategorySuggester),
      });
      this.loadHousehold();
    }
    this.wantsToShare.update((wanted) => !wanted);
  }

  protected pickCategory(id: string): void {
    (this.sharing() ? this.pickedForHousehold : this.pickedCategoryId).set(id);
  }

  protected chooseKind(kind: EntryKind): void {
    if (kind === this.kind() || (this.sharing() && this.spaceIsFixed())) return;
    this.kind.set(kind);
    this.pickedCategoryId.set(null);
    this.pickedForHousehold.set(null);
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
    await this.saving.sendAndClose(async () => {
      if (this.sharing()) {
        const url = this.household.url('/entries')!;
        const shared = { ...details, personalEntryId: before?.id };
        return this.describe('shared', 'sharedIn', await this.store.add(url, this.saveId, shared));
      }
      if (!before) {
        const url = this.currentSpace.url('/entries')!;
        return this.describe('added', 'addedTo', await this.store.add(url, this.saveId, details));
      }
      return this.describe(
        'changed',
        'movedTo',
        await this.store.update(this.urlOf(before), details),
      );
    });
  }

  protected async remove(): Promise<void> {
    const entry = this.entry()!;
    await this.saving.sendAndClose(async () => {
      await this.store.remove(this.urlOf(entry));
      return this.transloco.translate(`entries.deleted.${entry.kind}`);
    }, 'errors.deleteFailed');
  }

  protected keep(): void {
    this.saving.confirming.set(false);
    afterNextRender(() => this.deleteButton()?.nativeElement.focus(), { injector: this.injector });
  }

  private suggestFrom(categories: CategoryStore, suggester: CategorySuggester): CategoryChoice {
    const id = suggester.suggest(this.kind(), this.counterparty());
    return { id, category: id ? categories.find(id) : undefined, suggested: !!id };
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
