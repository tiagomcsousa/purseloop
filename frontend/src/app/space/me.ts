export interface Space {
  id: string;
  type: 'PERSONAL' | 'GROUP';
  role: 'OWNER' | 'MEMBER';
  defaultCurrency: string;
}

export interface Me {
  id: string;
  spaces: Space[];
}
