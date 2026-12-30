import { Component, computed, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { home } from 'ionicons/icons';
import { Category } from '../category';
import { CATEGORY_ICONS } from '../icon-catalogue';

@Component({
  imports: [IonIcon],
  selector: 'pl-category-icon',
  template: `
    <ion-icon aria-hidden="true" [icon]="icon()" />
    @if (household() || category().ofHousehold) {
      <span class="mark"><ion-icon aria-hidden="true" [icon]="householdIcon" /></span>
    }
  `,
  styleUrl: './category-icon.scss',
  host: { '[style.background]': 'background()' },
})
export class CategoryIcon {
  readonly category = input.required<Pick<Category, 'icon' | 'colour' | 'ofHousehold'>>();
  /** Marks something of the household. Its text for screen readers belongs to what is around it. */
  readonly household = input(false);
  protected readonly householdIcon = home;
  protected readonly icon = computed(() => CATEGORY_ICONS[this.category().icon]);
  protected readonly background = computed(
    () => `var(--pl-category-${this.category().colour.toLowerCase()})`,
  );
}
