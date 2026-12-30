import type { CategoryIconKey } from './icon-catalogue';

export type EntryKind = 'EXPENSE' | 'INCOME';

/** Neighbours in this order can be told apart by colour-blind users. */
export const CATEGORY_COLOURS = [
  'BLUE',
  'ORANGE',
  'AQUA',
  'YELLOW',
  'MAGENTA',
  'GREEN',
  'VIOLET',
  'RED',
  'GREY',
] as const;

export type CategoryColour = (typeof CATEGORY_COLOURS)[number];

export interface Category {
  id: string;
  kind: EntryKind;
  /** Missing on the categories a user creates. */
  starterKey: string | null;
  /** Missing on a starter category until the user renames it. */
  name: string | null;
  icon: CategoryIconKey;
  colour: CategoryColour;
  archived: boolean;
  /** Only in the personal space, where it is never offered. */
  ofHousehold?: true;
}

/** How to show a category that the household created, which is not among the user's own. */
export type HouseholdCategory = Pick<Category, 'icon' | 'colour'> & { name: string };

export function ofHousehold(id: string, category: HouseholdCategory): Category {
  return { ...category, id, kind: 'EXPENSE', starterKey: null, archived: true, ofHousehold: true };
}

export type CategoryDetails = Pick<Category, 'name' | 'icon' | 'colour'>;

/** Pass the unprefixed `t` of the template, so the name follows the language. */
export function categoryName(category: Category, t: (key: string) => string): string {
  return category.name ?? t(`categories.starter.${category.starterKey}`);
}
