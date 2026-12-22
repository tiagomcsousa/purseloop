import { Component, inject } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LoadState } from '../ui/load-state';
import { SheetHeader } from '../ui/sheet-header';
import { categoryName } from './category';
import { CategoryIcon } from './category-icon';
import { CategoryStore } from './category-store';

@Component({
  imports: [CategoryIcon, LoadState, SheetHeader, TranslocoDirective],
  selector: 'pl-categories-sheet',
  templateUrl: './categories-sheet.html',
  styleUrl: './categories-sheet.scss',
  host: { class: 'ion-content-scroll-host' },
})
export class CategoriesSheet {
  protected readonly store = inject(CategoryStore);
  protected readonly kinds = ['EXPENSE', 'INCOME'] as const;
  protected readonly categoryName = categoryName;
}
