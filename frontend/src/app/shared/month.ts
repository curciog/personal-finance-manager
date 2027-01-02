import { today } from './today';

// Months are text like 2026-12, as the API writes them. Counted as numbers, so that no Date and
// its time zone get involved.
export function shiftMonth(month: string, by: number): string {
  const [year, monthOfYear] = month.split('-').map(Number);
  const count = year * 12 + (monthOfYear - 1) + by;
  const shifted = String((count % 12) + 1).padStart(2, '0');
  return `${String(Math.floor(count / 12)).padStart(4, '0')}-${shifted}`;
}

// The one of the device.
export function currentMonth(): string {
  return today().slice(0, 7);
}

// Anyone can type an address, so what is not a month gives the current one.
export function readMonth(value: string | null): string {
  return value && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : currentMonth();
}

// The first and the last day of a month, as the filters of the API take them.
export function monthDays(month: string): { from: string; to: string } {
  const [year, monthOfYear] = month.split('-').map(Number);
  // Day 0 of the next month is the last one of this. As UTC, so the time zone plays no part.
  const last = new Date(Date.UTC(year, monthOfYear, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${last}` };
}
