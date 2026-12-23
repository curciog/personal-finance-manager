import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { finalize } from 'rxjs';
import { Account, AccountService, AccountType } from './account.service';

const TYPE_LABELS: Record<AccountType, string> = {
  CHECKING: 'Checking',
  SAVINGS: 'Savings',
  CASH: 'Cash',
  INVESTMENT: 'Investment',
  OTHER: 'Other',
};

@Component({
  selector: 'app-accounts-page',
  imports: [CurrencyPipe, MatButtonModule, MatProgressSpinnerModule, MatTableModule],
  templateUrl: './accounts.page.html',
  styleUrl: './accounts.page.scss',
})
export class AccountsPage {
  private readonly accountService = inject(AccountService);
  private readonly snackBar = inject(MatSnackBar);

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly accounts = signal<Account[]>([]);
  // Ids of the accounts waiting for the server, so only their buttons are disabled.
  readonly updating = signal<ReadonlySet<string>>(new Set());

  readonly columns = ['name', 'type', 'initialBalance', 'active', 'actions'];

  constructor() {
    this.load();
  }

  load(): void {
    this.status.set('loading');
    this.accountService.list().subscribe({
      next: (accounts) => {
        this.accounts.set(accounts);
        this.status.set('ready');
      },
      error: () => this.status.set('error'),
    });
  }

  toggleActive(account: Account): void {
    if (this.updating().has(account.id)) {
      return;
    }
    this.updating.update((ids) => new Set(ids).add(account.id));

    const request = account.active
      ? this.accountService.deactivate(account.id)
      : this.accountService.activate(account.id);
    request.pipe(finalize(() => this.finishUpdate(account.id))).subscribe({
      next: (updated) =>
        this.accounts.update((accounts) =>
          accounts.map((item) => (item.id === updated.id ? updated : item)),
        ),
      error: () =>
        this.snackBar.open(
          `Could not ${account.active ? 'deactivate' : 'reactivate'} the account. Please try again.`,
          'Close',
          { duration: 5000 },
        ),
    });
  }

  typeLabel(type: AccountType): string {
    return TYPE_LABELS[type];
  }

  private finishUpdate(id: string): void {
    this.updating.update((ids) => new Set([...ids].filter((item) => item !== id)));
  }
}
