export type EntryKind = 'EXPENSE' | 'INCOME';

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

export type CategoryIconKey =
  | 'HOME'
  | 'RESTAURANT'
  | 'CART'
  | 'BOLT'
  | 'GAMEPAD'
  | 'MEDKIT'
  | 'BUS'
  | 'CASH'
  | 'BRIEFCASE'
  | 'GIFT'
  | 'PAW'
  | 'AIRPLANE'
  | 'BARBELL'
  | 'SCHOOL'
  | 'SHIRT'
  | 'CAR'
  | 'PHONE'
  | 'BOOK'
  | 'HEART'
  | 'DOTS';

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
