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
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NavigationEnd, NavigationSkipped, Router, RouterLink } from '@angular/router';
import { filter, take, takeUntil } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { IconComponent } from '../../shared/icon.component';
import { plain } from '../../shared/plain';
import { today, yesterday } from '../../shared/today';
import { EntryService, Lists } from './entry.service';
import { saveFailure, UNUSABLE } from './save-failure';
import { byUse } from './suggest';
import { Transaction, TransactionData, TransactionService } from './transaction.service';

// In cents: 99.999.999,99, which the sentence still has room for.
const MAX_CENTS = 9_999_999_999;

type Part = 'category' | 'date' | 'account';

// A transaction of the list, to be corrected on the sheet.
export interface Correcting {
  transaction: Transaction;
  // Deletes it as the list does, which closes the sheet.
  remove: () => void;
  // Its account or category turned out to be other than the list says.
  refused: () => void;
}

// The full screen where a phone writes or corrects a transaction, as a sentence whose parts are
// tapped to change.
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
  // None while writing a new one.
  readonly correcting = inject<Correcting | null>(MAT_DIALOG_DATA, { optional: true });
  // As it was when the sheet opened.
  private readonly was = this.correcting?.transaction;

  readonly keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'];
  readonly lists = signal<Lists | null>(null);
  readonly failed = signal(false);
  readonly saving = signal(false);
  readonly failure = signal('');
  readonly cents = signal(0);
  readonly income = signal(false);
  readonly description = signal('');
  readonly notes = signal('');
  // Whether the field of the notes is in the place of "O que foi?".
  readonly noting = signal(false);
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
      // With the one it has, even if archived: or another would take its place unasked.
      (this.lists()?.categories ?? []).filter(
        ({ id, active, type }) => (active || id === this.was?.categoryId) && type === this.type(),
      ),
      this.usedCategories(),
    ),
  );
  readonly accounts = computed(() =>
    byUse(
      (this.lists()?.accounts ?? []).filter(
        ({ id, active }) => active || id === this.was?.accountId,
      ),
      this.usedAccounts(),
    ),
  );
  // A correction is filled with what the transaction has, and suggests nothing.
  readonly category = computed(() =>
    chosen(this.categories(), this.pickedCategory(), this.was ? [] : this.usedCategories()),
  );
  readonly account = computed(() =>
    chosen(this.accounts(), this.pickedAccount(), this.was ? [] : this.usedAccounts()),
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
    // What is being corrected, or else what was left unfinished.
    const draft = this.was
      ? {
          ...this.was,
          userId: this.userId,
          cents: toCents(this.was.amount),
          income: this.was.type === 'INCOME',
          date: this.was.transactionDate,
        }
      : this.transactionService.draft();
    if (draft && draft.userId === this.userId) {
      this.cents.set(draft.cents ?? 0);
      this.income.set(draft.income ?? false);
      this.description.set(draft.description ?? '');
      this.notes.set(draft.notes ?? '');
      this.date.set(draft.date ?? today());
      this.pickedCategory.set(draft.categoryId ?? null);
      this.pickedAccount.set(draft.accountId ?? null);
    }
    // Correcting leaves the draft of "Anotar" as it is.
    if (!this.was) {
      this.transactionService.draft.set(null);
    }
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
    // A transaction may be above what the keys write: erasing goes on working.
    if (key === '⌫' || next <= MAX_CENTS) {
      this.cents.set(next);
      this.failure.set('');
    }
  }

  describe(description: string): void {
    this.description.set(description);
    this.failure.set('');
  }

  writeNotes(notes: string): void {
    this.notes.set(notes);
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
    const was = this.was;
    const description = this.description();
    const notes = this.notes();
    const data: TransactionData = {
      accountId: this.account()!.id,
      categoryId: this.category()!.id,
      // With nothing written, the category says what it was. What was left as it was goes as it
      // was: trimmed, or back from cents, it might not be the same.
      description:
        description === was?.description
          ? description
          : description.trim() || this.category()!.name,
      amount: was && this.cents() === toCents(was.amount) ? was.amount : this.cents() / 100,
      transactionDate: this.date(),
      // As written, line breaks and all. Only blanks are none, unless they already were there.
      notes: notes.trim() || notes === was?.notes ? notes : null,
    };
    if (
      was &&
      Object.entries(data).every(([key, value]) => was[key as keyof typeof data] === value)
    ) {
      this.dialogRef.close();
      return;
    }
    const type = this.type();
    this.failure.set('');
    this.setSaving(true);
    const sent = was
      ? this.transactionService.update(was.id, data)
      : this.transactionService.create(data);
    sent.subscribe({
      next: (saved) => {
        this.transactionService.written.set(saved.id);
        if (was) {
          this.forgetUnsaved(was.id);
          this.entries.announceCorrection(saved, () => this.entries.putBack(was));
        } else {
          this.entries.announce(saved.id, data, type);
        }
        this.dialogRef.close();
      },
      error: (error: HttpErrorResponse) => {
        const reason = saveFailure(error);
        this.setSaving(false);
        this.failure.set(reason);
        // Both ask again for what there is now, as the list of a computer does.
        if (this.correcting && UNUSABLE[error.error?.detail]) {
          this.load();
          this.correcting.refused();
        }
        // Left meanwhile, by the back button: said in a notice, which stays.
        if (this.gone) {
          this.keep();
          const what = was
            ? `A correção de ${was.description} não foi salva.`
            : `“${data.description}” não foi anotado.`;
          this.snackBar.open(`${what} ${reason}`, 'Fechar');
        }
      },
    });
  }

  // What the table of a wider window had yet to save is in what was just sent, and would go on
  // showing over it.
  private forgetUnsaved(id: string): void {
    this.transactionService.corrections.update((all) => {
      const rest = new Map(all);
      rest.delete(id);
      return rest;
    });
  }

  // A correction left unsaved is given up: the transaction is there as it was.
  private keep(): void {
    if (this.was) {
      return;
    }
    this.transactionService.draft.set({
      userId: this.userId,
      cents: this.cents(),
      income: this.income(),
      description: this.description(),
      notes: this.notes(),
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

function toCents(amount: number): number {
  return Math.round(amount * 100);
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

export function openEntrySheet(injector: Injector, correcting?: Correcting): void {
  const dialog = injector.get(MatDialog);
  if (dialog.getDialogById('entry')) {
    return;
  }
  const sheet = dialog.open<EntrySheetComponent, Correcting, boolean>(EntrySheetComponent, {
    id: 'entry',
    data: correcting,
    ariaLabelledBy: 'entry-title',
    autoFocus: 'dialog',
    // Back to the row that opened it, or to the button of the tabs. Named, as a tap does not give a
    // button the focus on every phone.
    restoreFocus: correcting ? `[data-cell="${correcting.transaction.id} row"]` : 'app-tabs .add',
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
