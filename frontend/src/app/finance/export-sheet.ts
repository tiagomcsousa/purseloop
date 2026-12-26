import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { chevronBack, chevronForward, documentText, grid } from 'ionicons/icons';
import { EMPTY, expand, reduce } from 'rxjs';
import { LanguageService } from '../language/language-service';
import { CurrentSpace } from '../space/current-space';
import { LoadState } from '../ui/load-state';
import { saveFile } from '../ui/save-file';
import { SheetHeader } from '../ui/sheet-header';
import { Sheets } from '../ui/sheets';
import { Toasts } from '../ui/toasts';
import { formatAmount, sum } from './amount';
import { addMonths, formatMonth, formatShortDay } from './calendar';
import { categoryName, EntryKind } from './category';
import { CategoryStore } from './category-store';
import { csv } from './csv';
import { CurrentDate } from './current-date';
import { Entry, EntryPage } from './entry';
import { SelectedPeriod } from './selected-period';
import { Cell, xlsx } from './xlsx';

const LARGEST_PAGE = 500;
const KINDS = ['EXPENSE', 'INCOME'] as const;
const UNITS = ['month', 'year', 'all'] as const;
const TYPES = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
};

type Translate = (key: string, params?: object) => string;

/** Chooses entries and saves them as a file, which is made here in the browser (ADR-0016). */
@Component({
  imports: [IonIcon, LoadState, SheetHeader, TranslocoDirective],
  selector: 'pl-export-sheet',
  templateUrl: './export-sheet.html',
  styleUrl: './export-sheet.scss',
  host: { class: 'ion-content-scroll-host' },
})
export class ExportSheet {
  private readonly http = inject(HttpClient);
  private readonly space = inject(CurrentSpace);
  private readonly categories = inject(CategoryStore);
  private readonly locale = inject(LanguageService).locale;
  private readonly sheets = inject(Sheets);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);

  protected readonly units = UNITS;
  protected readonly kinds = KINDS;
  protected readonly backIcon = chevronBack;
  protected readonly forwardIcon = chevronForward;
  protected readonly excelIcon = grid;
  protected readonly csvIcon = documentText;

  private readonly start = inject(SelectedPeriod).value();
  protected readonly unit = signal<(typeof UNITS)[number]>(
    this.start.length === 4 ? 'year' : 'month',
  );
  private readonly month = signal(
    this.start.length === 4 ? this.start + inject(CurrentDate).value().slice(4, 7) : this.start,
  );
  protected readonly kind = signal<EntryKind | null>(null);
  protected readonly format = signal<keyof typeof TYPES>('xlsx');

  /** As the API expects it, or empty for everything. */
  private readonly period = computed(
    () => ({ month: this.month(), year: this.month().slice(0, 4), all: '' })[this.unit()],
  );
  protected readonly stepLabels = computed(() =>
    this.unit() === 'year'
      ? { back: 'period.previousYear', forward: 'period.nextYear' }
      : { back: 'entries.previousMonth', forward: 'entries.nextMonth' },
  );

  /** Loaded before the click, because a phone only opens its share menu directly after one. */
  private readonly entries = rxResource({
    params: () => {
      const url = this.space.url('/entries');
      return url ? { url, period: this.period() } : undefined;
    },
    stream: ({ params: { url, period } }) => {
      const load = (cursor?: string) =>
        this.http.get<EntryPage>(url, {
          params: { ...(period && { period }), size: LARGEST_PAGE, ...(cursor && { cursor }) },
        });
      return load().pipe(
        expand(({ nextCursor }) => (nextCursor ? load(nextCursor) : EMPTY)),
        reduce((all, page) => [...all, ...page.entries], [] as Entry[]),
      );
    },
  });
  protected readonly ready = computed(
    () => this.entries.hasValue() && this.categories.resource.hasValue(),
  );
  protected readonly pending = computed(() =>
    this.entries.hasValue() ? this.categories.resource : this.entries,
  );

  protected readonly chosen = computed(() => {
    if (!this.ready()) return [];
    const kind = this.kind();
    return this.entries.value()!.filter((entry) => !kind || entry.kind === kind);
  });
  /** From the first entry to the last. */
  protected readonly days = computed(() => {
    const chosen = this.chosen();
    if (!chosen.length) return '';
    const last = formatShortDay(chosen[0].date, this.locale());
    const first = formatShortDay(chosen[chosen.length - 1].date, this.locale());
    return first === last ? last : `${first} – ${last}`;
  });
  /** The default currency first. Currencies are never added together (ADR-0014). */
  protected readonly totals = computed(() => {
    const main = this.space.defaultCurrency();
    const currencies = [...new Set(this.chosen().map(({ currency }) => currency))].sort(
      (a, b) => Number(b === main) - Number(a === main) || a.localeCompare(b),
    );
    return currencies.map((currency) => {
      const own = this.chosen().filter((entry) => entry.currency === currency);
      const total = (kind: EntryKind) => {
        const amounts = own.filter((entry) => entry.kind === kind).map(({ amount }) => amount);
        return formatAmount(sum(amounts), currency, this.locale());
      };
      return { currency, spent: total('EXPENSE'), earned: total('INCOME') };
    });
  });

  protected step(by: number): void {
    this.month.update((month) => addMonths(month, this.unit() === 'year' ? by * 12 : by));
  }

  protected periodName(t: Translate): string {
    if (this.unit() === 'all') return t('export.unit.all');
    if (this.unit() === 'year') return t('period.wholeYear', { year: this.period() });
    return formatMonth(this.period(), this.locale());
  }

  protected count(key: string, t: Translate): string {
    const count = this.chosen().length;
    return t(`${key}.${count === 1 ? 'one' : 'other'}`, { count });
  }

  protected fileName(t: Translate): string {
    const kind = this.kind();
    const parts = [
      'purseloop',
      this.period() || t('export.unit.all'),
      kind && t(`categories.kind.${kind}`),
    ];
    return `${parts.filter(Boolean).join('-').toLowerCase()}.${this.format()}`;
  }

  protected async save(t: Translate): Promise<void> {
    const name = this.fileName(t);
    const result = await saveFile(
      new File([this.content(t)], name, { type: TYPES[this.format()] }),
    );
    if (result === 'cancelled') return;
    if (result === 'downloaded') {
      void this.toasts.show(this.transloco.translate('export.saved', { name }));
    }
    await this.sheets.close();
  }

  private content(t: Translate): BlobPart {
    const columns = [
      { title: t('entries.date'), width: 12 },
      { title: t('export.kind'), width: 10 },
      { title: t('entries.category'), width: 18 },
      { title: t('export.counterparty'), width: 26 },
      { title: t('entries.note'), width: 30 },
      { title: t('entries.amount'), width: 20 },
      { title: t('entries.currency'), width: 10 },
    ];
    const rows = this.chosen().map((entry): Cell[] => {
      const category = this.categories.find(entry.categoryId);
      return [
        { date: entry.date },
        { text: t(`entries.kind.${entry.kind}`) },
        { text: category ? categoryName(category, t) : '' },
        { text: entry.counterparty ?? '' },
        { text: entry.description ?? '' },
        // Negative, so that the sum of the column is the balance.
        { amount: entry.kind === 'EXPENSE' ? `-${entry.amount}` : entry.amount },
        { text: entry.currency },
      ];
    });
    return this.format() === 'xlsx'
      ? xlsx(t('export.sheet'), columns, rows)
      : csv(
          columns.map(({ title }) => title),
          rows,
          this.locale(),
        );
  }
}
