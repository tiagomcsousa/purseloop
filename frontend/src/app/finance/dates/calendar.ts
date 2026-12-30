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

/** Names the year only when it is not this one. */
export function formatShortDay(date: string, locale: string): string {
  const isThisYear = date.slice(0, 4) === today().slice(0, 4);
  return format(date, locale, {
    day: 'numeric',
    month: 'short',
    ...(!isThisYear && { year: 'numeric' }),
  });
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

/** The six weeks, from Monday, that show the whole month. */
export function weeksOf(month: string): string[][] {
  const first = `${month}-01`;
  const monday = addDays(first, -daysSinceMonday(first));
  return Array.from({ length: 6 }, (_, week) => weekFrom(addDays(monday, week * 7)));
}

/** From 0 for Monday to 6 for Sunday. */
export function daysSinceMonday(date: string): number {
  return (utc(date).getUTCDay() + 6) % 7;
}

/** Keeps the day, or takes the last one of a shorter month. */
export function moveToMonth(date: string, month: string): string {
  const lastDay = addDays(`${addMonths(month, 1)}-01`, -1);
  const sameDay = month + date.slice(7);
  return sameDay < lastDay ? sameDay : lastDay;
}

export function weekdayNames(locale: string, weekday: 'long' | 'short'): string[] {
  const monday = '2024-01-01';
  return weekFrom(monday).map((date) => format(date, locale, { weekday }).replace('.', ''));
}

function weekFrom(monday: string): string[] {
  return Array.from({ length: 7 }, (_, day) => addDays(monday, day));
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
