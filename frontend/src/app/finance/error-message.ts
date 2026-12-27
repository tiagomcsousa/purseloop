import { HttpErrorResponse } from '@angular/common/http';

const TRANSLATED_CODES = new Set([
  'finance.category.colour_missing',
  'finance.category.icon_missing',
  'finance.category.kind_missing',
  'finance.category.name_missing',
  'finance.category.name_too_long',
  'finance.category.not_found',
  'finance.category.other_cannot_be_archived',
  'finance.entry.amount_not_positive',
  'finance.entry.category_archived',
  'finance.entry.category_kind_mismatch',
  'finance.entry.category_missing',
  'finance.entry.counterparty_too_long',
  'finance.entry.date_missing',
  'finance.entry.date_out_of_range',
  'finance.entry.description_too_long',
  'finance.entry.kind_missing',
  'finance.entry.not_found',
  'finance.shared_account.not_settled',
  'finance.shared_account.off',
  'finance.transfer.date_out_of_range',
  'finance.transfer.not_found',
  'finance.transfer.not_member',
  'identity.household.display_name_missing',
  'identity.household.display_name_too_long',
  'identity.household.name_missing',
  'identity.household.name_too_long',
  'identity.invitation.already_member',
  'identity.invitation.cancelled',
  'identity.invitation.expired',
  'identity.invitation.not_found',
  'identity.invitation.other_household',
  'identity.invitation.used',
  'identity.space.owner_only',
  'money.amount.missing',
  'money.amount.too_large',
  'money.amount.too_many_decimals',
  'money.currency.unknown',
]);

/** The translation key for a failed request: the backend's code if we know it, or a general message. */
export function errorKey(error: unknown, general = 'errors.saveFailed'): string {
  const code = error instanceof HttpErrorResponse ? error.error?.code : undefined;
  return TRANSLATED_CODES.has(code) ? `errors.${code}` : general;
}
