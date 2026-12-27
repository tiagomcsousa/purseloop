import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable, linkedSignal, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CurrentSpace } from '../space/current-space';
import { CategoryFilter } from './category-filter';
import { Entry, EntryDetails, EntryPage, Row, rowId } from './entry';
import { errorKey } from './error-message';
import { reloadAfterChanges } from './reload-after-changes';
import { SelectedPeriod } from './selected-period';

interface LaterPages extends EntryPage {
  loading: boolean;
  failed: boolean;
}

/** The entries of the selected period in the space on screen, page by page, and every change to them. */
@Injectable({ providedIn: 'root' })
export class EntryStore {
  private readonly http = inject(HttpClient);
  private readonly currentSpace = inject(CurrentSpace);
  private readonly period = inject(SelectedPeriod);
  private readonly filter = inject(CategoryFilter);

  private readonly query = computed(() => {
    const categoryId = this.filter.id();
    return {
      period: this.period.value(),
      ...(categoryId && { categoryId }),
    };
  });
  private readonly url = computed(() => this.currentSpace.url('/entries'));

  readonly firstPage = httpResource<EntryPage>(() => {
    const url = this.url();
    return url ? { url, params: this.query() } : undefined;
  });
  private readonly first = computed(() =>
    this.firstPage.hasValue() ? this.firstPage.value() : undefined,
  );
  /** Starts again whenever the first page does. */
  private readonly later = linkedSignal<EntryPage | undefined, LaterPages>({
    source: this.first,
    computation: (first) => ({
      entries: [],
      transfers: [],
      shares: [],
      nextCursor: first?.nextCursor ?? null,
      loading: false,
      failed: false,
    }),
  });

  /** Entries, transfers and the user's shares, newest first. */
  readonly rows = computed(() =>
    merged<Row>(
      merged<Row>(
        [...(this.first()?.entries ?? []), ...this.later().entries],
        [...(this.first()?.transfers ?? []), ...this.later().transfers],
      ),
      [...(this.first()?.shares ?? []), ...this.later().shares],
    ),
  );
  readonly hasMore = computed(() => this.later().nextCursor !== null);
  readonly loadingMore = computed(() => this.later().loading);
  readonly loadingMoreFailed = computed(() => this.later().failed);

  private readonly changeCount = signal(0);
  /** Goes up whenever the entries may have changed, so that totals know when to load again. */
  readonly changes = this.changeCount.asReadonly();

  constructor() {
    reloadAfterChanges(this.firstPage, this.changes);
  }

  async loadMore(): Promise<void> {
    const first = this.first();
    const before = this.later();
    if (!before.nextCursor || before.loading) return;
    const params = { ...this.query(), cursor: before.nextCursor };
    this.later.set({ ...before, loading: true, failed: false });
    const page = await firstValueFrom(this.http.get<EntryPage>(this.url()!, { params })).catch(
      () => null,
    );
    // The period can change while a page is on its way.
    if (this.first() !== first) return;
    this.later.set(
      page
        ? {
            entries: [...before.entries, ...page.entries],
            transfers: [...before.transfers, ...page.transfers],
            shares: [...before.shares, ...page.shares],
            nextCursor: page.nextCursor,
            loading: false,
            failed: false,
          }
        : { ...before, failed: true },
    );
  }

  /** Send the same save ID when trying again, so that the entry is stored once. */
  async add(saveId: string, details: EntryDetails): Promise<Entry> {
    const entry = await firstValueFrom(this.http.post<Entry>(this.url()!, { saveId, ...details }));
    this.changed();
    return entry;
  }

  /** The URL has the space of the entry, because a household expense can be open in the personal space. */
  async update(url: string, details: EntryDetails): Promise<Entry> {
    const entry = await this.reloadIfGone(firstValueFrom(this.http.put<Entry>(url, details)));
    this.changed();
    return entry;
  }

  async remove(url: string): Promise<void> {
    await this.reloadIfGone(firstValueFrom(this.http.delete(url)));
    this.changed();
  }

  /** The entry may have been deleted on another device. */
  private async reloadIfGone<T>(request: Promise<T>): Promise<T> {
    try {
      return await request;
    } catch (error) {
      if (errorKey(error) === 'errors.finance.entry.not_found') this.changed();
      throw error;
    }
  }

  refresh(): void {
    this.changed();
  }

  private changed(): void {
    this.changeCount.update((count) => count + 1);
  }
}

/** Both are already in order. IDs follow the order of creation. */
function merged<T extends Row>(rows: T[], others: T[]): T[] {
  const all: T[] = [];
  let next = 0;
  for (const row of rows) {
    while (next < others.length && isNewer(others[next], row)) all.push(others[next++]);
    all.push(row);
  }
  return [...all, ...others.slice(next)];
}

function isNewer(a: Row, b: Row): boolean {
  return a.date === b.date ? rowId(a) > rowId(b) : a.date > b.date;
}
