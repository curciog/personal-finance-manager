import {
  CurrencyPipe,
  DatePipe,
  DecimalPipe,
  formatDate,
  NgTemplateOutlet,
  TitleCasePipe,
} from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  LOCALE_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, of, Subscription } from 'rxjs';
import { toAmountText } from '../../shared/amount';
import { CategoryIconComponent, categoryLook } from '../../shared/category-icon.component';
import { IconComponent } from '../../shared/icon.component';
import { LoadFailureComponent } from '../../shared/load-failure.component';
import { MoneyComponent } from '../../shared/money.component';
import { currentMonth, monthDays, readMonth, shiftMonth } from '../../shared/month';
import { PageHeaderComponent } from '../../shared/page-header.component';
import { plain } from '../../shared/plain';
import { injectSmallScreen } from '../../shared/small-screen';
import { shortDay, today } from '../../shared/today';
import { Account, AccountService } from '../accounts/account.service';
import { Category, CategoryService, CategoryType } from '../categories/category.service';
import { DeleteTransactionDialog } from './delete-transaction.dialog';
import { PhraseFieldComponent } from './phrase-field.component';
import { Transaction, TransactionService } from './transaction.service';
import { TransactionsLoadingComponent } from './transactions-loading.component';

// A transaction as its row shows it.
type Row = Transaction & {
  accountName: string;
  categoryName: string;
  look: Pick<Category, 'type' | 'icon' | 'color'>;
  day: string;
  // Dated after today: still in pencil, and out of the totals.
  ahead: boolean;
};

// The columns corrected in the table itself, as the button of each cell says them.
type CellField = 'description' | 'date' | 'account' | 'category' | 'amount';

const CELL_NAMES: Record<CellField, string> = {
  description: 'descrição',
  date: 'data',
  account: 'conta',
  category: 'categoria',
  amount: 'valor',
};

// The one open to be corrected.
interface OpenCell {
  id: string;
  field: CellField;
  // As written in its field, or the id chosen in its list.
  value: string;
  // Of the account and of the category.
  options?: { id: string; name: string }[];
}

// The buttons above the list. '' lists both types.
const TYPES: { type: CategoryType | ''; label: string }[] = [
  { type: '', label: 'Tudo' },
  { type: 'EXPENSE', label: 'Saídas' },
  { type: 'INCOME', label: 'Entradas' },
];

// The rows of each day, for the cards of a small screen. Those of a day come together.
function byDay(rows: Row[]) {
  const days: { date: string; label: string; rows: Row[] }[] = [];
  for (const row of rows) {
    const last = days.at(-1);
    if (last?.date === row.transactionDate) {
      last.rows.push(row);
    } else {
      days.push({ date: row.transactionDate, label: row.day, rows: [row] });
    }
  }
  return days;
}

// For the names in the table.
interface Lists {
  accounts: Account[];
  categories: Category[];
}

function nameById(items: { id: string; name: string }[]): Map<string, string> {
  return new Map(items.map((item) => [item.id, item.name]));
}

