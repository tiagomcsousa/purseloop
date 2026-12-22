export type EntryKind = 'EXPENSE' | 'INCOME';

export type CategoryColour =
  'BLUE' | 'ORANGE' | 'AQUA' | 'YELLOW' | 'MAGENTA' | 'GREEN' | 'VIOLET' | 'RED' | 'GREY';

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
  | 'DOTS';

export interface Category {
  id: string;
  kind: EntryKind;
  starterKey: string;
  icon: CategoryIconKey;
  colour: CategoryColour;
}

/** Pass the unprefixed `t` of the template, so the name follows the language. */
export function categoryName(category: Category, t: (key: string) => string): string {
  return t(`categories.starter.${category.starterKey}`);
}
