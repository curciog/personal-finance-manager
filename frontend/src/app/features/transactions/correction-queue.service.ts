import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarRef, TextOnlySnackBar } from '@angular/material/snack-bar';
import {
  catchError,
  concatMap,
  defer,
  EMPTY,
  groupBy,
  mergeMap,
  Observable,
  Subject,
  tap,
} from 'rxjs';
import { HiddenValues } from '../../core/hidden-values';
import { Account } from '../accounts/account.service';
import { Category } from '../categories/category.service';
import { DeleteTransactionDialog } from './delete-transaction.dialog';
import { EntryService } from './entry.service';
import { saveFailure, UNUSABLE } from './save-failure';
import {
  Correction,
  Transaction,
  TransactionData,
  TransactionService,
} from './transaction.service';

// What a cell changes in its transaction.
export type Change = Partial<TransactionData>;

// A change to send, and how to say it should it fail.
export interface Save {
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
  removed: Transaction;
  // With no way back, and so no "Desfazer".
  final: boolean;
}

// What the queue asks of the page that shows the rows.
export interface CorrectionScreen {
  // The transaction as the month on hand has it, if it is of it.
  held(id: string): Transaction | undefined;
  // `redated` when its date was among what was saved, which may take it to another month.
  replace(saved: Transaction, redated: boolean): void;
  // Gone from the API: nothing of it stays, an open cell included.
  drop(id: string): void;
  // Whether its row is there to be seen.
  onScreen(id: string): boolean;
  // Makes a change to the rows without losing the focus in them.
  keepingFocus(change: () => void): void;
  // Loads the month again after a save, if what is on hand may be behind.
  catchUp(id: string): void;
  standOut(id: string): void;
  reloadNames(): void;
  lists(): { accounts: Account[]; categories: Category[] };
  // Asked before a row leaves: what it returns gives the focus to its neighbor.
  leaving(id: string): () => void;
}

// What is sent to the API from the rows of a page, and what becomes of each: saved, kept to be sent
// again, refused, undone or deleted. Provided by the page.
@Injectable()
export class CorrectionQueueService {
  private readonly transactionService = inject(TransactionService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly entries = inject(EntryService);
  private readonly values = inject(HiddenValues);
  // That of the page.
  private readonly destroyRef = inject(DestroyRef);
  private screen!: CorrectionScreen;
  // The notice of what was not saved, while it is on screen.
  private failure?: MatSnackBarRef<TextOnlySnackBar>;
  private readonly saves = new Subject<Save | Removal>();
  // Ids of the transactions deleted, or being deleted, which are off the screen.
  readonly deleting = signal<ReadonlySet<string>>(new Set());

  constructor() {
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

  connect(screen: CorrectionScreen): void {
    this.screen = screen;
  }

  // Shows the change at once, and sends it in its turn.
  save(save: Save): void {
    this.correct(save.id, (correction) => {
      const { saved, changes, ...rest } = correction ?? {
        // A month loaded since may be without what is being undone.
        saved: this.screen.held(save.id) ?? save.undoes!,
        changes: [],
      };
      return { ...rest, saved, changes: [...changes, save.change] };
    });
    this.saves.next(save);
  }

  // A change of nothing, which takes along what was not saved, as the row has it by then.
  sendAgain({ id, description }: Transaction): void {
    this.correct(id, (correction) => ({ ...correction!, sending: true }));
    this.save({ id, change: {}, written: '', description, again: true });
  }

  confirmDelete(row: Transaction): void {
    // The API writes none anew with an archived account or category: deleting such a row has no way
    // back, and is asked about first.
    const { accounts, categories } = this.screen.lists();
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

  // Their rows are about to leave the screen, which would look as if all had gone well.
  warnUnsaved(unsaved: Transaction[]): void {
    if (unsaved.length > 0) {
      this.alarm(
        unsaved.length === 1
          ? `A correção de ${unsaved[0].description} não foi salva.`
          : `${unsaved.length} correções não foram salvas.`,
      );
    }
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
      const had = this.screen.held(id) ?? correction.saved;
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
          this.screen.keepingFocus(() => this.answered(id, taken, saved));
          this.screen.catchUp(id);
          if (again) {
            this.screen.standOut(id);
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
          this.screen.keepingFocus(() => {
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
            this.screen.reloadNames();
          }
          // The row says it, when it is there to be seen.
          if (kept && !this.destroyRef.destroyed && this.screen.onScreen(id)) {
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
    this.screen.drop(id);
    this.correct(id, () => undefined);
  }

  // Takes out what is done with: saved, or refused, which leaves the row as the API has it.
  private answered(id: string, done: Change[], saved?: Transaction): void {
    if (saved) {
      this.screen.replace(
        saved,
        done.some((change) => change.transactionDate),
      );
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

  // The row leaves at once. Sent in the turn of the row, after what was corrected in it.
  private delete(row: Transaction, final: boolean): void {
    if (this.deleting().has(row.id)) {
      return;
    }
    const giveFocus = this.screen.leaving(row.id);
    // Deleted from the sheet, which has nothing left to show.
    this.dialog.getDialogById('entry')?.close();
    this.deleting.update((ids) => new Set(ids).add(row.id));
    this.saves.next({ id: row.id, removed: row, final });
    giveFocus();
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
