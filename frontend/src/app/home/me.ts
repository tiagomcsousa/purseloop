export interface Space {
  id: string;
  type: 'PERSONAL' | 'GROUP';
  role: 'OWNER' | 'MEMBER';
}

export interface Me {
  id: string;
  spaces: Space[];
}
