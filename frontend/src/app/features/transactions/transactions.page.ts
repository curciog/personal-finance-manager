import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { forkJoin, map, Observable, of, Subscription } from 'rxjs';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { Transaction, TransactionService } from './transaction.service';

type Row = Transaction & { accountName: string; categoryName: string };

interface Names {
  accounts: Map<string, string>;
  categories: Map<string, string>;
}

function nameById(items: { id: string; name: string }[]): Map<string, string> {
  return new Map(items.map((item) => [item.id, item.name]));
}

@Component({
  selector: 'app-transactions-page',
  imports: [
    CurrencyPipe,
    DatePipe,
    MatButtonModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatTableModule,
  ],
  templateUrl: './transactions.page.html',
  styleUrl: './transactions.page.scss',
})
export class TransactionsPage {
  private readonly transactionService = inject(TransactionService);
  private readonly accountService = inject(AccountService);
  private readonly categoryService = inject(CategoryService);
  private request?: Subscription;
  // Loaded with the first page and reused by the other ones.
  private names?: Names;

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly rows = signal<Row[]>([]);
  readonly total = signal(0);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(20);

  readonly pageSizeOptions = [10, 20, 50, 100];
  readonly columns = ['date', 'description', 'category', 'account', 'amount'];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    this.load();
  }

  load(): void {
    // A late response must not replace the page asked for now.
    this.request?.unsubscribe();
    this.status.set('loading');
    this.request = forkJoin({
      result: this.transactionService.list(this.pageIndex(), this.pageSize()),
      names: this.names ? of(this.names) : this.loadNames(),
    }).subscribe({
      next: ({ result, names }) => {
        this.names = names;
        this.rows.set(
          result.items.map((item) => ({
            ...item,
            accountName: names.accounts.get(item.accountId) ?? '—',
            categoryName: names.categories.get(item.categoryId) ?? '—',
          })),
        );
        this.total.set(result.totalElements);
        this.status.set('ready');
      },
      error: () => this.status.set('error'),
    });
  }

  changePage({ pageIndex, pageSize }: PageEvent): void {
    this.pageIndex.set(pageIndex);
    this.pageSize.set(pageSize);
    this.load();
  }

  private loadNames(): Observable<Names> {
    return forkJoin({
      accounts: this.accountService.list(),
      categories: this.categoryService.list(),
    }).pipe(
      map(({ accounts, categories }) => ({
        accounts: nameById(accounts),
        categories: nameById(categories),
      })),
    );
  }
}
