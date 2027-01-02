import { DOCUMENT, formatCurrency, formatDate } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, LOCALE_ID } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { forkJoin, map, Observable } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { HiddenValues } from '../../core/hidden-values';
import { readMonth } from '../../shared/month';
import { Account, AccountService } from '../accounts/account.service';
import { Category, CategoryService, CategoryType } from '../categories/category.service';
import { saveFailure } from './save-failure';
import {
  Transaction,
  TransactionData,
  TransactionService,
  Unrestored,
} from './transaction.service';

// What a new transaction is written against.
export interface Lists {
  accounts: Account[];
  categories: Category[];
  // The 100 latest, newest first.
  recent: Transaction[];
}

// What the window of a computer and the sheet of a phone share.
@Injectable({ providedIn: 'root' })
export class EntryService {
  private readonly transactionService = inject(TransactionService);
  private readonly accountService = inject(AccountService);
  private readonly categoryService = inject(CategoryService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly values = inject(HiddenValues);
  private readonly locale = inject(LOCALE_ID);
  private readonly auth = inject(AuthService);

  constructor() {
    // Closing or reloading the tab would lose what is not written again yet: the browser asks first.
    const window = inject(DOCUMENT).defaultView;
    const ask = (event: Event): void => {
      if (this.transactionService.unrestored().length > 0) {
        event.preventDefault();
      }
    };
    window?.addEventListener('beforeunload', ask);
    inject(DestroyRef).onDestroy(() => window?.removeEventListener('beforeunload', ask));
  }

  // Writes a deleted transaction again, with the same data. Until the API has it, it is kept.
  restore(data: TransactionData): void {
    const unrestored = this.transactionService.unrestored;
    const before = unrestored().find((entry) => entry.data === data);
    if (before?.sending) {
      return;
    }
    // In its place in the list, or added to it; gone when nothing is given.
    const keep = (next?: Unrestored): void =>
      unrestored.update((all) =>
        all.some((entry) => entry.data === data)
          ? all.flatMap((entry) => (entry.data !== data ? [entry] : next ? [next] : []))
          : next
            ? [...all, next]
            : all,
      );
    const entry = { userId: before ? before.userId : this.auth.user()?.id, data };
    keep({ ...entry, reason: before?.reason, sending: true });
    this.transactionService.create(data).subscribe({
      next: ({ id }) => {
        keep();
        this.transactionService.written.set(id);
        this.notify(`Desfeito: ${data.description}.`);
      },
      error: (error: HttpErrorResponse) =>
        keep({ ...entry, reason: saveFailure(error), sending: false }),
    });
  }

  lists(): Observable<Lists> {
    return forkJoin({
      accounts: this.accountService.list(),
      categories: this.categoryService.list(),
      recent: this.transactionService.list(0, 100).pipe(map(({ items }) => items)),
    });
  }

  // "Anotado: …", with the way back. `undone` runs after "Desfazer" deleted it.
  announce(id: string, data: TransactionData, type: CategoryType, undone?: () => void): void {
    const { description, amount, transactionDate } = data;
    const said = [description];
    if (!this.values.hidden()) {
      const money = formatCurrency(amount, this.locale, 'R$', 'BRL');
      said.push(type === 'INCOME' ? `+ ${money}` : money);
    }
    said.push(...this.elsewhere(transactionDate));
    this.offerUndo(`Anotado: ${said.join(', ')}.`, () => this.undo(id, description, undone));
  }

  // "Corrigido: …", or "Salvo: …" for what was sent again, with the way back, which is the caller's.
  announceCorrection(
    { description, transactionDate }: Transaction,
    undo: () => void,
    done: 'Corrigido' | 'Salvo' = 'Corrigido',
  ): void {
    const said = [description, ...this.elsewhere(transactionDate)];
    this.offerUndo(`${done}: ${said.join(', ')}.`, undo);
  }

  // "Excluído: …", with the way back, which is the caller's.
  announceRemoval(description: string, undo: () => void): void {
    this.offerUndo(`Excluído: ${description}.`, undo);
  }

  // "Desfazer" of a correction made on the sheet, which writes the transaction as it was.
  putBack(was: Transaction): void {
    this.transactionService.update(was.id, was).subscribe({
      next: () => this.notify(`Desfeito: ${was.description}.`),
      // Stays until closed: the transaction is left as it was corrected.
      error: (error: HttpErrorResponse) =>
        this.snackBar.open(
          `Não deu para desfazer “${was.description}”. ${saveFailure(error)}`,
          'Fechar',
        ),
    });
  }

  notify(message: string): void {
    this.snackBar.open(message, 'Fechar', { duration: 5000 });
  }

  private offerUndo(message: string, undo: () => void): void {
    this.snackBar.open(message, 'Desfazer', { duration: 10000 }).onAction().subscribe(undo);
  }

  // "em dezembro", for a day out of the month on the screen: that of the list, or the current one.
  private elsewhere(date: string): string[] {
    const shown = readMonth(this.router.parseUrl(this.router.url).queryParamMap.get('month'));
    if (date.startsWith(shown)) {
      return [];
    }
    const format = date.slice(0, 4) === shown.slice(0, 4) ? 'MMMM' : "MMMM 'de' y";
    return [`em ${formatDate(date, format, this.locale)}`];
  }

  private undo(id: string, description: string, undone?: () => void): void {
    this.transactionService.delete(id).subscribe({
      next: () => {
        undone?.();
        this.notify(`Desfeito: ${description}.`);
      },
      error: () => this.notify(`Não deu para desfazer “${description}”. Confira em Lançamentos.`),
    });
  }
}
