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

/** Intl formats a decimal string exactly. Only its types ask for a number. */
export function formatAmount(value: string, currency: string, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    // Not narrowSymbol, which is "kr" for three currencies.
    currencyDisplay: 'symbol',
  }).format(value as unknown as number);
}

function decimalsOf(currency: string): number {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits!;
}
