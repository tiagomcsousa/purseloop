import { computed, linkedSignal, Signal, signal, untracked } from '@angular/core';
import {
  amountToType,
  decimalsOf,
  isZero,
  parseDecimal,
  splitByWeight,
  subtract,
  sum,
  withAllDecimals,
} from './amount';
import { SplitDetails, SplitMethod } from './entry';

const PERCENTAGE_DECIMALS = 2;

export interface StartingSplit {
  method: SplitMethod;
  shares: { memberId: string; amount?: string; percentage: string | null }[];
}

interface Options {
  /** In the order they joined. */
  members: Signal<{ userId: string }[]>;
  /** Missing until it is loaded. */
  start: Signal<StartingSplit | undefined>;
  /** Missing while it is not valid. The usual split has none. */
  amount?: Signal<string | undefined>;
  currency?: Signal<string>;
  payerId?: Signal<string>;
  locale: Signal<string>;
}

/** A split while the user edits it. Everything stays text, and the backend calculates the real shares. */
export class SplitDraft {
  readonly ready = computed(() => !!this.options.start());
  readonly method = linkedSignal<SplitMethod>(() => this.options.start()?.method ?? 'EQUAL');
  /** What is in the fields, by member: amounts or percentages. */
  readonly typed = linkedSignal<ReadonlyMap<string, string>>(() => this.startingValues());
  /** Only what the user changed, so that members who are loaded again do not undo it. */
  private readonly toggled = signal<ReadonlySet<string>>(new Set());

  private readonly allIds = computed(() => this.options.members().map(({ userId }) => userId));
  /** Who is in an equal split. */
  readonly memberIds = computed(() => {
    const shares = this.options.start()?.shares;
    return this.allIds().filter((id) => {
      const startsIn = !shares || shares.some(({ memberId }) => memberId === id);
      return startsIn !== this.toggled().has(id);
    });
  });

  private readonly amount = computed(() => this.options.amount?.());
  private readonly whole = computed(() => (this.method() === 'PERCENTAGE' ? '100' : this.amount()));
  private readonly parsed = computed(
    () => new Map(this.allIds().map((id) => [id, this.parse(this.typed().get(id) ?? '')])),
  );
  /** The key of the message that says what is wrong with a field. */
  readonly error = computed(() => {
    if (this.method() === 'EQUAL') return undefined;
    return Array.from(this.parsed().values()).find(({ error }) => error)?.error;
  });
  /** Without the members who have nothing. */
  private readonly values = computed(
    () =>
      new Map(
        Array.from(this.parsed(), ([id, { value }]): [string, string] => [id, value ?? '0']).filter(
          ([, value]) => !isZero(value),
        ),
      ),
  );
  /** What is not assigned yet, or null when it adds up or cannot be known. Below zero is too much. */
  readonly left = computed(() => {
    const whole = this.whole();
    if (this.method() === 'EQUAL' || !whole || this.error()) return null;
    const left = subtract(whole, sum([...this.values().values()]));
    return isZero(left) ? null : left;
  });

  /** What each member would bear, for the ways of splitting where the user does not type it. */
  readonly shares = computed<ReadonlyMap<string, string>>(() => {
    const currency = this.options.currency?.();
    if (!currency || this.method() === 'EXACT') return new Map();
    const isEqual = this.method() === 'EQUAL';
    const weights = isEqual ? new Map(this.memberIds().map((id) => [id, '1'])) : this.values();
    if (!weights.size) return new Map();
    const ids = [...weights.keys()];
    const payerId = this.options.payerId?.() ?? '';
    const takesRest = weights.has(payerId) ? payerId : ids[0];
    return splitByWeight(
      this.amount() ?? '0',
      currency,
      weights,
      isEqual ? String(ids.length) : '100',
      this.left() || this.error() ? undefined : takesRest,
    );
  });

  /** What to send, or null while it does not add up. */
  readonly details = computed<SplitDetails | null>(() => {
    const method = this.method();
    if (!this.ready()) return null;
    if (method === 'EQUAL') {
      const memberIds = this.memberIds();
      return memberIds.length ? { method, memberIds } : null;
    }
    if (!this.whole() || this.error() || this.left()) return null;
    const values = Array.from(this.values());
    return method === 'EXACT'
      ? { method, shares: values.map(([memberId, amount]) => ({ memberId, amount })) }
      : { method, shares: values.map(([memberId, percentage]) => ({ memberId, percentage })) };
  });

  constructor(private readonly options: Options) {}

  toggle(id: string): void {
    this.toggled.update((all) => {
      const next = new Set(all);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  choose(method: SplitMethod): void {
    if (method === this.method()) return;
    const values = method === 'EXACT' ? this.currentAmounts() : this.percentages();
    this.method.set(method);
    this.typed.set(values);
  }

  /** With two members, the other one gets the rest. */
  type(id: string, text: string): void {
    const next = new Map(this.typed()).set(id, text);
    const others = this.allIds().filter((each) => each !== id);
    const whole = this.whole();
    const { value } = this.parse(text);
    if (others.length === 1 && whole && value) {
      const rest = subtract(whole, value);
      if (!rest.startsWith('-')) {
        const shown =
          this.method() === 'EXACT' ? withAllDecimals(rest, this.options.currency!()) : rest;
        next.set(others[0], this.toType(shown));
      }
    }
    this.typed.set(next);
  }

  private startingValues(): ReadonlyMap<string, string> {
    const { method, shares } = this.options.start() ?? { method: 'EQUAL', shares: [] };
    if (method === 'EQUAL') return new Map();
    return new Map(
      shares.map(({ memberId, amount, percentage }) => [
        memberId,
        this.toType((method === 'EXACT' ? amount : percentage) ?? ''),
      ]),
    );
  }

  /** The amounts of the split on screen, so that the user only corrects them. */
  private currentAmounts(): ReadonlyMap<string, string> {
    if (!this.amount() || this.left() || this.error()) return new Map();
    return new Map(Array.from(this.shares(), ([id, amount]) => [id, this.toType(amount)]));
  }

  /** The ones it started with, or whole numbers as equal as possible. */
  private percentages(): ReadonlyMap<string, string> {
    if (this.options.start()?.method === 'PERCENTAGE') return this.startingValues();
    const ids = this.memberIds();
    const each = Math.floor(100 / ids.length);
    return new Map(
      ids.map((id, index) => [id, String(index ? each : 100 - each * (ids.length - 1))]),
    );
  }

  private parse(text: string): ReturnType<typeof parseDecimal> {
    if (!text.trim()) return { value: '0' };
    if (this.method() !== 'PERCENTAGE') {
      return parseDecimal(text, decimalsOf(this.options.currency!()));
    }
    const { value } = parseDecimal(text, PERCENTAGE_DECIMALS);
    return value ? { value } : { error: 'household.split.percentageInvalid' };
  }

  private toType(value: string): string {
    return amountToType(value, untracked(this.options.locale));
  }
}
