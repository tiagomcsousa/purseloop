import type { CategoryIconKey } from './category-icons';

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
}

export type CategoryDetails = Pick<Category, 'name' | 'icon' | 'colour'>;

/** Pass the unprefixed `t` of the template, so the name follows the language. */
export function categoryName(category: Category, t: (key: string) => string): string {
  return category.name ?? t(`categories.starter.${category.starterKey}`);
}
