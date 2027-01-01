import { CurrencyPipe, formatDate, Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NavigationEnd, NavigationSkipped, Router, RouterLink } from '@angular/router';
import { filter, take, takeUntil } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { IconComponent } from '../../shared/icon.component';
import { plain } from '../../shared/plain';
import { today, yesterday } from '../../shared/today';
import { EntryService, Lists } from './entry.service';
import { saveFailure } from './save-failure';
import { byUse } from './suggest';
import { TransactionData, TransactionService } from './transaction.service';

// In cents: 99.999.999,99, which the sentence still has room for.
const MAX_CENTS = 9_999_999_999;

type Part = 'category' | 'date' | 'account';

// The full screen where a phone writes a transaction, as a sentence whose parts are tapped to change.
@Component({
  selector: 'app-entry-sheet',
  imports: [CurrencyPipe, IconComponent, MatButtonModule, MatDialogModule, RouterLink],
  templateUrl: './entry-sheet.component.html',
  styleUrl: './entry-sheet.component.scss',
})
export class EntrySheetComponent {
  private readonly entries = inject(EntryService);
  private readonly transactionService = inject(TransactionService);
  private readonly dialogRef = inject(MatDialogRef);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(LOCALE_ID);
  private readonly userId = inject(AuthService).user()?.id;
  private gone = false;

  readonly keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'];
  readonly lists = signal<Lists | null>(null);
  readonly failed = signal(false);
  readonly saving = signal(false);
  readonly failure = signal('');
  readonly cents = signal(0);
  readonly income = signal(false);
  readonly description = signal('');
  readonly date = signal(today());
  // The part whose options are above the keys.
  readonly part = signal<Part>('category');
  private readonly pickedCategory = signal<string | null>(null);
  private readonly pickedAccount = signal<string | null>(null);

  private readonly type = computed(() => (this.income() ? 'INCOME' : 'EXPENSE'));
  private readonly usedCategories = computed(() =>
    (this.lists()?.recent ?? []).map(({ categoryId }) => categoryId),
  );
  private readonly usedAccounts = computed(() =>
    (this.lists()?.recent ?? []).map(({ accountId }) => accountId),
  );
  // The most used first.
  readonly categories = computed(() =>
    byUse(
      (this.lists()?.categories ?? []).filter(({ active, type }) => active && type === this.type()),
      this.usedCategories(),
    ),
  );
  readonly accounts = computed(() =>
    byUse(
      (this.lists()?.accounts ?? []).filter(({ active }) => active),
      this.usedAccounts(),
    ),
  );
  readonly category = computed(() =>
    chosen(this.categories(), this.pickedCategory(), this.usedCategories()),
  );
  readonly account = computed(() =>
    chosen(this.accounts(), this.pickedAccount(), this.usedAccounts()),
  );
  // "na Carteira", "no Nubank".
  readonly at = computed(() =>
    /^(conta|carteira|poupanca|reserva|caixa)\b/.test(plain(this.account()?.name ?? ''))
      ? 'na'
      : 'no',
  );

  readonly today = today();
  readonly yesterday = yesterday(this.today);
  readonly day = computed(() => {
    const date = this.date();
    if (date === this.today) {
      return 'hoje';
    }
    if (date === this.yesterday) {
      return 'ontem';
    }
    const sameYear = date.slice(0, 4) === this.today.slice(0, 4);
    return `em ${formatDate(date, sameYear ? "d 'de' MMMM" : "d 'de' MMMM 'de' y", this.locale)}`;
  });
  readonly ready = computed(
    () => !this.saving() && this.cents() > 0 && !!this.category() && !!this.account(),
  );

  constructor() {
    // However it is closed, by ×, Esc or "back", what was filled in waits for the next time. Not while
    // it saves: what was sent is only kept if that fails.
    this.destroyRef.onDestroy(() => {
      this.gone = true;
      if (!this.saving()) {
        this.keep();
      }
    });
    const draft = this.transactionService.draft();
    if (draft && draft.userId === this.userId) {
      this.cents.set(draft.cents ?? 0);
      this.income.set(draft.income ?? false);
      this.description.set(draft.description ?? '');
      this.date.set(draft.date ?? today());
      this.pickedCategory.set(draft.categoryId ?? null);
      this.pickedAccount.set(draft.accountId ?? null);
    }
    this.transactionService.draft.set(null);
    this.load();
  }

