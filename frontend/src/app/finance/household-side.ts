import { Provider } from '@angular/core';
import { CurrentSpace } from '../space/current-space';
import { Section } from '../space/section';
import { CategoryStore } from './category-store';
import { CategorySuggester } from './category-suggester';
import { CounterpartyStore } from './counterparty-store';

/**
 * Lets a form change something of the household while the personal space is on screen. Every root service that depends
 * on the shown space and that the form uses must be in this list, or the form silently uses the personal space. Not for
 * new expenses, because `EntryStore.add` uses the space on screen.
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
