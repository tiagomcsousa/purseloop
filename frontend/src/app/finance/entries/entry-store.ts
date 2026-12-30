import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable, linkedSignal, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { CurrentSpace } from '../../space/current-space';
import { CategoryFilter } from '../categories/category-filter';
import { Entry, EntryDetails, EntryPage, merged, NewEntry, Row } from './entry';
import { reloadAfterChanges } from '../shared/reload-after-changes';
import { SelectedPeriod } from '../dates/selected-period';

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

  /**
   * Send the same save ID when trying again, so that the entry is stored once. The URL has its space, because a personal
   * expense can be shared with the household.
   */
  add(url: string, saveId: string, details: NewEntry): Promise<Entry> {
    return this.send(this.http.post<Entry>(url, { saveId, ...details }));
  }

  /** The URL has the space of the entry, because a household expense can be open in the personal space. */
  update(url: string, details: EntryDetails): Promise<Entry> {
    return this.send(this.http.put<Entry>(url, details));
  }

  async remove(url: string): Promise<void> {
    await this.send(this.http.delete(url));
  }

  /** For every change to an entry or a transfer. */
  async send<T>(request: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(request);
    } finally {
      // Also after a failure: it may have been stored, or someone else may have deleted or locked it.
      this.refresh();
    }
  }

  refresh(): void {
    this.changeCount.update((count) => count + 1);
  }
}
