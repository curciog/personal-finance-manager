import { formatDate } from '@angular/common';

// The local day, like 2026-12-24. toISOString() gives the UTC one, which at night in Brazil is
// already tomorrow.
export function today(): string {
  return formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
}

// The day before one like 2026-12-24. Counted as UTC, so the time zone plays no part.
export function yesterday(day: string): string {
  return new Date(Date.parse(day) - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// A day like 2026-12-24 as a row shows it, seen from `now`: "Hoje", "Ontem" or "qua, 13 jan".
export function shortDay(date: string, now: string, locale: string): string {
  if (date === now) {
    return 'Hoje';
  }
  const [year, month, day] = now.split('-').map(Number);
  if (date === formatDate(new Date(year, month - 1, day - 1), 'yyyy-MM-dd', 'en-US')) {
    return 'Ontem';
  }
  // Without the dots the locale puts after each.
  return formatDate(date, 'EEE, d MMM', locale).replaceAll('.', '');
}
