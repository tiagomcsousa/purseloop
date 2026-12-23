import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CurrentSpace } from '../space/current-space';
import { Category, CategoryDetails, EntryKind } from './category';

/** The categories of the current space, loaded when something first needs them. */
@Injectable({ providedIn: 'root' })
export class CategoryStore {
  private readonly http = inject(HttpClient);
  private readonly currentSpace = inject(CurrentSpace);

  readonly resource = httpResource<Category[]>(() => this.currentSpace.url('/categories'));
  readonly all = computed(() => (this.resource.hasValue() ? this.resource.value() : []));
  private readonly byId = computed(() => new Map(this.all().map((each) => [each.id, each])));

  /** The categories to offer. Archived ones are left out. */
  ofKind(kind: EntryKind): Category[] {
    return this.all().filter((category) => category.kind === kind && !category.archived);
  }

  /** Finds archived categories too, because old entries keep them. */
  find(id: string): Category | undefined {
    return this.byId().get(id);
  }

  /** Send the same save ID when trying again, so that the category is stored once. */
  async create(saveId: string, kind: EntryKind, details: CategoryDetails): Promise<Category> {
    const created = await firstValueFrom(
      this.http.post<Category>(this.url(), { saveId, kind, ...details }),
    );
    this.update((all) => {
      const other = all.findIndex((each) => each.kind === kind && each.starterKey === 'OTHER');
      const place = other < 0 ? all.length : other;
      return [...all.slice(0, place), created, ...all.slice(place)];
    });
    return created;
  }

  async change(id: string, details: CategoryDetails): Promise<Category> {
    const changed = await firstValueFrom(this.http.put<Category>(`${this.url()}/${id}`, details));
    this.replace(id, () => changed);
    return changed;
  }

  async archive(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.url()}/${id}`));
    this.replace(id, (category) => ({ ...category, archived: true }));
  }

  private url(): string {
    return this.currentSpace.url('/categories')!;
  }

  private replace(id: string, change: (category: Category) => Category): void {
    this.update((all) => all.map((each) => (each.id === id ? change(each) : each)));
  }

  private update(change: (all: Category[]) => Category[]): void {
    this.resource.update((all) => all && change(all));
  }
}
