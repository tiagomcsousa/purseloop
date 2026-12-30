import { Provider } from '@angular/core';
import { CurrentSpace } from '../../space/current-space';
import { Section } from '../../space/section';
import { CategoryStore } from '../categories/category-store';
import { CategorySuggester } from '../categories/category-suggester';
import { CounterpartyStore } from './counterparty-store';

/**
 * Lets a form change something of the household while the personal space is on screen. Every root service that depends
 * on the shown space and that the form uses must be in this list, or the form silently uses the personal space.
 */
export const HOUSEHOLD_SIDE: Provider[] = [
  {
    provide: Section,
    useFactory: () => {
      const section = new Section();
      section.shown.set('household');
      return section;
    },
  },
  CurrentSpace,
  CategoryStore,
  CategorySuggester,
  CounterpartyStore,
];
