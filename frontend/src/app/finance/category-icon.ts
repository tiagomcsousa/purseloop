import { Component, computed, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import {
  airplane,
  barbell,
  book,
  briefcase,
  bus,
  car,
  cart,
  cash,
  ellipsisHorizontal,
  flash,
  gameController,
  gift,
  heart,
  home,
  medkit,
  paw,
  phonePortrait,
  restaurant,
  school,
  shirt,
} from 'ionicons/icons';
import { Category, CategoryIconKey } from './category';

const ICONS: Record<CategoryIconKey, string> = {
  HOME: home,
  RESTAURANT: restaurant,
  CART: cart,
  BOLT: flash,
  GAMEPAD: gameController,
  MEDKIT: medkit,
  BUS: bus,
  CASH: cash,
  BRIEFCASE: briefcase,
  GIFT: gift,
  PAW: paw,
  AIRPLANE: airplane,
  BARBELL: barbell,
  SCHOOL: school,
  SHIRT: shirt,
  CAR: car,
  PHONE: phonePortrait,
  BOOK: book,
  HEART: heart,
  DOTS: ellipsisHorizontal,
};

export const CATEGORY_ICONS = Object.keys(ICONS) as CategoryIconKey[];

@Component({
  imports: [IonIcon],
  selector: 'pl-category-icon',
  template: `<ion-icon aria-hidden="true" [icon]="icon()" />`,
  styleUrl: './category-icon.scss',
  host: { '[style.background]': 'background()' },
})
export class CategoryIcon {
  readonly category = input.required<Pick<Category, 'icon' | 'colour'>>();
  protected readonly icon = computed(() => ICONS[this.category().icon]);
  protected readonly background = computed(
    () => `var(--pl-category-${this.category().colour.toLowerCase()})`,
  );
}
