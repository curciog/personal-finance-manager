import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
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
import { MatPaginatorIntl, MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, NavigationSkipped, Params, Router, RouterLink } from '@angular/router';
import { filter, finalize, forkJoin, Observable, of, Subscription, switchMap, tap } from 'rxjs';
import { injectSmallScreen } from '../../shared/small-screen';
import { Account, AccountService } from '../accounts/account.service';
import { Category, CategoryService, CategoryType } from '../categories/category.service';
import { DeleteTransactionDialog } from './delete-transaction.dialog';
import {
  Filters,
  knownFilters,
  ListQuery,
  PAGE_SIZES,
  readQuery,
  writeQuery,
} from './transaction-list.query';
import { TransactionsPaginatorIntl } from './transactions-paginator-intl';
import { Transaction, TransactionService } from './transaction.service';
import { PageHeaderComponent } from '../../shared/page-header.component';

type Row = Transaction & { accountName: string; categoryName: string };

// Marks the changes of address made by the list itself.
const FROM_THE_LIST = 'from the list';

// Used by the filters and for the names in the table.
interface Lists {
  accounts: Account[];
  categories: Category[];
}

const CATEGORY_GROUPS: { type: CategoryType; title: string }[] = [
  { type: 'EXPENSE', title: 'Gastos' },
  { type: 'INCOME', title: 'Receitas' },
];

function nameById(items: { id: string; name: string }[]): Map<string, string> {
  return new Map(items.map((item) => [item.id, item.name]));
}

function sameFilters(one: Filters, other: Filters): boolean {
  return (Object.keys(one) as (keyof Filters)[]).every((key) => one[key] === other[key]);
}

function sameParams(one: Params, other: Params): boolean {
  const keys = Object.keys(one);
  return keys.length === Object.keys(other).length && keys.every((key) => one[key] === other[key]);
}

function datesInOrder(group: AbstractControl): ValidationErrors | null {
  const { from, to } = group.value;
  // Days like 2026-12-24 compare correctly as text.
  return from && to && from > to ? { datesOutOfOrder: true } : null;
}

@Component({
  selector: 'app-transactions-page',
  imports: [
    PageHeaderComponent,
    CurrencyPipe,
    DatePipe,
    NgTemplateOutlet,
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
  providers: [{ provide: MatPaginatorIntl, useClass: TransactionsPaginatorIntl }],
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
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private request?: Subscription;
  readonly smallScreen = injectSmallScreen();
  // The ones in the address. Changing pages uses these, not what is still being edited.
  private filters: Filters = { from: '', to: '', accountId: '', categoryId: '', type: '' };

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly rows = signal<Row[]>([]);
  readonly total = signal(0);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(20);
  // Loaded with the first page and reused by the other ones.
  readonly lists = signal<Lists | null>(null);
  // The rows of each day, for the list of a small screen. The API sends the newest first, so the
  // ones of a day come together.
  readonly days = computed(() => {
    const days: { date: string; rows: Row[] }[] = [];
    for (const row of this.rows()) {
      const last = days.at(-1);
      if (last?.date === row.transactionDate) {
        last.rows.push(row);
      } else {
        days.push({ date: row.transactionDate, rows: [row] });
      }
    }
    return days;
  });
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

  readonly pageSizeOptions = PAGE_SIZES;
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
    // The list shows what the address says, also after a reload or the back button.
    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe((params) => this.show(readQuery(params)));
    // The menu clicked on the address already open: what was typed and not applied goes away.
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationSkipped),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.useFilters(this.filters));
  }

  load(): void {
    // A late response must not replace the page asked for now.
    this.request?.unsubscribe();
    this.status.set('loading');
    this.request = this.fetch().subscribe({
      next: ({ result, lists }) => {
        this.lists.set(lists);
        this.total.set(result.totalElements);
        // A page can be left without rows, for instance after its only one is deleted.
        if (result.items.length === 0 && this.pageIndex() > 0) {
          // Straight to the last page the total allows, and always backwards, so that it ends
          // even when the total disagrees with the rows.
          const lastPage = Math.max(0, Math.ceil(result.totalElements / this.pageSize()) - 1);
          // Replaced in the history: going back to the empty page would only lead here again.
          this.goTo(
            {
              filters: this.filters,
              pageIndex: Math.min(lastPage, this.pageIndex() - 1),
              pageSize: this.pageSize(),
            },
            true,
          );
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
    // The page being shown may not exist with other filters.
    this.goTo({ filters: this.form.getRawValue(), pageIndex: 0, pageSize: this.pageSize() });
  }

  clear(): void {
    this.form.reset();
    this.apply();
  }

  optionLabel({ name, active }: Account | Category): string {
    return active ? name : `${name} (arquivada)`;
  }

  changePage({ pageIndex, pageSize }: PageEvent): void {
    this.goTo({ filters: this.filters, pageIndex, pageSize });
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

  private goTo(query: ListQuery, replaceUrl = false): void {
    const queryParams = writeQuery(query);
    if (sameParams(queryParams, this.route.snapshot.queryParams)) {
      // Nothing would tell the page to load, and asking again is still expected.
      this.load();
      return;
    }
    // The page is already open, so only a bug would make this fail. The global handler reports it.
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      replaceUrl,
      info: FROM_THE_LIST,
    });
  }

  private show({ filters, pageIndex, pageSize }: ListQuery): void {
    const lists = this.lists();
    const known = lists ? knownFilters(filters, lists) : filters;
    const changed = !sameFilters(known, this.filters);
    if (changed) {
      // The count belongs to the previous filters.
      this.total.set(0);
    }
    // The fields follow the address. They are left alone only when the list itself changes the
    // page, to keep what is still being edited.
    if (changed || this.router.currentNavigation()?.extras.info !== FROM_THE_LIST) {
      this.useFilters(known);
    }
    this.pageIndex.set(pageIndex);
    this.pageSize.set(pageSize);
    this.load();
  }

  private useFilters(filters: Filters): void {
    this.filters = filters;
    this.filtered.set(Object.values(filters).some(Boolean));
    this.form.reset(filters);
    this.incompleteDate.set(false);
  }

  // The page of transactions, along with the names.
  private fetch() {
    const loaded = this.lists();
    const names$ = loaded ? of(loaded) : this.loadLists();
    const result$ = () =>
      this.transactionService.list(this.pageIndex(), this.pageSize(), this.filters);
    // An account or a category in the address can only be checked against the names, so those
    // have to arrive first. Otherwise both are asked for at once.
    if (!loaded && (this.filters.accountId || this.filters.categoryId)) {
      return names$.pipe(
        tap((lists) => {
          const known = knownFilters(this.filters, lists);
          if (!sameFilters(known, this.filters)) {
            this.useFilters(known);
          }
        }),
        switchMap((lists) => forkJoin({ result: result$(), lists: of(lists) })),
      );
    }
    return forkJoin({ result: result$(), lists: names$ });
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
            this.notify('Esse lançamento já tinha sido excluído.');
            this.reload();
          } else {
            this.notify('O lançamento não foi excluído. Tente de novo.');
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
    this.snackBar.open(message, 'Fechar', { duration: 5000 });
  }

  private loadLists(): Observable<Lists> {
    return forkJoin({
      accounts: this.accountService.list(),
      categories: this.categoryService.list(),
    });
  }
}
