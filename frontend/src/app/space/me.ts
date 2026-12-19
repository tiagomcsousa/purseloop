export interface Me {
  id: string;
  spaces: { id: string; type: 'PERSONAL' | 'GROUP'; role: 'OWNER' | 'MEMBER' }[];
}
