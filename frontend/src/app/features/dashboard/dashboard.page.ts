import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, Subscription } from 'rxjs';
import { AccountService } from '../accounts/account.service';
import { TransactionService } from '../transactions/transaction.service';
import { Dashboard, DashboardService } from './dashboard.service';
import { ExpensesByCategoryCard } from './expenses-by-category.card';
import { MonthlyTotalsCard } from './monthly-totals.card';
import { RecentTransactionsCard } from './recent-transactions.card';

// Months are text like 2026-12, as the API writes them. Counted as numbers, so that no Date and
// its time zone get involved.
function shiftMonth(month: string, by: number): string {
  const [year, monthOfYear] = month.split('-').map(Number);
  const count = year * 12 + (monthOfYear - 1) + by;
  const shifted = String((count % 12) + 1).padStart(2, '0');
  return `${Math.floor(count / 12)}-${shifted}`;
}

// What a new user still lacks, without which the dashboard has only zeros to show.
type Missing = 'account' | 'transaction' | 'nothing';

@Component({
  selector: 'app-dashboard-page',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatProgressSpinnerModule,
    ExpensesByCategoryCard,
    MonthlyTotalsCard,
    RecentTransactionsCard,
  ],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  private readonly dashboardService = inject(DashboardService);
  private readonly accountService = inject(AccountService);
  private readonly transactionService = inject(TransactionService);
  private request?: Subscription;
  private firstSteps?: Subscription;

  // Unknown until the API answers, so that a new user does not see the zeros first.
  readonly missing = signal<Missing | 'unknown'>('unknown');

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly dashboard = signal<Dashboard | null>(null);
  // The month on screen. Null until the API answers the first request, which names none.
  readonly month = signal<string | null>(null);
  // What that answer said: the API knows which day it is in the time zone of the app.
  readonly currentMonth = signal<string | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.request?.unsubscribe();
      this.firstSteps?.unsubscribe();
    });
    this.load();
    this.findMissing();
  }

  load(): void {
    // A late response must not show another month under the name of this one.
    this.request?.unsubscribe();
    this.status.set('loading');
    const month = this.month();
    this.request = this.dashboardService.get(month ?? undefined).subscribe({
      next: (dashboard) => {
        if (month === null) {
          this.month.set(dashboard.month);
          this.currentMonth.set(dashboard.month);
        }
        this.dashboard.set(dashboard);
        this.status.set('ready');
      },
      error: () => this.status.set('error'),
    });
  }

  // Asked once: moving between months does not change it.
  private findMissing(): void {
    this.firstSteps = forkJoin({
      accounts: this.accountService.list(),
      // Without filters: a transaction scheduled ahead counts too.
      transactions: this.transactionService.list(0, 1),
    })
      .pipe(
        map(({ accounts, transactions }): Missing => {
          if (accounts.length === 0) {
            return 'account';
          }
          return transactions.totalElements === 0 ? 'transaction' : 'nothing';
        }),
        // It only guides who is starting. If it cannot tell, the dashboard shows as always.
        catchError(() => of<Missing>('nothing')),
      )
      .subscribe((missing) => this.missing.set(missing));
  }

  // Only the buttons call this, and they are enabled once the month is known.
  changeMonth(by: -1 | 1): void {
    this.month.set(shiftMonth(this.month()!, by));
    this.load();
  }
}
