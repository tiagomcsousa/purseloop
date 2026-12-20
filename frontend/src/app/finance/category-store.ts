import { httpResource } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { CurrentSpace } from '../space/current-space';
import { Category, EntryKind } from './category';

/** The categories of the current space, loaded when something first needs them. */
@Injectable({ providedIn: 'root' })
export class CategoryStore {
  private readonly currentSpace = inject(CurrentSpace);

  readonly resource = httpResource<Category[]>(() => this.currentSpace.url('/categories'));
  readonly all = computed(() => (this.resource.hasValue() ? this.resource.value() : []));
  private readonly byId = computed(() => new Map(this.all().map((each) => [each.id, each])));

  ofKind(kind: EntryKind): Category[] {
    return this.all().filter((category) => category.kind === kind);
  }

  find(id: string): Category | undefined {
    return this.byId().get(id);
  }
}
