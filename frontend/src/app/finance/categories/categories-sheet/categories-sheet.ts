import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { addOutline } from 'ionicons/icons';
import { CurrentSpace } from '../../../space/current-space';
import { LoadState } from '../../../ui/load-state/load-state';
import { SheetHeader } from '../../../ui/sheet-header/sheet-header';
import { Category, categoryName, EntryKind } from '../category';
import { CategoryEditor } from '../category-editor/category-editor';
import { CategoryIcon } from '../category-icon/category-icon';
import { CategoryStore } from '../category-store';

@Component({
  imports: [CategoryEditor, CategoryIcon, IonIcon, LoadState, SheetHeader, TranslocoDirective],
  selector: 'pl-categories-sheet',
  templateUrl: './categories-sheet.html',
  styleUrl: './categories-sheet.scss',
  host: { class: 'ion-content-scroll-host' },
})
export class CategoriesSheet {
  protected readonly store = inject(CategoryStore);
  protected readonly kinds: EntryKind[] = inject(CurrentSpace).isHousehold()
    ? ['EXPENSE']
    : ['EXPENSE', 'INCOME'];
  protected readonly categoryName = categoryName;
  protected readonly newIcon = addOutline;
  protected readonly editing = signal<{ kind: EntryKind; category?: Category } | null>(null);

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly header = viewChild(SheetHeader);

  /** Returns to the grids, with the focus on one tile so that the user keeps their place. */
  protected showAll(tile: string | null): void {
    this.editing.set(null);
    afterNextRender(
      () => {
        const button = this.host.querySelector<HTMLElement>(`[data-tile="${tile}"]`);
        if (button) button.focus();
        else this.header()?.focusTitle();
      },
      { injector: this.injector },
    );
  }
}
