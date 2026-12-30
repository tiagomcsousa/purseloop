import { httpResource } from '@angular/common/http';
import { computed, inject, Injectable, linkedSignal } from '@angular/core';
import { CurrentSpace } from '../../space/current-space';
import { EntryKind } from '../categories/category';
import { EntryStore } from './entry-store';
import { sameName } from '../shared/name-matching';

interface KnownCounterparty {
  kind: EntryKind;
  name: string;
  /** The category last used, which may be archived by now. */
  categoryId: string;
}

/**
 * The names used before in the current space. They are loaded all at once and matched here, so nothing the user types
 * is sent (ADR-0015). If they cannot be loaded, there are simply none.
 */
@Injectable({ providedIn: 'root' })
export class CounterpartyStore {
  private readonly currentSpace = inject(CurrentSpace);
  private readonly entries = inject(EntryStore);

  private readonly resource = httpResource<KnownCounterparty[]>(() => {
    this.entries.changes();
    return this.currentSpace.url('/counterparties');
  });
  /** Kept while they load again or if that fails, so that a suggestion in an open form does not change. */
  private readonly latest = linkedSignal<
    { url: string | undefined; loaded: KnownCounterparty[] | undefined },
    KnownCounterparty[]
  >({
    source: () => ({
      url: this.currentSpace.url('/counterparties'),
      loaded: this.resource.hasValue() ? this.resource.value() : undefined,
    }),
    computation: ({ url, loaded }, previous) =>
      loaded ?? (previous?.source.url === url ? previous?.value : undefined) ?? [],
  });
  /** Most recent first, each name once, whatever its accents and case. */
  private readonly known = computed(() => {
    const byName = new Map<string, KnownCounterparty & { key: string }>();
    for (const each of this.latest()) {
      const key = sameName(each.name);
      const id = `${each.kind} ${key}`;
      if (!byName.has(id)) byName.set(id, { ...each, key });
    }
    return byName;
  });

  lastCategoryId(kind: EntryKind, name: string): string | undefined {
    return this.known().get(`${kind} ${sameName(name)}`)?.categoryId;
  }

  /** Names with a word that starts with the text. A name that is already complete is left out. */
  matching(kind: EntryKind, text: string, limit: number): string[] {
    const start = sameName(text);
    if (!start) return [];
    return [...this.known().values()]
      .filter(
        (each) => each.kind === kind && each.key !== start && ` ${each.key}`.includes(` ${start}`),
      )
      .slice(0, limit)
      .map(({ name }) => name);
  }
}
