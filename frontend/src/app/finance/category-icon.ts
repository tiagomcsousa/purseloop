import { Component, computed, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { Category } from './category';
import { CATEGORY_ICONS } from './category-icons';

@Component({
  imports: [IonIcon],
  selector: 'pl-category-icon',
  template: `<ion-icon aria-hidden="true" [icon]="icon()" />`,
  styleUrl: './category-icon.scss',
  host: { '[style.background]': 'background()' },
})
export class CategoryIcon {
  readonly category = input.required<Pick<Category, 'icon' | 'colour'>>();
  protected readonly icon = computed(() => CATEGORY_ICONS[this.category().icon]);
  protected readonly background = computed(
    () => `var(--pl-category-${this.category().colour.toLowerCase()})`,
  );
}
