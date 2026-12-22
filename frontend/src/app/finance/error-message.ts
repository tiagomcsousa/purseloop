import { HttpErrorResponse } from '@angular/common/http';

const TRANSLATED_CODES = new Set([
  'finance.category.not_found',
  'finance.entry.amount_not_positive',
  'finance.entry.category_kind_mismatch',
  'finance.entry.category_missing',
  'finance.entry.counterparty_too_long',
  'finance.entry.date_missing',
  'finance.entry.date_out_of_range',
  'finance.entry.description_too_long',
  'finance.entry.kind_missing',
  'money.amount.missing',
  'money.amount.too_large',
  'money.amount.too_many_decimals',
  'money.currency.unknown',
]);

/** The translation key for a failed save: the backend's code if we know it, or a general message. */
export function errorKey(error: unknown): string {
  const code = error instanceof HttpErrorResponse ? error.error?.code : undefined;
  return TRANSLATED_CODES.has(code) ? `errors.${code}` : 'errors.saveFailed';
}
