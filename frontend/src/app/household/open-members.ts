import { Sheets } from '../ui/sheets';

export function openMembers(sheets: Sheets): void {
  void sheets.open('household.members', () =>
    import('./members-sheet/members-sheet').then((m) => m.MembersSheet),
  );
}
