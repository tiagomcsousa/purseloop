import { isZero, sum } from './amount';

interface TransferFields {
  fromId: string;
  toId: string;
  /** A decimal string, for example 12.50. */
  amount: string;
}

export interface TransferDetails extends TransferFields {
  currency: string;
  /** A calendar date, for example 2026-12-19. */
  date: string;
}

/** Money moved between two members. It is neither an expense nor an income. */
export interface Transfer extends TransferDetails {
  id: string;
  addedBy: string;
}

export interface Position {
  memberId: string;
  /** Below zero they still have to pay, above zero they are ahead. */
  amount: string;
}

export interface Positions {
  currency: string;
  positions: Position[];
}

/** What is left to settle in one currency. */
export interface ToSettle extends Positions {
  suggestedTransfers: TransferFields[];
}

/** Who still has to pay in one currency, and how much. */
export interface Headline {
  currency: string;
  amount: string;
  /** One of `household.settling.headline`. */
  key: 'owesYou' | 'youOwe' | 'youPay' | 'onePays' | 'manyPay';
  memberIds: string[];
}

export const isBehind = ({ amount }: Position) => amount.startsWith('-');
export const isAhead = (position: Position) => !isBehind(position) && !isZero(position.amount);

/** Nothing when everyone is settled. */
export function headlineOf({ currency, positions }: Positions, myId: string): Headline | null {
  const behind = positions.filter(isBehind);
  if (!behind.length) return null;
  const amount = sum(behind.map((each) => each.amount)).slice(1);
  const ids = behind.map(({ memberId }) => memberId);
  if (ids.length > 1) return { currency, amount, key: 'manyPay', memberIds: ids };
  // All of a single debt goes to whoever is ahead, so with one of each the transfer is clear.
  const ahead = positions.filter(isAhead);
  const receiver = ahead.length === 1 ? ahead[0].memberId : undefined;
  if (ids[0] === myId) {
    return receiver
      ? { currency, amount, key: 'youOwe', memberIds: [receiver] }
      : { currency, amount, key: 'youPay', memberIds: [] };
  }
  return { currency, amount, key: receiver === myId ? 'owesYou' : 'onePays', memberIds: ids };
}

/** As the backend will calculate them once this transfer is saved. */
export function withTransfer(
  all: Positions[],
  { fromId, toId, amount, currency }: Omit<TransferDetails, 'date'>,
): Positions[] {
  const before = all.find((each) => each.currency === currency)?.positions ?? [];
  const amountOf = (id: string) => before.find(({ memberId }) => memberId === id)?.amount ?? '0';
  const after = [
    ...before.filter(({ memberId }) => memberId !== fromId && memberId !== toId),
    { memberId: fromId, amount: sum([amountOf(fromId), amount]) },
    { memberId: toId, amount: sum([amountOf(toId), `-${amount}`]) },
  ];
  // In the same order as before, so that names are listed in the order they joined.
  const place = (id: string) => before.findIndex(({ memberId }) => memberId === id);
  after.sort((a, b) => place(a.memberId) - place(b.memberId));
  return [...all.filter((each) => each.currency !== currency), { currency, positions: after }];
}
