// Calendar dates are text (2026-12-19), never moments, so a timezone cannot move them (ADR-0005).

/** The date on the user's device, which can differ from the date in UTC. */
export function today(): string {
  const now = new Date();
  return isoDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export function addDays(date: string, days: number): string {
  const result = utc(date);
  result.setUTCDate(result.getUTCDate() + days);
  return isoDate(result);
}

export function addMonths(month: string, months: number): string {
  const result = utc(`${month}-01`);
  result.setUTCMonth(result.getUTCMonth() + months);
  return isoDate(result).slice(0, 7);
}

export function formatDay(date: string, locale: string): string {
  return format(date, locale, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatMonth(month: string, locale: string): string {
  return format(`${month}-01`, locale, { month: 'long', year: 'numeric' });
}

export function formatMonthName(month: string, locale: string): string {
  return format(`${month}-01`, locale, { month: 'short' }).replace('.', '');
}

export function monthsOf(year: number): string[] {
  return Array.from({ length: 12 }, (_, index) => addMonths(`${year}-01`, index));
}

function format(date: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(utc(date));
}

function utc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