  load(): void {
    this.failed.set(false);
    this.entries
      .lists()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lists) => this.lists.set(lists),
        error: () => this.failed.set(true),
      });
  }

  press(key: string): void {
    const next = key === '⌫' ? Math.floor(this.cents() / 10) : Number(`${this.cents()}${key}`);
    if (next <= MAX_CENTS) {
      this.cents.set(next);
      this.failure.set('');
    }
  }

  describe(description: string): void {
    this.description.set(description);
    this.failure.set('');
  }

  swapType(): void {
    this.income.update((income) => !income);
    this.part.set('category');
    this.failure.set('');
  }

  pick(part: 'category' | 'account', id: string): void {
    (part === 'category' ? this.pickedCategory : this.pickedAccount).set(id);
    this.failure.set('');
  }

  // A date field may be emptied, or hold a year still being typed.
  pickDate(date: string): void {
    if (date >= '1900-01-01') {
      this.date.set(date);
      this.failure.set('');
    }
  }

  openCalendar(field: HTMLInputElement): void {
    try {
      field.showPicker();
    } catch {
      // Without it, or refused: the field itself opens the calendar of a phone.
    }
  }

  // The link goes on to the account form, which takes the place of the sheet in the history.
  addAccount(): void {
    this.dialogRef.close(true);
  }

  save(): void {
    // Also what keeps a second tap from writing it twice.
    if (!this.ready()) {
      return;
    }
    const data: TransactionData = {
      accountId: this.account()!.id,
      categoryId: this.category()!.id,
      // With nothing written, the category says what it was.
      description: this.description().trim() || this.category()!.name,
      amount: this.cents() / 100,
      transactionDate: this.date(),
      notes: null,
    };
    const type = this.type();
    this.failure.set('');
    this.setSaving(true);
    this.transactionService.create(data).subscribe({
      next: (saved) => {
        this.transactionService.written.set(saved.id);
        this.entries.announce(saved.id, data, type);
        this.dialogRef.close();
      },
      error: (error: HttpErrorResponse) => {
        const reason = saveFailure(error);
        this.setSaving(false);
        this.failure.set(reason);
        // Left meanwhile, by the back button: said in a notice, which stays.
        if (this.gone) {
          this.keep();
          this.snackBar.open(`“${data.description}” não foi anotado. ${reason}`, 'Fechar');
        }
      },
    });
  }

  private keep(): void {
    this.transactionService.draft.set({
      userId: this.userId,
      cents: this.cents(),
      income: this.income(),
      description: this.description(),
      // "hoje" goes on being the day it is when the sheet opens again.
      date: this.date() === this.today ? undefined : this.date(),
      categoryId: this.pickedCategory(),
      accountId: this.pickedAccount(),
    });
  }

  // It does not close while it saves, not to lose what was typed if that fails.
  private setSaving(saving: boolean): void {
    this.saving.set(saving);
    this.dialogRef.disableClose = saving;
  }
}

// What was tapped, or else the most used one, or the only one there is. With none of these, it is
// for the person to choose.
function chosen<T extends { id: string }>(
  options: T[],
  picked: string | null,
  used: string[],
): T | undefined {
  const [first] = options;
  return (
    options.find(({ id }) => id === picked) ??
    (first && (options.length === 1 || used.includes(first.id)) ? first : undefined)
  );
}

export function openEntrySheet(injector: Injector): void {
  const dialog = injector.get(MatDialog);
  if (dialog.getDialogById('entry')) {
    return;
  }
  const sheet = dialog.open<EntrySheetComponent, unknown, boolean>(EntrySheetComponent, {
    id: 'entry',
    ariaLabelledBy: 'entry-title',
    autoFocus: 'dialog',
    restoreFocus: 'app-tabs .add',
    width: '100vw',
    maxWidth: '100vw',
    height: '100dvh',
    maxHeight: '100dvh',
    panelClass: 'entry-sheet',
  });
  addHistoryStep(injector, sheet);
}

// Gives the sheet a step of its own in the history, so that "back" closes it and the screen underneath
// stays. Closing it any other way takes that step away.
function addHistoryStep(
  injector: Injector,
  sheet: MatDialogRef<EntrySheetComponent, boolean>,
): void {
  const location = injector.get(Location);
  const router = injector.get(Router);
  const state = () => location.getState() as { sheet?: boolean } | null;
  const add = () => location.go(location.path(true), '', { ...state(), sheet: true });
  // Opened by its address, the navigation is still on its way and would write over the step.
  if (router.currentNavigation()) {
    router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd || event instanceof NavigationSkipped),
        take(1),
        takeUntil(sheet.afterClosed()),
      )
      .subscribe(add);
  } else {
    add();
  }
  // Closed to go to another screen, that one takes the place of the step.
  sheet.afterClosed().subscribe((leaving) => {
    if (!leaving && state()?.sheet) {
      location.back();
    }
  });
}
