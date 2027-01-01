import { AMOUNT_PATTERN, toNumber } from '../../shared/amount';
import { monthDays, shiftMonth } from '../../shared/month';
import { plain } from '../../shared/plain';
import { Account } from '../accounts/account.service';
import { CategoryType } from '../categories/category.service';

// What a phrase like "mercado 87,40 ontem no nubank" says about a transaction.
export interface ReadPhrase {
  // Empty when nothing is left for it.
  description: string;
  // null when no value was written.
  amount: number | null;
  // Like 2026-12-24, today when none was written. null when the one written does not exist.
  date: string | null;
  // null when no account in use was named.
  accountId: string | null;
  type: CategoryType;
}

const INCOME_WORDS = ['salario', 'recebi', 'recebido', 'reembolso', 'freela'];
const BEFORE_ACCOUNT = ['no', 'na', 'pelo', 'pela'];
// Left hanging at either end of the description by what was taken from it.
const DANGLING = /^(no|na|em|de|do|da|por)$/i;

// How a word is compared. The punctuation after it is not part of it.
const key = (word: string): string => plain(word).replace(/[,;.!?]+$/, '');

// Of the days with this number in these months, oldest first, the nearest to `now`. A tie goes to
// the past. null when none of the months has such a day.
function nearest(day: number, months: string[], now: string): string | null {
  const distance = (date: string) => Math.abs(Date.parse(date) - Date.parse(now));
  const dates = months
    .filter((month) => day >= 1 && day <= Number(monthDays(month).to.slice(8)))
    .map((month) => `${month}-${String(day).padStart(2, '0')}`);
  return dates.sort((a, b) => distance(a) - distance(b))[0] ?? null;
}

// A day written with its month, as 27/12 or 27/12/26.
function dayOfMonth(
  day: string,
  month: string,
  year: string | undefined,
  now: string,
): string | null {
  if (Number(month) < 1 || Number(month) > 12) {
    return null;
  }
  const thisYear = Number(now.slice(0, 4));
  const years = year
    ? [Number(year.length === 2 ? `20${year}` : year)]
    : [thisYear - 1, thisYear, thisYear + 1];
  return nearest(
    Number(day),
    years.map((y) => `${y}-${month.padStart(2, '0')}`),
    now,
  );
}

// `now` is today, like 2026-12-24.
export function readPhrase(text: string, accounts: Account[], now: string): ReadPhrase {
  const words = text.split(/\s+/).filter(Boolean);
  const keys = words.map(key);
  // What was understood leaves the words, and the rest is the description.
  const take = (from: number, to: number) => {
    words.fill('', from, to);
    keys.fill('', from, to);
  };

  // The date goes first, or its numbers would be read as values.
  let date: string | null = now;
  for (let at = 0; at < keys.length; at++) {
    const written = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(keys[at]);
    let from = at;
    let to = at + 1;
    if (keys[at] === 'ontem') {
      date = new Date(Date.parse(now) - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    } else if (written) {
      date = dayOfMonth(written[1], written[2], written[3], now);
      from -= keys[at - 1] === 'dia' ? 1 : 0;
    } else if (keys[at] === 'dia' && /^\d{1,2}$/.test(keys[at + 1])) {
      const months = [-1, 0, 1].map((by) => shiftMonth(now.slice(0, 7), by));
      date = nearest(Number(keys[at + 1]), months, now);
      to++;
    } else if (keys[at] !== 'hoje') {
      continue;
    }
    from -= ['no', 'em'].includes(keys[from - 1]) ? 1 : 0;
    take(from, to);
    break;
  }

  // The account goes before the value, as its name may have a number. When more than one name is
  // there, one after "no" wins, and then the longest.
  const account = accounts
    .filter(({ active }) => active)
    .flatMap(({ id, name }) => {
      const parts = name.trim().split(/\s+/).map(key);
      return keys.flatMap((_, from) =>
        parts.every((part, i) => keys[from + i] === part)
          ? [{ id, from, length: parts.length, led: BEFORE_ACCOUNT.includes(keys[from - 1]) }]
          : [],
      );
    })
    .sort((a, b) => Number(b.led) - Number(a.led) || b.length - a.length)[0];
  if (account) {
    take(account.from - (account.led ? 1 : 0), account.from + account.length);
  }

  const values = keys.flatMap((word, at) => {
    const [, plus, currency, number] = /^(\+)?(r\$)?(\d.*)$/.exec(word) ?? [];
    if (!number || !AMOUNT_PATTERN.test(number) || toNumber(number) === 0) {
      return [];
    }
    // "R$" and "+" may be words of their own, together or not.
    let from = at;
    let marked = !!currency;
    let income = !!plus;
    if (keys[from - 1] === 'r$' || keys[from - 1] === '+r$') {
      marked = true;
      income ||= keys[from - 1] === '+r$';
      from--;
    }
    if (keys[from - 1] === '+') {
      income = true;
      from--;
    }
    // With "R$" or cents it is surely money, and not how many of something.
    const sure = marked || /[.,]\d{1,2}$/.test(number);
    return [{ amount: toNumber(number), income, sure, from, to: at + 1 }];
  });
  const value = values.filter(({ sure }) => sure).at(-1) ?? values.at(-1);
  if (value) {
    take(value.from, value.to);
  }

  const income = value?.income || keys.some((word) => INCOME_WORDS.includes(word));
  const left = words.filter(Boolean);
  while (DANGLING.test(left[0])) {
    left.shift();
  }
  while (DANGLING.test(left.at(-1) ?? '')) {
    left.pop();
  }
  const description = left.join(' ').replace(/[,;]+$/, '');

  return {
    description: description.charAt(0).toUpperCase() + description.slice(1),
    amount: value?.amount ?? null,
    date,
    accountId: account?.id ?? null,
    type: income ? 'INCOME' : 'EXPENSE',
  };
}
