import { ParamMap, Params } from '@angular/router';
import { Account } from '../accounts/account.service';
import { Category, CategoryType } from '../categories/category.service';

// The fields of the filter bar. '' leaves a filter out.
export interface Filters {
  // Days like 2026-12-24, both included.
  from: string;
  to: string;
  accountId: string;
  categoryId: string;
  type: CategoryType | '';
}

// What the address of the list says.
export interface ListQuery {
  filters: Filters;
  // Counted from 0, as by the paginator and the API. The address counts from 1.
  pageIndex: number;
  pageSize: number;
}

export const PAGE_SIZES = [10, 20, 50, 100];
const DEFAULT_PAGE_SIZE = 20;
// The API refuses the pages past this one.
const LAST_PAGE_INDEX = 21_474_836;

// A day that exists, like a date input gives. 2026-02-30 is refused by the API.
function day(value: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    return '';
  }
  // Read and written back as UTC, so the time zone plays no part. A day that does not exist comes
  // back as another one, or as no date at all.
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : '';
}

// Anyone can type an address, so what makes no sense in it is left at the default.
export function readQuery(params: ParamMap): ListQuery {
  let from = day(params.get('from'));
  let to = day(params.get('to'));
  // The API refuses this, and there is no telling which of the two is wrong.
  if (from && to && from > to) {
    from = to = '';
  }
  const type = params.get('type');
  const page = params.get('page') ?? '';
  const pageIndex = /^[1-9]\d*$/.test(page) ? Number(page) - 1 : 0;
  const size = Number(params.get('size'));
  return {
    filters: {
      from,
      to,
      // Only the accounts and categories themselves can tell whether these exist.
      accountId: params.get('accountId') ?? '',
      categoryId: params.get('categoryId') ?? '',
      type: type === 'INCOME' || type === 'EXPENSE' ? type : '',
    },
    pageIndex: pageIndex <= LAST_PAGE_INDEX ? pageIndex : 0,
    pageSize: PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE,
  };
}

// Only what differs from the defaults, so the whole list stays at /transactions.
export function writeQuery({ filters, pageIndex, pageSize }: ListQuery): Params {
  const params: Params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
  if (pageIndex > 0) {
    params['page'] = String(pageIndex + 1);
  }
  if (pageSize !== DEFAULT_PAGE_SIZE) {
    params['size'] = String(pageSize);
  }
  return params;
}

// Drops the account or category that does not exist, and the category that is not of the type.
export function knownFilters(
  filters: Filters,
  { accounts, categories }: { accounts: Account[]; categories: Category[] },
): Filters {
  const account = accounts.some((item) => item.id === filters.accountId);
  const category = categories.some(
    (item) => item.id === filters.categoryId && (!filters.type || item.type === filters.type),
  );
  return {
    ...filters,
    accountId: account ? filters.accountId : '',
    categoryId: category ? filters.categoryId : '',
  };
}
