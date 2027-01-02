import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { AccountService } from '../accounts/account.service';
import { CategoryType } from '../categories/category.service';

export interface Transaction {
  id: string;
  accountId: string;
  categoryId: string;
  // Comes from the category, and says whether the amount is money in or out.
  type: CategoryType;
  description: string;
  // Always positive.
  amount: number;
  // A day without a time, like 2026-12-24. new Date() would read it as UTC and can show the day before.
  transactionDate: string;
  notes: string | null;
}

// The fields the user fills in. The API sets the id and takes the type from the category.
export type TransactionData = Omit<Transaction, 'id' | 'type'>;

// Named as in the API, to not be confused with the page components.
export interface PageResponse<T> {
  items: T[];
  // Counted from 0.
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

// Days like 2026-12-24, both included. One left out does not limit that side.
export interface TransactionFilters {
  from?: string;
  to?: string;
}

// The most the API gives at once.
const MAX_PAGE_SIZE = 100;

// Copies field by field because a whole Transaction is also accepted as TransactionData, and its
// id and type would go along.
function requestBody(data: TransactionData): TransactionData {
  const { accountId, categoryId, description, amount, transactionDate, notes } = data;
  return { accountId, categoryId, description, amount, transactionDate, notes };
}

export interface Unrestored {
  userId: string | undefined;
  data: TransactionData;
  // Why the last try failed, if one did.
  reason?: string;
  sending: boolean;
}

// A transaction with corrections of its fields still to be saved, in the order they were made.
export interface Correction {
  // As the API last had it.
  saved: Transaction;
  changes: Partial<TransactionData>[];
  // Set once the server did not take them: what was written in the ones that wait to be sent again.
  unsaved?: string[];
  // While they are on their way again.
  sending?: boolean;
}

@Injectable({ providedIn: 'root' })
export class TransactionService {
  private readonly http = inject(HttpClient);
  private readonly accounts = inject(AccountService);
  // The id of the one just written from a phrase, until the list shows it.
  readonly written = signal<string | null>(null);
  // What was left unfinished, for the next time: in the sheet of a phone, or in the window of a
  // computer left to add an account. Gone on signing out, and whose it is goes with it, as a session
  // may also end by itself.
  readonly draft = signal<{
    userId: string | undefined;
    // Of the window of a computer.
    text?: string;
    // Of the sheet of a phone.
    cents?: number;
    income?: boolean;
    description?: string;
    notes?: string;
    // None for today.
    date?: string;
    categoryId?: string | null;
    accountId?: string | null;
  } | null>(null);

  // What was corrected in the table and is not saved yet, by transaction. Here, and not in the page,
  // for what the server did not take to be there still on coming back to it.
  readonly corrections = signal<ReadonlyMap<string, Correction>>(new Map());

  // Deleted ones that "Desfazer" has yet to write again, which exist nowhere but here. Kept through
  // a sign-out, and shown to nobody else.
  readonly unrestored = signal<readonly Unrestored[]>([]);

  // Newest first. The API accepts a size from 1 to 100.
  list(
    page: number,
    size: number,
    filters: TransactionFilters = {},
  ): Observable<PageResponse<Transaction>> {
    return this.http.get<PageResponse<Transaction>>('/api/v1/transactions', {
      params: { ...filters, page, size },
    });
  }

  // All that the filters find, newest first: the first page says how many others to ask for.
  listAll(filters: TransactionFilters): Observable<Transaction[]> {
    const page = (index: number) => this.list(index, MAX_PAGE_SIZE, filters);
    return page(0).pipe(
      switchMap((first) => {
        const others = Array.from({ length: first.totalPages - 1 }, (_, i) => page(i + 1));
        // forkJoin of nothing would answer nothing.
        return (others.length > 0 ? forkJoin(others) : of([])).pipe(
          map((rest) => [first, ...rest].flatMap(({ items }) => items)),
        );
      }),
    );
  }

  get(id: string): Observable<Transaction> {
    return this.http.get<Transaction>(`/api/v1/transactions/${id}`);
  }

  create(data: TransactionData): Observable<Transaction> {
    return this.accounts.announcingBalanceChange(
      this.http.post<Transaction>('/api/v1/transactions', requestBody(data)),
    );
  }

  // `by` is who already shows the change, and need not load it again.
  update(id: string, data: TransactionData, by?: object): Observable<Transaction> {
    return this.accounts.announcingBalanceChange(
      this.http.put<Transaction>(`/api/v1/transactions/${id}`, requestBody(data)),
      by,
    );
  }

  // Removes it for good: unlike accounts and categories, there is nothing to reactivate.
  delete(id: string): Observable<void> {
    return this.accounts.announcingBalanceChange(
      this.http.delete<void>(`/api/v1/transactions/${id}`),
    );
  }
}
