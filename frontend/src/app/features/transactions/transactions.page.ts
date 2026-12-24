import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { forkJoin, Observable, of, Subscription } from 'rxjs';
import { Account, AccountService } from '../accounts/account.service';
import { Category, CategoryService, CategoryType } from '../categories/category.service';
import { Transaction, TransactionFilters, TransactionService } from './transaction.service';

type Row = Transaction & { accountName: string; categoryName: string };

// Used by the filters and for the names in the table.
interface Lists {
  accounts: Account[];
  categories: Category[];
}

const CATEGORY_GROUPS: { type: CategoryType; title: string }[] = [
  { type: 'EXPENSE', title: 'Expenses' },
  { type: 'INCOME', title: 'Income' },
];

function nameById(items: { id: string; name: string }[]): Map<string, string> {
  return new Map(items.map((item) => [item.id, item.name]));
}

function datesInOrder(group: AbstractControl): ValidationErrors | null {
  const { from, to } = group.value;
  // Days like 2026-12-24 compare correctly as text.
  return from && to && from > to ? { datesOutOfOrder: true } : null;
}

@Component({
  selector: 'app-transactions-page',
  imports: [
    CurrencyPipe,
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatSelectModule,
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
  // The ones of the last Apply. Changing pages uses these, not what is still being edited.
  private filters: TransactionFilters = {};

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly rows = signal<Row[]>([]);
  readonly total = signal(0);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(20);
  // Loaded with the first page and reused by the other ones.
  readonly lists = signal<Lists | null>(null);
  // Tells an empty result of the filters from having no transactions at all.
  readonly filtered = signal(false);
  // A date half typed or impossible, like April 31, stays on screen while its value is ''.
  readonly incompleteDate = signal(false);

  readonly form = inject(NonNullableFormBuilder).group(
    {
      from: [''],
      to: [''],
      accountId: [''],
      categoryId: [''],
      type: ['' as CategoryType | ''],
    },
    { validators: datesInOrder },
  );

  private readonly selectedType = toSignal(this.form.controls.type.valueChanges, {
    initialValue: this.form.controls.type.value,
  });
  readonly categoryGroups = computed(() => {
    const type = this.selectedType();
    const categories = this.lists()?.categories ?? [];
    return CATEGORY_GROUPS.filter((group) => !type || group.type === type)
      .map((group) => ({
        ...group,
        categories: categories.filter((category) => category.type === group.type),
      }))
      .filter((group) => group.categories.length > 0);
  });

  readonly pageSizeOptions = [10, 20, 50, 100];
  readonly columns = ['date', 'description', 'category', 'account', 'amount', 'actions'];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    this.form.controls.type.valueChanges.subscribe((type) => {
      const id = this.form.controls.categoryId.value;
      const category = this.lists()?.categories.find((item) => item.id === id);
      if (type && category && category.type !== type) {
        this.form.controls.categoryId.setValue('');
      }
    });
    this.load();
  }

  load(): void {
    // A late response must not replace the page asked for now.
    this.request?.unsubscribe();
    this.status.set('loading');
    const lists = this.lists();
    this.request = forkJoin({
      result: this.transactionService.list(this.pageIndex(), this.pageSize(), this.filters),
      lists: lists ? of(lists) : this.loadLists(),
    }).subscribe({
      next: ({ result, lists }) => {
        this.lists.set(lists);
        const accounts = nameById(lists.accounts);
        const categories = nameById(lists.categories);
        this.rows.set(
          result.items.map((item) => ({
            ...item,
            accountName: accounts.get(item.accountId) ?? '—',
            categoryName: categories.get(item.categoryId) ?? '—',
          })),
        );
        this.total.set(result.totalElements);
        this.status.set('ready');
      },
      error: () => this.status.set('error'),
    });
  }

  apply(incompleteDate = false): void {
    this.incompleteDate.set(incompleteDate);
    if (this.form.invalid || incompleteDate) {
      return;
    }
    this.filters = this.form.getRawValue();
    this.filtered.set(Object.values(this.filters).some(Boolean));
    // The page being shown may not exist with other filters.
    this.pageIndex.set(0);
    // The count belongs to the previous filters.
    this.total.set(0);
    this.load();
  }

  clear(): void {
    this.form.reset();
    this.apply();
  }

  optionLabel({ name, active }: Account | Category): string {
    return active ? name : `${name} (inactive)`;
  }

  changePage({ pageIndex, pageSize }: PageEvent): void {
    this.pageIndex.set(pageIndex);
    this.pageSize.set(pageSize);
    this.load();
  }

  private loadLists(): Observable<Lists> {
    return forkJoin({
      accounts: this.accountService.list(),
      categories: this.categoryService.list(),
    });
  }
}
