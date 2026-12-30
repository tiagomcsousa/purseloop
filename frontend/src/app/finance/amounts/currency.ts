import { linkedSignal, Signal } from '@angular/core';

const COMMON_CURRENCIES = [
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

/** The common currencies, and every one that was selected, so that the user can always go back. */
export function currencyOptions(selected: () => string[]): Signal<string[]> {
  return linkedSignal<string[], string[]>({
    source: selected,
    computation: (codes, previous) => [
      ...new Set([...(previous?.value ?? COMMON_CURRENCIES), ...codes]),
    ],
  });
}

export function currencyName(code: string, locale: string): string {
  return new Intl.DisplayNames(locale, { type: 'currency' }).of(code) ?? code;
}

export function currencySymbol(code: string): string {
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency: code,
    currencyDisplay: 'narrowSymbol',
  })
    .formatToParts(0)
    .find(({ type }) => type === 'currency')!.value;
}
