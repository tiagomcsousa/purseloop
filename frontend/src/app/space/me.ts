/** Of a household and of a display name. The backend has the same limit. */
export const MAX_NAME_LENGTH = 50;

export interface Space {
  id: string;
  type: 'PERSONAL' | 'HOUSEHOLD';
  role: 'OWNER' | 'MEMBER';
  defaultCurrency: string;
  /** Only a household has names: its own, and the one its members see for this user. */
  name: string | null;
  displayName: string | null;
}

export interface Me {
  id: string;
  spaces: Space[];
}
