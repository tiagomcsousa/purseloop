const MAX_INTEGER_DIGITS = 12;

/** Either the amount as the API expects it, or the key of the message that says what is wrong. */
export type ParsedAmount = { value: string; error?: never } | { value?: never; error: string };

const PLAIN = /^(\d*)(?:[.,](\d*))?$/;
const GROUPED_BY_POINTS = /^(\d{1,3}(?:\.\d{3})+),(\d*)$/;
const GROUPED_BY_COMMAS = /^(\d{1,3}(?:,\d{3})+)\.(\d*)$/;

/** Amounts stay text from here to the API, because JavaScript numbers would round them (ADR-0005). */
export function parseAmount(text: string, currency: string): ParsedAmount {
  const typed = text.replace(/\s/g, '');
  const match = PLAIN.exec(typed) ?? GROUPED_BY_POINTS.exec(typed) ?? GROUPED_BY_COMMAS.exec(typed);
  if (!match || !/\d/.test(typed)) return { error: 'errors.amountInvalid' };

  const whole = match[1].replace(/[.,]/g, '').replace(/^0+(?=\d)/, '') || '0';
  const decimals = match[2] ?? '';
  if (whole.length > MAX_INTEGER_DIGITS) return { error: 'errors.money.amount.too_large' };
  if (decimals.length > decimalsOf(currency)) {
    return { error: 'errors.money.amount.too_many_decimals' };
  }
  const value = decimals ? `${whole}.${decimals}` : whole;
  return /[1-9]/.test(value) ? { value } : { error: 'errors.finance.entry.amount_not_positive' };
}

/** The amount as the user would type it: exact, without a symbol. */
export function amountToType(value: string, locale: string): string {
  const separator = new Intl.NumberFormat(locale)
    .formatToParts(0.5)
    .find(({ type }) => type === 'decimal')!.value;
  return value.replace('.', separator);
}

/** Intl formats a decimal string exactly. Only its types ask for a number. */
export function formatAmount(value: string, currency: string, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    // Not narrowSymbol, which is "kr" for three currencies.
    currencyDisplay: 'symbol',
  }).format(value as unknown as number);
}

/** With a plus or a minus, except for zero. */
export function formatSigned(value: string, currency: string, locale: string): string {
  return signOf(value) + formatAmount(value.replace('-', ''), currency, locale);
}

export function signOf(value: string): '−' | '+' | '' {
  if (value.startsWith('-')) return '−';
  return /[1-9]/.test(value) ? '+' : '';
}

/** Splits a formatted amount, so that its decimals and symbol can be shown smaller. */
export function amountParts(
  value: string,
  currency: string,
  locale: string,
): { text: string; minor: boolean; isSymbol: boolean }[] {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay: 'symbol',
  })
    .formatToParts(value as unknown as number)
    .map(({ type, value: text }) => ({
      text,
      isSymbol: type === 'currency',
      minor: type === 'decimal' || type === 'fraction' || type === 'currency',
    }));
}

/** Exact, for decimal strings without a sign. */
export function subtract(from: string, value: string): string {
  const decimals = mostDecimals([from, value]);
  return unscale(scale(from, decimals) - scale(value, decimals), decimals);
}

/** Exact, for decimal strings without a sign. */
export function sum(values: string[]): string {
  const decimals = mostDecimals(values);
  return unscale(
    values.reduce((total, value) => total + scale(value, decimals), 0n),
    decimals,
  );
}

/** As the backend does it: rounded down to the currency's smallest unit, and one share also gets the rest. */
export function splitEqually(
  value: string,
  currency: string,
  count: number,
): { share: string; withRest: string } {
  const decimals = decimalsOf(currency);
  const total = scale(value, decimals);
  const share = total / BigInt(count);
  const rest = total - share * BigInt(count);
  return { share: unscale(share, decimals), withRest: unscale(share + rest, decimals) };
}

function mostDecimals(values: string[]): number {
  return values.reduce((most, value) => Math.max(most, value.split('.')[1]?.length ?? 0), 0);
}

function scale(value: string, decimals: number): bigint {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole + fraction.padEnd(decimals, '0'));
}

function unscale(value: bigint, decimals: number): string {
  const digits = String(value < 0n ? -value : value).padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals);
  const result = decimals ? `${whole}.${digits.slice(-decimals)}` : whole;
  return value < 0n ? `-${result}` : result;
}

/** Only nothing is 0%, and only everything is 100%. */
export function formatShare(share: number, locale: string): string {
  const percent = new Intl.NumberFormat(locale, { style: 'percent' });
  if (share > 0 && share < 0.01) return `<${percent.format(0.01)}`;
  if (share < 1 && share > 0.99) return `>${percent.format(0.99)}`;
  return percent.format(share);
}

function decimalsOf(currency: string): number {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits!;
}
