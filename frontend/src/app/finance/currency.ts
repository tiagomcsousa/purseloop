export const DEFAULT_CURRENCY = 'EUR';

export const CURRENCIES = [
  'EUR',
  'GBP',
  'USD',
  'CHF',
  'BRL',
  'DKK',
  'NOK',
  'SEK',
  'PLN',
  'CZK',
  'JPY',
];

export function currencyName(code: string, locale: string): string {
  return new Intl.DisplayNames(locale, { type: 'currency' }).of(code) ?? code;
}
