import { formatCurrency, formatDate } from '@angular/common';
import { inject, Injectable, LOCALE_ID } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { forkJoin, map, Observable } from 'rxjs';
import { HiddenValues } from '../../core/hidden-values';
import { readMonth } from '../../shared/month';
import { Account, AccountService } from '../accounts/account.service';
import { Category, CategoryService, CategoryType } from '../categories/category.service';
import { Transaction, TransactionData, TransactionService } from './transaction.service';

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
    // The month on the screen: that of the list, or else the current one.
    const shown = readMonth(this.router.parseUrl(this.router.url).queryParamMap.get('month'));
    const said = [description];
    if (!this.values.hidden()) {
      const money = formatCurrency(amount, this.locale, 'R$', 'BRL');
      said.push(type === 'INCOME' ? `+ ${money}` : money);
    }
    if (!transactionDate.startsWith(shown)) {
      const sameYear = transactionDate.slice(0, 4) === shown.slice(0, 4);
      const format = sameYear ? 'MMMM' : "MMMM 'de' y";
      said.push(`em ${formatDate(transactionDate, format, this.locale)}`);
    }
    this.snackBar
      .open(`Anotado: ${said.join(', ')}.`, 'Desfazer', { duration: 10000 })
      .onAction()
      .subscribe(() => this.undo(id, description, undone));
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

  private notify(message: string): void {
    this.snackBar.open(message, 'Fechar', { duration: 5000 });
  }
}