@Component({
  selector: 'app-transactions-page',
  imports: [
    PageHeaderComponent,
    PhraseFieldComponent,
    CurrencyPipe,
    DatePipe,
    NgTemplateOutlet,
    TitleCasePipe,
    DecimalPipe,
    RouterLink,
    CategoryIconComponent,
    MatCardModule,
    IconComponent,
    MoneyComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    LoadFailureComponent,
    TransactionsLoadingComponent,
    MatTableModule,
  ],
  templateUrl: './transactions.page.html',
  // The cells apart, to keep each file within the budget of the build.
  styleUrls: ['./transactions.page.scss', './transactions-cells.scss'],
})
export class TransactionsPage {
  private readonly transactionService = inject(TransactionService);
  private readonly accountService = inject(AccountService);
  private readonly categoryService = inject(CategoryService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly locale = inject(LOCALE_ID);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);
  private request?: Subscription;
  // Loaded with the first month and reused by the other ones.
  private lists?: Lists;
  // The row just written from a phrase, which stands out for a moment.
  readonly fresh = signal<string | null>(null);
  private freshTimer?: ReturnType<typeof setTimeout>;
  // The month of the rows, to tell a reload of it from the load of another.
  private shownMonth = '';
  readonly smallScreen = injectSmallScreen();

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  // The one of the address, like 2026-12.
  readonly month = signal('');
  readonly rows = signal<Row[]>([]);
  // The button and the search of the address.
  readonly type = signal<CategoryType | ''>('');
  readonly search = signal('');
  // The rows of the month that those two ask for.
  readonly listed = computed(() => {
    const type = this.type();
    const wanted = plain(this.search().trim());
    return this.rows().filter(
      (row) =>
        (!type || row.type === type) &&
        [row.description, row.accountName, row.categoryName].some((text) =>
          plain(text).includes(wanted),
        ),
    );
  });
  // The listed ones that have happened, and those still ahead, the nearest first.
  readonly happened = computed(() => this.listed().filter((row) => !row.ahead));
  readonly upcoming = computed(() =>
    this.listed()
      .filter((row) => row.ahead)
      .reverse(),
  );
  readonly days = computed(() => byDay(this.happened()));
  readonly daysAhead = computed(() => byDay(this.upcoming()));
  // The title of a small screen, which names the year only when it is another one.
  readonly monthTitle = computed(() =>
    this.month().slice(0, 4) === currentMonth().slice(0, 4) ? 'MMMM' : 'MMMM yyyy',
  );
  readonly monthEnd = computed(() => monthDays(this.month()).to);
  // What came in, was spent and is left up to today, as Resumo counts it: of the whole month,
  // whatever is listed. Summed in whole cents, which add up exactly.
  readonly totals = computed(() => {
    const cents = { INCOME: 0, EXPENSE: 0 };
    for (const { type, amount, ahead } of this.rows()) {
      if (!ahead) {
        cents[type] += Math.round(amount * 100);
      }
    }
    const left = cents.INCOME - cents.EXPENSE;
    return {
      income: cents.INCOME / 100,
      expense: cents.EXPENSE / 100,
      left: Math.abs(left) / 100,
      over: left < 0,
    };
  });
  // Whether the totals stop today, in the middle of the month.
  readonly current = computed(() => this.month() === currentMonth());
  // Ids of the transactions being deleted, so only their buttons are disabled.
  readonly deleting = signal<ReadonlySet<string>>(new Set());

  readonly cell = signal<OpenCell | null>(null);

