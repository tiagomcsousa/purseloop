import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { CurrentSpace } from '../../space/current-space';
import { Category, CategoryDetails, EntryKind, ofHousehold } from './category';
import { OwnShare } from '../entries/entry';
import { sameName } from '../shared/name-matching';
import { reloadAfterChanges } from '../shared/reload-after-changes';

/** The categories of the shown space, loaded when something first needs them. */
@Injectable({ providedIn: 'root' })
export class CategoryStore {
  private readonly http = inject(HttpClient);
  private readonly currentSpace = inject(CurrentSpace);

  readonly resource = httpResource<Category[]>(() => this.currentSpace.url('/categories'));
  readonly all = computed(() => (this.resource.hasValue() ? this.resource.value() : []));
  private readonly byId = computed(() => new Map(this.all().map((each) => [each.id, each])));
  /** Goes up when the loaded categories may be outdated. */
  private readonly outdated = signal(0);

  constructor() {
    reloadAfterChanges(this.resource, this.outdated);
  }

  /** The categories to offer. Archived ones are left out. */
  ofKind(kind: EntryKind): Category[] {
    return this.all().filter((category) => category.kind === kind && !category.archived);
  }

  /** Finds archived categories too, because old entries keep them. */
  find(id: string): Category | undefined {
    return this.byId().get(id);
  }

  /** The one to offer in this space for a category of another one: the same built-in one, or one with the same name. */
  matching({ kind, starterKey, name }: Category): Category | undefined {
    return this.ofKind(kind).find((each) =>
      starterKey
        ? each.starterKey === starterKey
        : !!each.name && sameName(each.name) === sameName(name!),
    );
  }

  /** One that the household created is not among the user's own. */
  ofShare({ categoryId, householdCategory }: OwnShare): Category | undefined {
    return householdCategory ? ofHousehold(categoryId, householdCategory) : this.find(categoryId);
  }

  /** Send the same save ID when trying again, so that the category is stored once. */
  async create(saveId: string, kind: EntryKind, details: CategoryDetails): Promise<Category> {
    const url = this.url();
    const created = await this.send(this.http.post<Category>(url, { saveId, kind, ...details }));
    this.update(url, (all) => {
      // An earlier try may have stored it although its answer was lost.
      if (all.some(({ id }) => id === created.id)) {
        return withChanged(all, created.id, () => created);
      }
      const other = all.findIndex((each) => each.kind === kind && each.starterKey === 'OTHER');
      const place = other < 0 ? all.length : other;
      return [...all.slice(0, place), created, ...all.slice(place)];
    });
    return created;
  }

  async change(id: string, details: CategoryDetails): Promise<Category> {
    const url = this.url();
    const changed = await this.send(this.http.put<Category>(`${url}/${id}`, details));
    this.update(url, (all) => withChanged(all, id, () => changed));
    return changed;
  }

  async archive(id: string): Promise<void> {
    const url = this.url();
    await this.send(this.http.delete(`${url}/${id}`));
    this.update(url, (all) =>
      withChanged(all, id, (category) => ({ ...category, archived: true })),
    );
  }

  private url(): string {
    return this.currentSpace.url('/categories')!;
  }

  /** A change may be stored although it failed, because only its answer was lost. */
  private async send<T>(request: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(request);
    } catch (error) {
      this.markOutdated();
      throw error;
    }
  }

  private markOutdated(): void {
    this.outdated.update((count) => count + 1);
  }

  /** The user may have switched to another space before the answer came. */
  private update(url: string, change: (all: Category[]) => Category[]): void {
    if (url !== this.currentSpace.url('/categories')) return;
    if (this.resource.hasValue()) this.resource.set(change(this.resource.value()));
    else this.markOutdated();
  }
}

function withChanged(
  all: Category[],
  id: string,
  change: (category: Category) => Category,
): Category[] {
  return all.map((each) => (each.id === id ? change(each) : each));
}
