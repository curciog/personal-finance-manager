import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin, Observable, of, Subscription } from 'rxjs';
import { Account, AccountService } from '../accounts/account.service';
import { Category, CategoryService, CategoryType } from '../categories/category.service';
import { DeleteTransactionDialog } from './delete-transaction.dialog';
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
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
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
  // Ids of the transactions being deleted, so only their buttons are disabled.
  readonly deleting = signal<ReadonlySet<string>>(new Set());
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
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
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
        this.total.set(result.totalElements);
        // A page can be left without rows, for instance after its only one is deleted.
        if (result.items.length === 0 && this.pageIndex() > 0) {
          // Straight to the last page the total allows, and always backwards, so that it ends
          // even when the total disagrees with the rows.
          const lastPage = Math.max(0, Math.ceil(result.totalElements / this.pageSize()) - 1);
          this.pageIndex.set(Math.min(lastPage, this.pageIndex() - 1));
          this.load();
          return;
        }
        const accounts = nameById(lists.accounts);
        const categories = nameById(lists.categories);
        this.rows.set(
          result.items.map((item) => ({
            ...item,
            accountName: accounts.get(item.accountId) ?? '—',
            categoryName: categories.get(item.categoryId) ?? '—',
          })),
        );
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

  confirmDelete(transaction: Transaction): void {
    // The focus takes a moment to reach the dialog, and until then a second Enter clicks
    // the row button again.
    if (this.dialog.openDialogs.length > 0) {
      return;
    }
    this.dialog
      .open<DeleteTransactionDialog, Transaction, boolean>(DeleteTransactionDialog, {
        data: transaction,
        role: 'alertdialog',
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          this.delete(transaction.id);
        }
      });
  }

  private delete(id: string): void {
    if (this.deleting().has(id)) {
      return;
    }
    this.deleting.update((ids) => new Set(ids).add(id));
    this.transactionService
      .delete(id)
      .pipe(finalize(() => this.finishDelete(id)))
      .subscribe({
        next: () => this.reload(),
        error: ({ status }: HttpErrorResponse) => {
          if (status === 404) {
            this.notify('This transaction had already been deleted.');
            this.reload();
          } else {
            this.notify('Could not delete the transaction. Please try again.');
          }
        },
      });
  }

  // Asks the API again, which keeps the total and the pages right.
  private reload(): void {
    // The deletion goes on after the page is left, but there is nothing to reload then.
    if (!this.destroyRef.destroyed) {
      this.load();
    }
  }

  private finishDelete(id: string): void {
    this.deleting.update((ids) => new Set([...ids].filter((item) => item !== id)));
  }

  private notify(message: string): void {
    this.snackBar.open(message, 'Close', { duration: 5000 });
  }

  private loadLists(): Observable<Lists> {
    return forkJoin({
      accounts: this.accountService.list(),
      categories: this.categoryService.list(),
    });
  }
}
