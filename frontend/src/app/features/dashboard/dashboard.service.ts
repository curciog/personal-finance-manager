import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export interface CategoryExpense {
  categoryId: string;
  name: string;
  color: string;
  total: number;
}

export interface MonthlyTotal {
  // Like 2026-12.
  month: string;
  income: number;
  expense: number;
}

// The totals leave out transactions dated after today.
export interface Dashboard {
  // The one asked for, or the current one.
  month: string;
  // The balance of today, whatever the month.
  totalBalance: number;
  income: number;
  expense: number;
  // Income minus expense, so it can be negative.
  result: number;
  // Only the categories with expenses in the month, the largest total first.
  expensesByCategory: CategoryExpense[];
  // Six months, oldest first, ending at the month above. One without transactions comes with zeros.
  monthlyTotals: MonthlyTotal[];
  // Of any date and state, unlike the numbers: what tells a user who has not started yet.
  hasAccounts: boolean;
  hasTransactions: boolean;
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);

  // The month is like 2026-12. Without one, the API picks the current month by its own clock.
  get(month?: string): Observable<Dashboard> {
    return this.http.get<Dashboard>('/api/v1/dashboard', { params: month ? { month } : {} });
  }
}
