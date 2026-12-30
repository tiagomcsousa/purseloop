import { isZero, sum } from '../amounts/amount';

interface TransferFields {
  /** `null` is the shared account, here and everywhere else a member can be the payer or a side. */
  fromId: string | null;
  toId: string | null;
  /** A decimal string, for example 12.50. */
  amount: string;
}

export interface TransferDetails extends TransferFields {
  currency: string;
  /** A calendar date, for example 2026-12-19. */
  date: string;
}

/** Money moved between two members, or between a member and the shared account. It is neither an expense nor an income. */
export interface Transfer extends TransferDetails {
  id: string;
  addedBy: string;
  /** Someone in it is no longer in the household, so nobody can change or delete it. */
  locked: boolean;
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

/** Who still has to pay in one currency, and how much. If nobody has to, who is ahead. */
export interface Headline {
  currency: string;
  amount: string;
  /** One of `household.settling.headline`. */
  key:
    | 'owesYou'
    | 'youOwe'
    | 'youPay'
    | 'onePays'
    | 'manyPay'
    | 'youAdd'
    | 'oneAdds'
    | 'manyAdd'
    | 'youAhead'
    | 'oneAhead'
    | 'manyAhead';
  memberIds: string[];
}

export const isBehind = ({ amount }: Position) => amount.startsWith('-');
export const isAhead = (position: Position) => !isBehind(position) && !isZero(position.amount);

/** Nothing when everyone is settled. */
export function headlineOf({ currency, positions }: Positions, myId: string): Headline | null {
  const behind = positions.filter(isBehind);
  const ahead = positions.filter(isAhead);
  const about = (
    members: Position[],
    you: Headline['key'],
    one: Headline['key'],
    many: Headline['key'],
  ) => {
    const memberIds = members.map(({ memberId }) => memberId);
    const key = memberIds.length > 1 ? many : memberIds[0] === myId ? you : one;
    const amount = sum(members.map((each) => each.amount)).replace('-', '');
    return { currency, amount, key, memberIds };
  };
  if (!behind.length) {
    return ahead.length ? about(ahead, 'youAhead', 'oneAhead', 'manyAhead') : null;
  }
  // Then only the shared account is short.
  if (!ahead.length) return about(behind, 'youAdd', 'oneAdds', 'manyAdd');
  // With one member behind and one ahead, it is clear who pays whom, unless the shared account is short too.
  const accountIsShort = sum(positions.map((each) => each.amount)).startsWith('-');
  const receiver = ahead.length === 1 && !accountIsShort ? ahead[0].memberId : undefined;
  const headline = about(behind, 'youPay', receiver === myId ? 'owesYou' : 'onePays', 'manyPay');
  return headline.key === 'youPay' && receiver
    ? { ...headline, key: 'youOwe', memberIds: [receiver] }
    : headline;
}

/** As the backend will calculate them once this transfer is saved. */
export function withTransfer(
  all: Positions[],
  { fromId, toId, amount, currency }: Omit<TransferDetails, 'date'>,
): Positions[] {
  const before = all.find((each) => each.currency === currency)?.positions ?? [];
  const amountOf = (id: string) => before.find(({ memberId }) => memberId === id)?.amount ?? '0';
  // The shared account has no position.
  const after = [
    ...before.filter(({ memberId }) => memberId !== fromId && memberId !== toId),
    ...(fromId === null ? [] : [{ memberId: fromId, amount: sum([amountOf(fromId), amount]) }]),
    ...(toId === null ? [] : [{ memberId: toId, amount: sum([amountOf(toId), `-${amount}`]) }]),
  ];
  // In the same order as before, so that names are listed in the order they joined.
  const place = (id: string) => before.findIndex(({ memberId }) => memberId === id);
  after.sort((a, b) => place(a.memberId) - place(b.memberId));
  return [...all.filter((each) => each.currency !== currency), { currency, positions: after }];
}
