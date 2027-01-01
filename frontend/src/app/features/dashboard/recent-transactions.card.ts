import { DecimalPipe, formatDate } from '@angular/common';
import { Component, DestroyRef, inject, LOCALE_ID, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, Observable, of, startWith, Subscription } from 'rxjs';
import { CategoryIconComponent } from '../../shared/category-icon.component';
import { today } from '../../shared/today';
import { Account, AccountService } from '../accounts/account.service';
import { Category, CategoryService } from '../categories/category.service';
import { Transaction, TransactionService } from '../transactions/transaction.service';
import { MoneyComponent } from '../../shared/money.component';

// A transaction as its row shows it.
interface Row extends Transaction {
  category: Pick<Category, 'type' | 'icon' | 'color'>;
  account?: string;
  day: string;
}

// Loads by itself, so it stays as it is while the dashboard goes from month to month.
@Component({
  selector: 'app-recent-transactions-card',
  imports: [
    MoneyComponent,
    CategoryIconComponent,
    DecimalPipe,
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
  private readonly categoryService = inject(CategoryService);
  private readonly accountService = inject(AccountService);
  private readonly locale = inject(LOCALE_ID);
  private request?: Subscription;

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly rows = signal<Row[]>([]);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    // As on the stone: a transaction can be saved after its form is left.
    this.accountService.balancesChanged.pipe(takeUntilDestroyed()).subscribe(() => this.load());
    this.load();
  }

  load(): void {
    this.request?.unsubscribe();
    this.status.set('loading');
    const now = today();
    const [year, month, day] = now.split('-').map(Number);
    const yesterday = formatDate(new Date(year, month - 1, day - 1), 'yyyy-MM-dd', 'en-US');

    // A list that may be missing: empty until it arrives, and if it fails.
    const optional = <T>(list: Observable<T[]>) =>
      list.pipe(
        catchError(() => of([])),
        startWith([]),
      );

    this.request = combineLatest({
      // Only up to today: a transaction scheduled ahead would show as a recent one.
      page: this.transactionService.list(0, 5, { to: now }),
      // Only for the icon and the name of the account: the rows show without them, and do not wait.
      categories: optional<Category>(this.categoryService.list()),
      accounts: optional<Account>(this.accountService.list()),
    }).subscribe({
      next: ({ page, categories, accounts }) => {
        const looks = new Map(categories.map((category) => [category.id, category]));
        const names = new Map(accounts.map(({ id, name }) => [id, name]));
        this.rows.set(
          page.items.map((transaction) => {
            const look = looks.get(transaction.categoryId);
            const date = transaction.transactionDate;
            return {
              ...transaction,
              // Without the category, the drawing of Outros, or of Receita, in the gray of Outros.
              category: {
                type: transaction.type,
                icon: look?.icon ?? '',
                color: look?.color ?? '#757575',
              },
              account: names.get(transaction.accountId),
              day:
                date === now
                  ? 'Hoje'
                  : date === yesterday
                    ? 'Ontem'
                    : // Like "qua, 13 jan": without the dots the locale puts after each.
                      formatDate(date, 'EEE, d MMM', this.locale).replaceAll('.', ''),
            };
          }),
        );
        this.status.set('ready');
      },
      error: () => this.status.set('error'),
    });
  }
}
