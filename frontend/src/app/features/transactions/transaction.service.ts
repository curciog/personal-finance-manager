import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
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

// Named as in the API, to not be confused with the page components.
export interface PageResponse<T> {
  items: T[];
  // Counted from 0.
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

@Injectable({ providedIn: 'root' })
export class TransactionService {
  private readonly http = inject(HttpClient);

  // Newest first. The API accepts a size from 1 to 100.
  list(page: number, size: number): Observable<PageResponse<Transaction>> {
    return this.http.get<PageResponse<Transaction>>('/api/v1/transactions', {
      params: { page, size },
    });
  }
}
