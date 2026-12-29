export const householdSpace = (role: string, changes: object = {}) => ({
  id: 'household-id',
  type: 'HOUSEHOLD',
  role,
  defaultCurrency: 'EUR',
  name: 'Home',
  displayName: 'Ana',
  ...changes,
});

export const member = (userId: string, displayName: string, role = 'MEMBER') => ({
  userId,
  displayName,
  role,
});
export const BRUNO = member('bruno-id', 'Bruno');
export const CARLA = member('carla-id', 'Carla');

export const category = (
  id: string,
  starterKey: string | null,
  name: string | null = null,
  kind = 'EXPENSE',
) => ({ id, kind, starterKey, name, icon: 'DOTS', colour: 'GREY', archived: false });

/** A page of the list, empty unless the test adds something. */
export const page = (changes: object = {}) => ({
  entries: [],
  transfers: [],
  shares: [],
  nextCursor: null,
  ...changes,
});
