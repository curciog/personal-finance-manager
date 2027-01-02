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
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarRef, TextOnlySnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  catchError,
  concatMap,
  defer,
  EMPTY,
  forkJoin,
  groupBy,
  mergeMap,
  Observable,
  of,
  Subject,
  Subscription,
  tap,
} from 'rxjs';
import { AMOUNT_PATTERN, toAmountText, toNumber } from '../../shared/amount';
import { HiddenValues } from '../../core/hidden-values';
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
import { openEntrySheet } from './entry-sheet.component';
import { PhraseFieldComponent } from './phrase-field.component';
import { readPhrase } from './read-phrase';
import { EntryService } from './entry.service';
import { saveFailure, UNUSABLE } from './save-failure';
import {
  Correction,
  Transaction,
  TransactionData,
  TransactionService,
} from './transaction.service';
import { TransactionsLoadingComponent } from './transactions-loading.component';

// A transaction as its row shows it.
type Row = Transaction & {
  accountName: string;
  categoryName: string;
  look: Pick<Category, 'type' | 'icon' | 'color'>;
  day: string;
  // Dated after today: still in pencil, and out of the totals.
  ahead: boolean;
  // The day it is placed by, in the order and in its card: its own, or, while a cell of it is open,
  // the one it had when that began, so that it does not move from under the person.
  at: string;
  // Kept on screen until saved, and said so while not on its way again.
  unsaved: boolean;
  warn: boolean;
};

// What is corrected in the table itself: the columns, as the button of each cell says them, and the
// notes, which have none.
type CellField = 'description' | 'date' | 'account' | 'category' | 'amount' | 'notes';

const CELL_NAMES: Record<CellField, string> = {
  description: 'descrição',
  date: 'data',
  account: 'conta',
  category: 'categoria',
  amount: 'valor',
  notes: 'observação',
};

// The one open to be corrected.
interface OpenCell {
  id: string;
  // Where its row stays, until none of its cells is open.
  at: string;
  field: CellField;
  // As written in its field, or the id chosen in its list.
  value: string;
  // Of the account and of the category.
  // The type tells a category's group.
  options?: { id: string; name: string; type: string }[];
  // What is in the field, once typed in, which its row drawn again keeps.
  typed?: string;
  // Why that is not taken.
  error?: string;
}

// What a cell changes in its transaction.
type Change = Partial<TransactionData>;

// A change to send, and how to say it should it fail.
interface Save {
  id: string;
  change: Change;
  written: string;
  description: string;
  // For "Desfazer": the transaction as the correction being undone left it.
  undoes?: Transaction;
  // For "Tentar de novo": nothing of its own, but what was not saved before it.
  again?: boolean;
}

