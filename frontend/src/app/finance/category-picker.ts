import { Component, computed, inject, input, model } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LoadState } from '../ui/load-state';
import { categoryName, EntryKind } from './category';
import { CategoryIcon } from './category-icon';
import { CategoryStore } from './category-store';

@Component({
  imports: [CategoryIcon, LoadState, TranslocoDirective],
  selector: 'pl-category-picker',
  template: `
    <ng-container *transloco="let t">
      <pl-load-state [resource]="store.resource" [failure]="t('categories.loadFailed')" />
      <div class="grid" role="group" [attr.aria-label]="t('entries.category')">
        @for (category of categories(); track category.id) {
          <button
            type="button"
            [class.faded]="selected() && selected() !== category.id"
            [attr.aria-pressed]="selected() === category.id"
            (click)="selected.set(category.id)"
          >
            <pl-category-icon [category]="category" />
            {{ categoryName(category, t) }}
          </button>
        }
      </div>
    </ng-container>
  `,
  styleUrl: './category-picker.scss',
})
export class CategoryPicker {
  readonly kind = input.required<EntryKind>();
  readonly selected = model.required<string | null>();
  protected readonly store = inject(CategoryStore);
  protected readonly categories = computed(() => this.store.ofKind(this.kind()));
  protected readonly categoryName = categoryName;
}
