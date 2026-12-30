import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LoadState } from '../../../ui/load-state/load-state';
import { categoryName, EntryKind } from '../category';
import { CategoryIcon } from '../category-icon/category-icon';
import { CategoryStore } from '../category-store';

@Component({
  imports: [CategoryIcon, LoadState, TranslocoDirective],
  selector: 'pl-category-picker',
  template: `
    <ng-container *transloco="let t">
      <pl-load-state [resource]="store().resource" [failure]="t('categories.loadFailed')" />
      <div class="grid" role="group" [attr.aria-label]="t('entries.category')">
        @for (category of categories(); track category.id) {
          <button
            type="button"
            [class.faded]="selected() && selected() !== category.id"
            [attr.aria-pressed]="selected() === category.id"
            (click)="picked.emit(category.id)"
          >
            <pl-category-icon [category]="category" />
            {{ categoryName(category, t) }}
            @if (suggested() && selected() === category.id) {
              <span class="suggested">{{ t('entries.suggested') }}</span>
            }
          </button>
        }
      </div>
    </ng-container>
  `,
  styleUrl: './category-picker.scss',
})
export class CategoryPicker {
  readonly kind = input.required<EntryKind>();
  readonly selected = input.required<string | null>();
  /** Also when the user taps the selected category, because that confirms a suggestion. */
  readonly picked = output<string>();
  /** Says that the selected category was not picked by the user. */
  readonly suggested = input(false);
  /** Another one than that of the space, for an expense that is being shared. */
  readonly store = input(inject(CategoryStore));
  /** An entry may keep its category after that was archived. */
  readonly original = input<string>();
  protected readonly categories = computed(() => {
    const offered = this.store().ofKind(this.kind());
    const original = this.store().find(this.original() ?? '');
    const isHidden = original?.archived && original.kind === this.kind();
    return isHidden ? [...offered, original] : offered;
  });
  protected readonly categoryName = categoryName;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterRenderEffect(() => {
      if (!this.suggested() || !this.selected()) return;
      host.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
    });
  }
}