// A row to delete, as it was on the screen, which is what "Desfazer" writes again.
interface Removal {
  id: string;
  removed: Row;
  // With no way back, and so no "Desfazer".
  final: boolean;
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
    if (last?.date === row.at) {
      last.rows.push(row);
    } else {
      days.push({ date: row.at, label: row.day, rows: [row] });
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
  private readonly entries = inject(EntryService);
  private readonly values = inject(HiddenValues);
  // The notice of what was not saved, while it is on screen.
  private failure?: MatSnackBarRef<TextOnlySnackBar>;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly locale = inject(LOCALE_ID);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  // Loaded with the first month and reused by the other ones.
  private lists?: Lists;
  // The row just written from a phrase, which stands out for a moment.
  readonly fresh = signal<string | null>(null);
  private freshTimer?: ReturnType<typeof setTimeout>;
  // The month of the rows, to tell a reload of it from the load of another.
  private shownMonth = '';
  // Whether an account or category turned out to be other than the names say.
  private staleNames = false;
  readonly smallScreen = injectSmallScreen();

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  // The one of the address, like 2026-12.
  readonly month = signal('');
  // Those of the month, as the API has them.
  private readonly items = signal<Transaction[]>([]);
  private readonly saves = new Subject<Save | Removal>();
  // Those whose date was corrected here, which may have taken them to another month.
  private readonly redated = new Set<string>();
  // With what is on its way already in them.
  readonly rows = computed<Row[]>(() => {
    const accounts = nameById(this.lists?.accounts ?? []);
    const categories = new Map(this.lists?.categories.map((category) => [category.id, category]));
    const now = today();
    const open = this.cell();
    const deleting = this.deleting();
    const rows = this.items().map((item) => {
      const pending = this.transactionService.corrections().get(item.id);
      const shown: Transaction = pending ? Object.assign({}, item, ...pending.changes) : item;
      const category = categories.get(shown.categoryId);
      // It comes with the category, also with one just chosen and not yet answered.
      const type = (pending && category?.type) || shown.type;
      return {
        ...shown,
        type,
        accountName: accounts.get(shown.accountId) ?? '—',
        categoryName: category?.name ?? '—',
        look: categoryLook(type, category),
        day: shortDay(shown.transactionDate, now, this.locale),
        // Days like 2026-12-24 compare correctly as text.
        ahead: shown.transactionDate > now,
        at: open?.id === item.id ? open.at : shown.transactionDate,
        unsaved: !!pending?.unsaved,
        warn: !!pending?.unsaved && !pending.sending,
      };
    });
    // The month is not loaded again after a correction, so it is put in order here, newest first,
    // without those taken to another month. One not saved stays, whatever its month.
    return rows
      .filter(
        ({ id, at, unsaved }) =>
          !deleting.has(id) &&
          (unsaved || !this.redated.has(id) || open?.id === id || at.startsWith(this.month())),
      )
      .sort((a, b) => b.at.localeCompare(a.at));
  });
  // The button and the search of the address.
  readonly type = signal<CategoryType | ''>('');
  readonly search = signal('');
  // The rows of the month that those two ask for.
  readonly listed = computed(() => {
    const type = this.type();
    const wanted = plain(this.search().trim());
    // With a cell open, or not saved, it stays though it no longer matches.
    return this.rows().filter(
      (row) =>
        row.unsaved ||
        row.id === this.cell()?.id ||
        ((!type || row.type === type) &&
          [row.description, row.accountName, row.categoryName].some((text) =>
            plain(text).includes(wanted),
          )),
    );
  });
  // The listed ones that have happened, and those still ahead, the nearest first.
  readonly happened = computed(() => this.listed().filter((row) => row.at <= today()));
  readonly upcoming = computed(() =>
    this.listed()
      .filter((row) => row.at > today())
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
  // whatever is listed. Only of what the API has, not of what is on its way or was not taken. Summed
  // in whole cents, which add up exactly.
  readonly totals = computed(() => {
    const cents = { INCOME: 0, EXPENSE: 0 };
    const now = today();
    for (const { id, type, amount, transactionDate } of this.items()) {
      // One corrected here may have been saved in another month.
      const here = !this.redated.has(id) || transactionDate.startsWith(this.month());
      if (here && transactionDate <= now) {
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
  // Ids of the transactions deleted, or being deleted, which are off the screen.
  readonly deleting = signal<ReadonlySet<string>>(new Set());

  readonly cell = signal<OpenCell | null>(null);
  // The list of the open cell, when it is one.
  private readonly list = viewChild(MatSelect);
  // The Tab that closed it, which goes on to another cell.
  private tabbed: 1 | -1 | null = null;
  // Rows are told apart by id, so that a reload keeps their elements, and the focus in them.
  readonly byId = (_: number, row: Row): string => row.id;

  readonly types = TYPES;
  // Of the list of categories: the same, without "Tudo".
  readonly categoryGroups = TYPES.slice(1);
  readonly columns = ['description', 'date', 'account', 'category', 'amount', 'actions'];

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.warnUnsaved();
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
        this.warnUnsaved();
        this.cell.set(null);
        this.month.set(month);
        this.load();
      }
    });
    // Whatever was saved or deleted, here or elsewhere.
    // But for what was corrected here, which the rows have already.
    this.accountService.balancesChanged
      .pipe(takeUntilDestroyed())
      .subscribe((by) => by !== this && this.load());
    // One at a time for each row, so that none arrives after a newer one and undoes it. Not stopped
    // with the page: what was corrected is still sent after leaving it.
    this.saves
      .pipe(
        groupBy(({ id }) => id),
        mergeMap((row) =>
          row.pipe(
            concatMap((next) => ('removed' in next ? this.sendRemoval(next) : this.send(next))),
          ),
        ),
      )
      .subscribe();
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
      lists:
        this.lists && !this.staleNames
          ? of(this.lists)
          : forkJoin({
              accounts: this.accountService.list(),
              categories: this.categoryService.list(),
            }),
    }).subscribe({
      next: ({ items, lists }) => {
        this.lists = lists;
        this.staleNames = false;
        this.keepingFocus(() => {
          this.items.set(items);
          this.shownMonth = month;
          this.status.set('ready');
          this.highlight(items);
        });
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
    this.standOut(written!);
  }

  private standOut(id: string): void {
    this.fresh.set(id);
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

  // A phone corrects on the sheet it writes with.
  correctOnSheet(row: Row): void {
    openEntrySheet(this.injector, {
      transaction: row,
      remove: () => this.confirmDelete(row),
      refused: () => this.reloadNames(),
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
    // Another still open is saved here, not as it loses the focus: a row that moves between the
    // press and the release of the button loses the click. What is not taken is not thrown away: it
    // waits to be fixed, or for Esc.
    const open = this.cell();
    const editor = this.editor();
    if (open && editor) {
      // A cell of the same row is opened with what was just saved.
      const sameRow = open.id === row.id;
      if (!this.finish(editor.value, sameRow ? field : undefined)) {
        editor.focus();
      }
      if (sameRow || this.cell()) {
        return;
      }
    }
    // The year is written only when it is not the current one.
    const day = row.transactionDate.startsWith(today().slice(0, 4)) ? 'dd/MM' : 'dd/MM/yyyy';
    const value = {
      description: row.description,
      date: formatDate(row.transactionDate, day, this.locale),
      account: row.accountId,
      category: row.categoryId,
      amount: toAmountText(row.amount),
      // As the field gives them back, not to take old line breaks for a change.
      notes: (row.notes ?? '').replace(/\r\n?/g, '\n'),
    }[field];
    const options = this.cellOptions(row, field);
    this.cell.set({ id: row.id, at: row.at, field, value, options });
    this.tabbed = null;
    this.afterRender(() => {
      const list = this.list();
      if (list) {
        list.focus();
        // It learns which option is chosen only a microtask after it is created: opened before that,
        // it shows the start of the list.
        queueMicrotask(() => list.open());
        return;
      }
      const input = this.editor();
      input?.focus();
      if (field !== 'notes') {
        input?.select();
      } else {
        // At the end of what there is, which a key would replace if selected.
        input?.setSelectionRange(input.value.length, input.value.length);
      }
    });
  }

  // The field of the open cell, when it is not a list.
  private editor(): HTMLInputElement | HTMLTextAreaElement | null {
    return this.host.nativeElement.querySelector('input.edita, textarea.edita');
  }

  // Enter saves and stays on the cell, Tab saves and goes to its neighbor, and Esc gives up. In the
  // notes, Shift and Enter break the line.
  inputKey(event: KeyboardEvent, input: HTMLInputElement | HTMLTextAreaElement): void {
    if (event.key === 'Escape') {
      this.cancelCell();
    } else if (event.key === 'Enter') {
      if (event.isComposing || (event.shiftKey && this.cell()!.field === 'notes')) {
        return;
      }
      event.preventDefault();
      this.finish(input.value, 'stay');
    } else if (event.key === 'Tab') {
      const next = this.neighbor(event.shiftKey ? -1 : 1);
      // At either end of the row the focus goes on by itself, unless what was written is not taken.
      if (next) {
        event.preventDefault();
        this.finish(input.value, next);
      } else if (!this.finish(input.value)) {
        event.preventDefault();
      }
    }
  }

  // Clicking outside saves. Later, as a row moved by a reload loses the focus only until it is given
  // back, and the window left for another keeps it. Where the focus went, as by Tab out of the row,
  // may be in the row that now moves, which would take the focus away.
  leaveCell(
    id: string,
    field: CellField,
    input: HTMLInputElement | HTMLTextAreaElement,
    to: EventTarget | null,
  ): void {
    if (to instanceof HTMLElement) {
      this.afterRender(() => this.giveBackFocus(to));
    }
    queueMicrotask(() => {
      if (this.isOpen(id, field) && document.activeElement !== input) {
        this.finish(input.value);
      }
    });
  }

  // Its reason goes with the next change.
  typeInCell(typed: string): void {
    this.cell.update((cell) => cell && { ...cell, typed, error: undefined });
  }

  // The list has its own keys: Enter chooses, Esc closes it with nothing changed, and Tab chooses
  // the one it is on.
  listKey(event: KeyboardEvent): void {
    if (event.key === 'Tab') {
      event.preventDefault();
      this.tabbed = event.shiftKey ? -1 : 1;
    }
  }

  // However the list closes, what is chosen in it is saved.
  closeList(row: Row, field: CellField, chosen: string): void {
    if (this.isOpen(row.id, field)) {
      const next = this.tabbed && this.neighbor(this.tabbed);
      this.finish(chosen, next || 'stay');
    }
  }

  // By Esc, which leaves the focus on the button it was opened from.
  private cancelCell(): void {
    const { id, field } = this.cell()!;
    this.cell.set(null);
    this.focusCell(id, field);
  }

  // The cell before or after the open one, in its row.
  private neighbor(by: 1 | -1): CellField | undefined {
    const shown = this.columns.filter((column): column is CellField => column in CELL_NAMES);
    // The notes have none.
    const at = shown.indexOf(this.cell()!.field);
    return at < 0 ? undefined : shown[at + by];
  }

  // Saves what the open cell holds, if it changed, closes it, and then focuses its button or opens
  // another cell of the row. false when what was written is not taken: it stays, with the reason.
  private finish(written: string, then?: 'stay' | CellField): boolean {
    const cell = this.cell()!;
    const row = this.rows().find(({ id }) => id === cell.id);
    if (row && written !== cell.value) {
      const change = this.readCell(row, cell.field, written);
      if (typeof change === 'string') {
        this.cell.set({ ...cell, error: change });
        return false;
      }
      if (Object.entries(change).some(([key, value]) => row[key as keyof Change] !== value)) {
        const chosen = cell.options?.find(({ id }) => id === written)?.name;
        this.save({
          id: row.id,
          change,
          written: chosen ?? (written.trim() ? written : 'observação apagada'),
          description: row.description,
        });
      }
    }
    // As it is now, and taken with the cell still open, which keeps it listed and in its place.
    const now = this.rows().find(({ id }) => id === cell.id);
    this.cell.set(null);
    if (then === 'stay') {
      this.focusCell(cell.id, cell.field);
    } else if (then && now) {
      this.openCell(now, then);
    }
    return true;
  }

  // The change that what was written asks for, or why it is not one.
  private readCell(row: Row, field: CellField, written: string): Change | string {
    const text = written.trim();
    switch (field) {
      case 'description':
        return text ? { description: text } : 'Escreva uma descrição.';
      case 'amount':
        return AMOUNT_PATTERN.test(text) && toNumber(text) > 0
          ? { amount: toNumber(text) }
          : 'Não entendi o valor. Escreva como 1.250,00.';
      case 'date': {
        // "hoje" and "ontem" count from today, and a day without its year from the one it had.
        const from = /^(hoje|ontem)$/i.test(text) ? today() : row.transactionDate;
        const read = readPhrase(text, [], from);
        if (!text || read.description || read.amount !== null || read.date === null) {
          return 'Não entendi a data. Escreva como 15/01.';
        }
        return read.date < '1900-01-01'
          ? 'Use uma data de 1900 em diante.'
          : { transactionDate: read.date };
      }
      case 'account':
        return { accountId: written };
      case 'category':
        return { categoryId: written };
      case 'notes':
        // As written, line breaks and all.
        return { notes: text ? written : null };
    }
  }

  // Shows the change at once, and sends it in its turn.
  private save(save: Save): void {
    this.correct(save.id, (correction) => {
      const { saved, changes, ...rest } = correction ?? {
        // A month loaded since may be without what is being undone.
        saved: this.items().find(({ id }) => id === save.id) ?? save.undoes!,
        changes: [],
      };
      return { ...rest, saved, changes: [...changes, save.change] };
    });
    this.saves.next(save);
  }

  // A change of nothing, which takes along what was not saved, as the row has it by then.
  sendAgain({ id, description }: Row): void {
    this.correct(id, (correction) => ({ ...correction!, sending: true }));
    this.save({ id, change: {}, written: '', description, again: true });
    // The button goes away with the warning.
    this.focusCell(id, 'description');
  }

  private send(save: Save): Observable<unknown> {
    const { id, change, written, description, undoes, again } = save;
    return defer(() => {
      const correction = this.transactionService.corrections().get(id);
      // Dropped meanwhile, as one before it was refused.
      if (!correction?.changes.includes(change)) {
        return EMPTY;
      }
      // As the API has it: newer in the row, after a load, or else as it was last answered.
      const had = this.items().find((item) => item.id === id) ?? correction.saved;
      // With the earlier ones that were not saved, which this takes along.
      const taken = correction.changes.slice(0, correction.changes.indexOf(change) + 1);
      // What "Desfazer" gives back: the fields of this correction, as they were before it. What is
      // sent again gives back all that it takes.
      const before: Transaction = again ? had : Object.assign({}, had, ...taken.slice(0, -1));
      const back: Change = Object.fromEntries(
        Object.keys(again ? Object.assign({}, ...taken) : change).map((key) => [
          key,
          before[key as keyof Change],
        ]),
      );
      // The whole of it, notes included.
      return this.transactionService.update(id, Object.assign({}, had, ...taken), this).pipe(
        tap((saved) => {
          this.keepingFocus(() => this.answered(id, taken, saved));
          // A load still on its way may have been answered from before this save, and a month
          // loaded without this one may be the one it is back in.
          if ((this.request && !this.request.closed) || !this.onScreen(id)) {
            this.load();
          }
          if (again) {
            this.standOut(id);
          }
          this.tell(() =>
            undoes
              ? this.entries.notify(`Desfeito: ${saved.description}.`)
              : this.entries.announceCorrection(
                  saved,
                  () => this.undo(saved, back),
                  again ? 'Salvo' : 'Corrigido',
                ),
          );
        }),
        catchError((error: HttpErrorResponse) => {
          // Without an answer, or with an error of the service, it is kept, to be sent again.
          const kept = error.status === 0 || error.status >= 500;
          const detail: string = error.error?.detail ?? '';
          const field = UNUSABLE[detail];
          const typed =
            again && !field
              ? correction.unsaved!.filter(Boolean).map((text) => `“${this.values.redact(text)}”`)
              : [];
          this.keepingFocus(() => {
            if (kept) {
              this.keep(save);
            } else if (detail === 'Transaction not found') {
              this.remove(id);
            } else if (field) {
              this.refuse(id, taken, field);
            } else {
              this.answered(id, again ? taken : [change]);
            }
          });
          if (field && !this.destroyRef.destroyed) {
            this.reloadNames();
          }
          // The row says it, when it is there to be seen.
          if (kept && !this.destroyRef.destroyed && this.onScreen(id)) {
            return EMPTY;
          }
          const what = undoes
            ? `Não deu para desfazer “${description}”.`
            : again
              ? `Não foi salvo em ${description}${typed.length ? `: ${typed.join(', ')}` : ''}.`
              : `“${this.values.redact(written)}” não foi salvo em ${description}.`;
          // It has what was typed, which the row may no longer show.
          this.alarm(`${what} ${saveFailure(error)}`);
          return EMPTY;
        }),
      );
    });
  }

  // For the lists to offer what there is now.
  private reloadNames(): void {
    this.staleNames = true;
    this.load();
  }

  // While another month loads, or failed to, the rows are not on screen.
  private onScreen(id: string): boolean {
    return this.shownMonth === this.month() && this.items().some((item) => item.id === id);
  }

  // Their rows are about to leave the screen, which would look as if all had gone well.
  private warnUnsaved(): void {
    const unsaved =
      this.shownMonth === this.month() ? this.rows().filter((row) => row.unsaved) : [];
    if (unsaved.length > 0) {
      this.alarm(
        unsaved.length === 1
          ? `A correção de ${unsaved[0].description} não foi salva.`
          : `${unsaved.length} correções não foram salvas.`,
      );
    }
  }

  // Stays until closed, and holds back the notices of what went well.
  private alarm(message: string): void {
    const failure = this.snackBar.open(message, 'Fechar');
    this.failure = failure;
    const closed = (): void => {
      if (this.failure === failure) {
        this.failure = undefined;
      }
    };
    // Already on "Fechar": what is said while it leaves the screen would wait for nothing.
    failure.onAction().subscribe(closed);
    failure.afterDismissed().subscribe(closed);
  }

  // Only what the correction changed, in the turn of its row like any other.
  private undo(saved: Transaction, change: Change): void {
    const { id, description } = saved;
    this.save({ id, change, written: '', description, undoes: saved });
  }

  // What failed stays on screen until closed: the next word waits for that.
  private tell(say: () => void): void {
    if (this.failure) {
      this.failure.onAction().subscribe(say);
    } else {
      say();
    }
  }

  // What the server did not take stays in the row, with what was written in it.
  private keep({ id, change, written, again }: Save): void {
    // None when it was corrected meanwhile on the sheet.
    this.correct(
      id,
      (correction) =>
        correction && {
          ...correction,
          sending: false,
          changes: again
            ? correction.changes.filter((other) => other !== change)
            : correction.changes,
          unsaved: again ? correction.unsaved : [...(correction.unsaved ?? []), written],
        },
    );
  }

  // Takes the refused account or category out of what was sent. The rest that went along is kept,
  // to be sent again. With none of it changing that one, it was changed elsewhere: all of it goes.
  private refuse(id: string, taken: Change[], field: 'accountId' | 'categoryId'): void {
    const own = taken.some((change) => field in change);
    taken.forEach((change) =>
      (own ? [field] : (Object.keys(change) as (keyof Change)[])).forEach(
        (key) => delete change[key],
      ),
    );
    this.correct(id, (correction) => {
      if (!correction) {
        return undefined;
      }
      const { saved, unsaved = [] } = correction;
      const changes = correction.changes.filter(
        (change) => !taken.includes(change) || Object.keys(change).length > 0,
      );
      const left = changes.some((change) => taken.includes(change));
      return changes.length > 0
        ? { saved, changes, unsaved: left ? unsaved : undefined }
        : undefined;
    });
  }

  // Excluded elsewhere: there is no row left to keep anything in.
  private remove(id: string): void {
    if (this.cell()?.id === id) {
      this.cell.set(null);
    }
    this.items.update((items) => items.filter((item) => item.id !== id));
    this.correct(id, () => undefined);
  }

  // Takes out what is done with: saved, or refused, which leaves the row as the API has it.
  private answered(id: string, done: Change[], saved?: Transaction): void {
    if (saved) {
      if (done.some((change) => change.transactionDate)) {
        this.redated.add(id);
      }
      this.items.update((items) => items.map((item) => (item.id === id ? saved : item)));
    }
    this.correct(id, (correction) => {
      const changes = correction?.changes.filter((other) => !done.includes(other)) ?? [];
      // Saved, or refused on being sent again, none of those that failed is left.
      const over = saved || correction?.sending;
      return changes.length === 0
        ? undefined
        : over
          ? { saved: saved ?? correction!.saved, changes }
          : { ...correction!, changes };
    });
  }

  private correct(id: string, to: (correction?: Correction) => Correction | undefined): void {
    this.transactionService.corrections.update((all) => {
      const rest = new Map(all);
      const correction = to(all.get(id));
      if (correction) {
        rest.set(id, correction);
      } else {
        rest.delete(id);
      }
      return rest;
    });
  }

  // A row that changes place takes the focus off its cell, or off itself on a phone, which is given
  // back.
  private keepingFocus(change: () => void): void {
    const focused = this.host.nativeElement.querySelector<HTMLElement>(
      '.cell :focus, .items .row:focus',
    );
    change();
    if (focused) {
      this.afterRender(() => this.giveBackFocus(focused));
    }
  }

  private giveBackFocus(to: HTMLElement): void {
    if (document.activeElement === document.body) {
      // Drawn anew, when its row went to the other card.
      const again = to.isConnected
        ? to
        : this.host.nativeElement.querySelector<HTMLElement>(`[data-cell="${to.dataset['cell']}"]`);
      again?.focus();
    }
  }

  private focusCell(id: string, field: CellField): void {
    this.afterRender(() =>
      this.host.nativeElement.querySelector<HTMLElement>(`[data-cell="${id} ${field}"]`)?.focus(),
    );
  }

  private afterRender(run: () => void): void {
    afterNextRender(run, { injector: this.injector });
  }

  ofType(options: NonNullable<OpenCell['options']>, type: string): typeof options {
    return options.filter((option) => option.type === type);
  }

  // Those in use, and the one it already has, even if archived. A category of the other type is
  // there too, and changes the type with it.
  private cellOptions(row: Row, field: CellField): OpenCell['options'] {
    const { accounts, categories } = this.lists!;
    const options =
      field === 'account'
        ? accounts.filter(({ id, active }) => active || id === row.accountId)
        : field === 'category'
          ? categories.filter(({ id, active }) => active || id === row.categoryId)
          : undefined;
    return options?.map(({ id, name, type, active }) => ({
      id,
      type,
      name: active ? name : `${name} (arquivada)`,
    }));
  }

  confirmDelete(row: Row): void {
    // The API writes none anew with an archived account or category: deleting such a row has no way
    // back, and is asked about first.
    const { accounts, categories } = this.lists!;
    const archived = [
      accounts.find(({ id }) => id === row.accountId),
      categories.find(({ id }) => id === row.categoryId),
    ].some((used) => used?.active === false);
    if (!archived) {
      this.delete(row, false);
      return;
    }
    // The focus takes a moment to reach the dialog, and until then a second Enter clicks
    // the same button again.
    if (this.dialog.getDialogById('delete')) {
      return;
    }
    this.dialog
      .open<DeleteTransactionDialog, Transaction, boolean>(DeleteTransactionDialog, {
        id: 'delete',
        data: row,
        role: 'alertdialog',
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          this.delete(row, true);
        }
      });
  }

  // The row leaves at once, and the focus goes to the trash can of the next one, or of the one before
  // the last; on a phone, to the row itself. Sent in the turn of the row, after what was corrected
  // in it.
  private delete(row: Row, final: boolean): void {
    if (this.deleting().has(row.id)) {
      return;
    }
    // The trash cans of a table, or the rows of a phone, which have none.
    const all = [...this.host.nativeElement.querySelectorAll<HTMLElement>('.lixo, .items .row')];
    const at = all.findIndex((other) => other.dataset['cell']?.startsWith(`${row.id} `));
    const next = (all[at + 1] ?? all[at - 1])?.dataset['cell'];
    // Deleted from the sheet, which has nothing left to show.
    this.dialog.getDialogById('entry')?.close();
    this.deleting.update((ids) => new Set(ids).add(row.id));
    this.saves.next({ id: row.id, removed: row, final });
    this.afterRender(() =>
      this.host.nativeElement.querySelector<HTMLElement>(`[data-cell="${next}"]`)?.focus(),
    );
  }

  private sendRemoval({ id, removed, final }: Removal): Observable<unknown> {
    // The change is announced, which reloads the month.
    return this.transactionService.delete(id).pipe(
      tap(() => {
        this.remove(id);
        this.tell(() =>
          final
            ? this.entries.notify(`Excluído: ${removed.description}.`)
            : this.entries.announceRemoval(removed.description, () =>
                this.entries.restore(removed),
              ),
        );
      }),
      catchError(({ status }: HttpErrorResponse) => {
        if (status === 404) {
          this.remove(id);
          this.entries.notify('Esse lançamento já tinha sido excluído.');
        } else {
          this.deleting.update((ids) => new Set([...ids].filter((item) => item !== id)));
          this.entries.notify('O lançamento não foi excluído. Tente de novo.');
        }
        return EMPTY;
      }),
    );
  }
}
