import { DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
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
  imports: [DecimalPipe, MatButtonModule, MatProgressSpinnerModule, MatTableModule],
  templateUrl: './accounts.page.html',
  styleUrl: './accounts.page.scss',
})
export class AccountsPage {
  private readonly accountService = inject(AccountService);

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly accounts = signal<Account[]>([]);

  readonly columns = ['name', 'type', 'initialBalance', 'active'];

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

  typeLabel(type: AccountType): string {
    return TYPE_LABELS[type];
  }
}
