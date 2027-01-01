import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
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

// An empty filter is one left out, null or ''.
export interface TransactionFilters {
  // Days like 2026-12-24, both included.
  from?: string | null;
  to?: string | null;
  accountId?: string | null;
  categoryId?: string | null;
  type?: CategoryType | '' | null;
}

// The most the API gives at once.
const MAX_PAGE_SIZE = 100;

// Copies field by field because a whole Transaction is also accepted as TransactionData, and its
// id and type would go along.
function requestBody(data: TransactionData): TransactionData {
  const { accountId, categoryId, description, amount, transactionDate, notes } = data;
  return { accountId, categoryId, description, amount, transactionDate, notes };
}

@Injectable({ providedIn: 'root' })
export class TransactionService {
  private readonly http = inject(HttpClient);
  private readonly accounts = inject(AccountService);

  // Newest first. The API accepts a size from 1 to 100.
  list(
    page: number,
    size: number,
    filters: TransactionFilters = {},
  ): Observable<PageResponse<Transaction>> {
    const filled = Object.entries(filters).filter(([, value]) => value);
    return this.http.get<PageResponse<Transaction>>('/api/v1/transactions', {
      params: { ...Object.fromEntries(filled), page, size },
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

  update(id: string, data: TransactionData): Observable<Transaction> {
    return this.accounts.announcingBalanceChange(
      this.http.put<Transaction>(`/api/v1/transactions/${id}`, requestBody(data)),
    );
  }

  // Removes it for good: unlike accounts and categories, there is nothing to reactivate.
  delete(id: string): Observable<void> {
    return this.accounts.announcingBalanceChange(
      this.http.delete<void>(`/api/v1/transactions/${id}`),
    );
  }
}