  readonly types = TYPES;
  readonly columns = ['description', 'date', 'account', 'category', 'amount', 'actions'];
  // As on the screens of the kit, what is ahead is listed without its category.
  readonly aheadColumns = this.columns.filter((column) => column !== 'category');

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.request?.unsubscribe();
      clearTimeout(this.freshTimer);
    });
    // The list shows what the address says, also after a reload or the back button.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const type = params.get('type');
      this.type.set(type === 'INCOME' || type === 'EXPENSE' ? type : '');
      this.search.set(params.get('q') ?? '');
      // Only another month asks the API: the rest is looked for in what is already here.
      const month = readMonth(params.get('month'));
      if (month !== this.month()) {
        this.month.set(month);
        this.load();
      }
    });
    // Whatever was saved or deleted, here or by a form left before the answer came.
    this.accountService.balancesChanged.pipe(takeUntilDestroyed()).subscribe(() => this.load());
  }

  load(): void {
    // A late response must not show another month under the name of this one.
    this.request?.unsubscribe();
    const month = this.month();
    // A reload keeps the rows on screen, not to lose the place in a long month.
    if (this.status() !== 'ready' || month !== this.shownMonth) {
      this.status.set('loading');
    }
    this.request = forkJoin({
      items: this.transactionService.listAll(monthDays(month)),
      lists: this.lists
        ? of(this.lists)
        : forkJoin({
            accounts: this.accountService.list(),
            categories: this.categoryService.list(),
          }),
    }).subscribe({
      next: ({ items, lists }) => {
        this.lists = lists;
        const accounts = nameById(lists.accounts);
        const categories = new Map(lists.categories.map((category) => [category.id, category]));
        const now = today();
        this.rows.set(
          items.map((item) => {
            const category = categories.get(item.categoryId);
            return {
              ...item,
              accountName: accounts.get(item.accountId) ?? '—',
              categoryName: category?.name ?? '—',
              look: categoryLook(item.type, category),
              day: shortDay(item.transactionDate, now, this.locale),
              // Days like 2026-12-24 compare correctly as text.
              ahead: item.transactionDate > now,
            };
          }),
        );
        this.shownMonth = month;
        // The rows are drawn again.
        this.cell.set(null);
        this.status.set('ready');
        this.highlight(items);
      },
      // The error screen is only for a month with nothing to show: old rows are better than none.
      error: () =>
        this.status.set(month === this.shownMonth && this.rows().length > 0 ? 'ready' : 'error'),
    });
  }

  private highlight(items: Transaction[]): void {
    const written = this.transactionService.written();
    if (!items.some(({ id }) => id === written)) {
      return;
    }
    this.transactionService.written.set(null);
    this.fresh.set(written);
    clearTimeout(this.freshTimer);
    this.freshTimer = setTimeout(() => this.fresh.set(null), 3000);
  }

  changeMonth(by: -1 | 1): void {
    this.writeAddress(shiftMonth(this.month(), by));
  }

  // These two replace the address, or the back button would go through them letter by letter.
  setType(type: CategoryType | ''): void {
    this.type.set(type);
    this.writeAddress(this.month(), true);
  }

  setSearch(search: string): void {
    this.search.set(search);
    this.writeAddress(this.month(), true);
  }

  clearSearch(): void {
    this.type.set('');
    this.setSearch('');
  }

  // Only what differs from the defaults: the current month, with everything, is /transactions.
  private writeAddress(month: string, replaceUrl = false): void {
    // The page is already open, so only a bug would make this fail. The global handler reports it.
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl,
      queryParams: {
        month: month === currentMonth() ? null : month,
        type: this.type() || null,
        q: this.search() || null,
      },
    });
  }

  cellName(field: CellField): string {
    return CELL_NAMES[field];
  }

  isOpen(id: string, field: CellField): boolean {
    const cell = this.cell();
    return cell?.id === id && cell.field === field;
  }

  openCell(row: Row, field: CellField): void {
    const value = {
      description: row.description,
      date: formatDate(row.transactionDate, 'dd/MM/yyyy', this.locale),
      account: row.accountId,
      category: row.categoryId,
      amount: toAmountText(row.amount),
    }[field];
    this.cell.set({ id: row.id, field, value, options: this.cellOptions(row, field) });
    this.afterRender(() => {
      const editor = this.host.nativeElement.querySelector<HTMLElement>('.edita');
      editor?.focus();
      if (editor instanceof HTMLInputElement) {
        editor.select();
      }
    });
  }

  // Only its own: a cell that gives its place to another one also loses the focus as it goes away.
  leaveCell(id: string, field: CellField): void {
    if (this.isOpen(id, field)) {
      this.cell.set(null);
    }
  }

  // By Esc, which leaves the focus on the button it was opened from.
  cancelCell(): void {
    const { id, field } = this.cell()!;
    this.cell.set(null);
    this.afterRender(() =>
      this.host.nativeElement.querySelector<HTMLElement>(`[data-cell="${id} ${field}"]`)?.focus(),
    );
  }

  private afterRender(run: () => void): void {
    afterNextRender(run, { injector: this.injector });
  }

  // Those in use, and the one it already has, even if archived.
  private cellOptions(row: Row, field: CellField): OpenCell['options'] {
    const { accounts, categories } = this.lists!;
    const options =
      field === 'account'
        ? accounts.filter(({ id, active }) => active || id === row.accountId)
        : field === 'category'
          ? categories.filter(
              ({ id, type, active }) => type === row.type && (active || id === row.categoryId),
            )
          : undefined;
    return options?.map(({ id, name, active }) => ({
      id,
      name: active ? name : `${name} (arquivada)`,
    }));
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
    // The change is announced, which reloads the month. The button of a row that is gone stays
    // disabled until the row leaves.
    this.transactionService.delete(id).subscribe({
      error: ({ status }: HttpErrorResponse) => {
        if (status === 404) {
          this.notify('Esse lançamento já tinha sido excluído.');
          return;
        }
        this.deleting.update((ids) => new Set([...ids].filter((item) => item !== id)));
        this.notify('O lançamento não foi excluído. Tente de novo.');
      },
    });
  }

  private notify(message: string): void {
    this.snackBar.open(message, 'Fechar', { duration: 5000 });
  }
}
