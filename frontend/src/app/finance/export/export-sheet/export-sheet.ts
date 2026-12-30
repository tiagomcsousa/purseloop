import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { chevronBack, chevronForward, documentText, grid } from 'ionicons/icons';
import { EMPTY, expand, map, reduce } from 'rxjs';
import { HouseholdStore } from '../../../household/household-store';
import { LanguageService } from '../../../language/language-service';
import { CurrentSpace } from '../../../space/current-space';
import { LoadState } from '../../../ui/load-state/load-state';
import { saveFile } from '../../../ui/save-file';
import { SheetHeader } from '../../../ui/sheet-header/sheet-header';
import { Sheets } from '../../../ui/sheets';
import { Toasts } from '../../../ui/toasts';
import { formatAmount, sum } from '../../amounts/amount';
import { addMonths, formatMonth, formatShortDay } from '../../dates/calendar';
import { Category, categoryName, EntryKind } from '../../categories/category';
import { CategoryStore } from '../../categories/category-store';
import { csv } from '../csv';
import { CurrentDate } from '../../dates/current-date';
import { distinctNames } from '../distinct-names';
import { Entry, EntryPage, isOwnShare, merged, OwnShare } from '../../entries/entry';
import { reloadAfterChanges } from '../../shared/reload-after-changes';
import { SelectedPeriod } from '../../dates/selected-period';
import { Cell, Column, xlsx } from '../xlsx';

const LARGEST_PAGE = 500;
const KINDS = ['EXPENSE', 'INCOME'] as const;
const UNITS = ['month', 'year', 'all'] as const;
const TYPES = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
};

type Translate = (key: string, params?: object) => string;
type Exported = Entry | OwnShare;

