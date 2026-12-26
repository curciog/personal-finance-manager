import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { today } from '../../shared/today';
import { Transaction, TransactionService } from '../transactions/transaction.service';

// Loads by itself, so it stays as it is while the dashboard goes from month to month.
@Component({
  selector: 'app-recent-transactions-card',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './recent-transactions.card.html',
  styleUrl: './recent-transactions.card.scss',
})
export class RecentTransactionsCard {
  private readonly transactionService = inject(TransactionService);
  private request?: Subscription;

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly transactions = signal<Transaction[]>([]);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    this.load();
  }

  load(): void {
    this.status.set('loading');
    // Only up to today: a transaction scheduled ahead would show as a recent one.
    this.request = this.transactionService.list(0, 5, { to: today() }).subscribe({
      next: ({ items }) => {
        this.transactions.set(items);
        this.status.set('ready');
      },
      error: () => this.status.set('error'),
    });
  }
}
