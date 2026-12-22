import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { ToastController } from '@ionic/angular';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LanguageService } from '../language/language-service';
import { SheetHeader } from '../ui/sheet-header';
import { Sheets } from '../ui/sheets';
import { formatAmount, parseAmount } from './amount';
import { AmountField } from './amount-field';
import { formatMonth, today } from './calendar';
import { categoryName, EntryKind } from './category';
import { CategoryPicker } from './category-picker';
import { CategoryStore } from './category-store';
import { CategorySuggester } from './category-suggester';
import { CounterpartyField } from './counterparty-field';
import { DEFAULT_CURRENCY } from './currency';
import { Entry, EntryDetails } from './entry';
import { EntryStore } from './entry-store';
import { errorKey } from './error-message';
import { SelectedPeriod } from './selected-period';

const FIRST_DATE = '1900-01-01';
const LAST_DATE = '2999-12-31';

@Component({
  imports: [AmountField, CategoryPicker, CounterpartyField, SheetHeader, TranslocoDirective],
  selector: 'pl-entry-form',
  templateUrl: './entry-form.html',
  styleUrl: './entry-form.scss',
  host: { class: 'ion-content-scroll-host' },
})
export class EntryForm {
  readonly startKind = input<EntryKind>('EXPENSE');

  protected readonly kinds = ['EXPENSE', 'INCOME'] as const;
  protected readonly firstDate = FIRST_DATE;
  protected readonly lastDate = LAST_DATE;

  protected readonly kind = linkedSignal(() => this.startKind());
  protected readonly pickedCategoryId = signal<string | null>(null);
  protected readonly amount = signal('');
  protected readonly currency = signal(DEFAULT_CURRENCY);
  protected readonly counterparty = signal('');
  protected readonly suggestedCategory = computed(() => {
    if (this.pickedCategoryId()) return undefined;
    const id = this.suggester.suggest(this.kind(), this.counterparty());
    return id ? this.categories.find(id) : undefined;
  });
  protected readonly categoryId = computed(
    () => this.pickedCategoryId() ?? this.suggestedCategory()?.id ?? null,
  );
  protected readonly categoryName = categoryName;
  protected readonly date = signal(today());
  protected readonly description = signal('');

  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);

  private readonly store = inject(EntryStore);
  private readonly categories = inject(CategoryStore);
  private readonly suggester = inject(CategorySuggester);
  private readonly period = inject(SelectedPeriod);
  private readonly sheets = inject(Sheets);
  private readonly toasts = inject(ToastController);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LanguageService).locale;
  private open = true;

  private readonly parsedAmount = computed(() => parseAmount(this.amount(), this.currency()).value);
  protected readonly amountToSave = computed(() => {
    const amount = this.parsedAmount();
    return amount ? formatAmount(amount, this.currency(), this.locale()) : '';
  });
  /** What to send, or null while something is missing or wrong. */
  protected readonly details = computed<EntryDetails | null>(() => {
    const amount = this.parsedAmount();
    const categoryId = this.categoryId();
    const date = this.date();
    const dateIsValid = date.length === 10 && date >= FIRST_DATE && date <= LAST_DATE;
    if (!amount || !categoryId || !dateIsValid) return null;
    return {
      kind: this.kind(),
      amount,
      currency: this.currency(),
      date,
      categoryId,
      counterparty: this.counterparty(),
      description: this.description(),
    };
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.open = false));
  }

  protected chooseKind(kind: EntryKind): void {
    if (kind === this.kind()) return;
    this.kind.set(kind);
    this.pickedCategoryId.set(null);
  }

  protected async save(): Promise<void> {
    const details = this.details();
    if (!details || this.saving()) return;
    this.saving.set(true);
    this.failure.set(null);
    try {
      const entry = await this.store.add(details);
      if (this.open) void this.sheets.close();
      void this.say(this.confirmation(entry));
    } catch (error) {
      this.failure.set(errorKey(error));
      this.saving.set(false);
      // The user may have closed the form before the answer came.
      if (!this.open) void this.say(this.transloco.translate(errorKey(error)));
    }
  }

  private confirmation({ kind, date }: Entry): string {
    if (this.period.includes(date)) return this.transloco.translate(`entries.added.${kind}`);
    const month = formatMonth(date.slice(0, 7), this.locale());
    return this.transloco.translate(`entries.addedTo.${kind}`, { month });
  }

  private async say(message: string): Promise<void> {
    const toast = await this.toasts.create({ message, duration: 2500, cssClass: 'pl-toast' });
    await toast.present();
  }
}
