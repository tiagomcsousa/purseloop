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
} from '../amounts/amount';
import { SplitDetails, SplitMethod } from '../entries/entry';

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
  payerId?: Signal<string | null>;
  locale: Signal<string>;
}

/** A split while the user edits it. Everything stays text, and the backend calculates the real shares. */
export class SplitDraft {
  readonly ready = computed(() => !!this.options.start());
  readonly method = linkedSignal<SplitMethod>(() => this.options.start()?.method ?? 'EQUAL');
  /** What was in the fields after the last change of the user. */
  private readonly entered = linkedSignal<ReadonlyMap<string, string>>(() => this.startingValues());
  /** With two members, the one who gets the rest because the user typed the other. */
  private readonly restId = signal<string | null>(null);
  private lastPercentages?: ReadonlyMap<string, string>;
  /** Only what the user changed, so that members who are loaded again do not undo it. */
  private readonly toggled = signal<ReadonlySet<string>>(new Set());

  private readonly allIds = computed(() => this.options.members().map(({ userId }) => userId));
  readonly equalMemberIds = computed(() => {
    const shares = this.options.start()?.shares;
    return this.allIds().filter((id) => {
      const startsIn = !shares || shares.some(({ memberId }) => memberId === id);
      return startsIn !== this.toggled().has(id);
    });
  });

  private readonly amount = computed(() => this.options.amount?.());
  private readonly whole = computed(() => (this.method() === 'PERCENTAGE' ? '100' : this.amount()));
  /** What is in the fields, by member: amounts or percentages. */
  readonly fields = computed<ReadonlyMap<string, string>>(() => {
    const entered = this.entered();
    const restId = this.restId();
    const whole = this.whole();
    const ids = this.allIds();
    if (!restId || !whole || ids.length !== 2) return entered;
    const { value } = this.parse(entered.get(ids.find((id) => id !== restId)!) ?? '');
    if (!value) return entered;
    const left = subtract(whole, value);
    const rest = left.startsWith('-') ? '0' : left;
    const isExact = this.method() === 'EXACT';
    const shown = isExact ? withAllDecimals(rest, this.options.currency!()) : rest;
    return new Map(entered).set(restId, this.toType(shown));
  });
  private readonly parsed = computed(
    () => new Map(this.allIds().map((id) => [id, this.parse(this.fields().get(id) ?? '')])),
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
    const weights = isEqual ? new Map(this.equalMemberIds().map((id) => [id, '1'])) : this.values();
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
      const memberIds = this.equalMemberIds();
      return memberIds.length ? { method, memberIds } : null;
    }
    if (!this.whole() || this.error() || this.left()) return null;
    const values = Array.from(this.values());
    return method === 'EXACT'
      ? { method, shares: values.map(([memberId, amount]) => ({ memberId, amount })) }
      : { method, shares: values.map(([memberId, percentage]) => ({ memberId, percentage })) };
  });

  constructor(private readonly options: Options) {}

  /** Whether it differs from the split it started with. */
  isChanged(): boolean {
    const start = this.options.start();
    if (!start) return false;
    if (this.method() !== start.method) return true;
    if (start.method === 'EQUAL') return !!this.toggled().size;
    const before = this.startingValues();
    return Array.from(this.fields()).some(([id, text]) => text !== (before.get(id) ?? ''));
  }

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
    if (this.method() === 'PERCENTAGE') this.lastPercentages = this.fields();
    this.method.set(method);
    this.restId.set(null);
    this.entered.set(values);
  }

  type(id: string, text: string): void {
    const others = this.allIds().filter((each) => each !== id);
    this.entered.set(new Map(this.fields()).set(id, text));
    this.restId.set(others.length === 1 ? others[0] : null);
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

  /** The last ones on screen, the ones it started with, or whole numbers as equal as possible. */
  private percentages(): ReadonlyMap<string, string> {
    if (this.lastPercentages) return this.lastPercentages;
    if (this.options.start()?.method === 'PERCENTAGE') return this.startingValues();
    const ids = this.equalMemberIds();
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