const kindOf = (row: Exported): EntryKind => (isOwnShare(row) ? 'EXPENSE' : row.kind);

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
  private readonly household = inject(HouseholdStore);
  private readonly locale = inject(LanguageService).locale;
  private readonly sheets = inject(Sheets);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);

  protected readonly isHousehold = this.space.isHousehold;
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

  /** Without the transfers. Loaded before the click, because a phone only opens its share menu directly after one. */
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
        reduce(
          (all, page) => ({
            entries: [...all.entries, ...page.entries],
            shares: [...all.shares, ...page.shares],
          }),
          { entries: [] as Entry[], shares: [] as OwnShare[] },
        ),
        map(({ entries, shares }) => merged<Exported>(entries, shares)),
      );
    },
  });
  /** Goes up in the same moment as the entries change, so that the file never has them without their names. */
  private readonly arrivals = linkedSignal<Exported[] | undefined, number>({
    source: () => (this.entries.hasValue() ? this.entries.value() : undefined),
    computation: (entries, previous) => (previous?.value ?? 0) + (entries ? 1 : 0),
  });
  /** After the entries, because a household's can have someone who has just joined, or a new category. */
  private readonly upToDate = this.isHousehold()
    ? [this.household.members, this.household.formerMembers, this.categories.resource].map(
        (resource) => reloadAfterChanges(resource, this.arrivals),
      )
    : [];
  protected readonly ready = computed(
    () =>
      this.entries.hasValue() &&
      this.categories.resource.hasValue() &&
      (!this.isHousehold() ||
        (this.household.members.hasValue() && this.household.formerMembers.hasValue())) &&
      this.upToDate.every((isUpToDate) => isUpToDate()),
  );
  protected readonly pending = computed(() => {
    const { members, formerMembers } = this.household;
    if (!this.entries.hasValue()) return this.entries;
    const people = this.isHousehold() ? [members, formerMembers] : [];
    return people.find((resource) => !resource.hasValue()) ?? this.categories.resource;
  });
  protected readonly failure = computed(() => {
    const { members, formerMembers } = this.household;
    const isPeople = [members, formerMembers].some((resource) => resource === this.pending());
    return isPeople ? 'household.membersFailed' : 'entries.loadFailed';
  });

  protected readonly chosen = computed(() => {
    if (!this.ready()) return [];
    const kind = this.kind();
    return this.entries.value()!.filter((row) => !kind || kindOf(row) === kind);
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
        const amounts = own.filter((row) => kindOf(row) === kind).map(({ amount }) => amount);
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
      this.isHousehold() && t('home.household'),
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
    const { columns, rows } = this.isHousehold() ? this.householdTable(t) : this.personalTable(t);
    return this.format() === 'xlsx'
      ? xlsx(t('export.sheet'), columns, rows)
      : csv(
          columns.map(({ title }) => title),
          rows,
          this.locale(),
        );
  }

  private personalTable(t: Translate): { columns: Column[]; rows: Cell[][] } {
    const chosen = this.chosen();
    const hasShares = chosen.some(isOwnShare);
    const columns = [
      { title: t('entries.date'), width: 12 },
      { title: t('export.kind'), width: 10 },
      { title: t('entries.category'), width: 18 },
      { title: t('export.counterparty'), width: 26 },
      { title: t('entries.note'), width: 30 },
      { title: t('entries.amount'), width: 20 },
      { title: t('entries.currency'), width: 10 },
      ...(hasShares ? [{ title: t('export.space'), width: 12 }] : []),
    ];
    const rows = chosen.map((row): Cell[] => {
      const kind = kindOf(row);
      const space = isOwnShare(row) ? 'home.household' : 'home.personal';
      return [
        { date: row.date },
        { text: t(`entries.kind.${kind}`) },
        { text: this.categoryOf(row, t) },
        { text: row.counterparty ?? '' },
        { text: row.description ?? '' },
        // Negative, so that the sum of the column is the balance.
        { amount: kind === 'EXPENSE' ? `-${row.amount}` : row.amount },
        { text: row.currency },
        ...(hasShares ? [{ text: t(space) }] : []),
      ];
    });
    return { columns, rows };
  }

  /** A household has no incomes, so its amounts are positive, like in its summary. */
  private householdTable(t: Translate): { columns: Column[]; rows: Cell[][] } {
    const expenses = this.chosen().filter((row): row is Entry => !isOwnShare(row));
    const names = this.namesIn(expenses, t);
    const amounts = expenses.map(
      ({ split }) => new Map(split?.shares.map(({ memberId, amount }) => [memberId, amount])),
    );
    const sharing = [...names.keys()].filter((id) => amounts.some((shares) => shares.has(id)));
    const columns = [
      { title: t('entries.date'), width: 12 },
      { title: t('entries.category'), width: 18 },
      { title: t('entries.counterparty.EXPENSE'), width: 26 },
      { title: t('entries.note'), width: 30 },
      { title: t('entries.amount'), width: 20 },
      { title: t('entries.currency'), width: 10 },
      { title: t('household.expense.paidBy'), width: 20 },
      ...sharing.map((id) => ({
        title: t('household.split.shareOf', { name: names.get(id) }),
        width: 20,
      })),
    ];
    const rows = expenses.map((expense, index): Cell[] => {
      const { payerId, paidFromSharedAccount } = expense;
      const payer = payerId ? names.get(payerId) : '';
      return [
        { date: expense.date },
        { text: this.categoryOf(expense, t) },
        { text: expense.counterparty ?? '' },
        { text: expense.description ?? '' },
        { amount: expense.amount },
        { text: expense.currency },
        { text: (paidFromSharedAccount ? t('household.sharedAccount.title') : payer) ?? '' },
        ...sharing.map((id): Cell => {
          const amount = amounts[index].get(id);
          return amount === undefined ? { text: '' } : { amount };
        }),
      ];
    });
    return { columns, rows };
  }

  /** Current members first, in their order. The others by ID, so that each file has the same order. */
  private namesIn(expenses: Entry[], t: Translate): Map<string, string> {
    const members = this.household.shownMembers().map(({ userId }) => userId);
    const others = expenses
      .flatMap(({ payerId, split }) => [payerId, ...(split?.shares ?? []).map((s) => s.memberId)])
      .filter((id) => id !== null)
      .sort();
    return distinctNames(
      [...new Set([...members, ...others])],
      (id) => this.household.nameOf(id) || t('export.formerMember'),
      t('household.sharedAccount.title'),
    );
  }

  private categoryOf(row: Exported, t: Translate): string {
    const category: Category | undefined = isOwnShare(row)
      ? this.categories.ofShare(row)
      : this.categories.find(row.categoryId);
    return category ? categoryName(category, t) : '';
  }
}
