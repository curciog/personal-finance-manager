import { CurrencyPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { archivedLast } from '../../shared/archived-last';
import { injectSmallScreen } from '../../shared/small-screen';
import { Account, ACCOUNT_TYPE_LABELS, AccountService, AccountType } from './account.service';
import { PageHeaderComponent } from '../../shared/page-header.component';

@Component({
  selector: 'app-accounts-page',
  imports: [
    PageHeaderComponent,
    CurrencyPipe,
    NgTemplateOutlet,
    RouterLink,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatTableModule,
  ],
  templateUrl: './accounts.page.html',
  styleUrl: './accounts.page.scss',
})
export class AccountsPage {
  private readonly accountService = inject(AccountService);
  private readonly snackBar = inject(MatSnackBar);

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly accounts = signal<Account[]>([]);
  // As they are shown.
  readonly rows = computed(() => archivedLast(this.accounts()));
  // Ids of the accounts waiting for the server, so only their buttons are disabled.
  readonly updating = signal<ReadonlySet<string>>(new Set());

  readonly smallScreen = injectSmallScreen();
  readonly columns = ['name', 'type', 'initialBalance', 'currentBalance', 'actions'];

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
          account.active
            ? 'A conta não foi arquivada. Tente de novo.'
            : 'A conta não voltou para a lista. Tente de novo.',
          'Fechar',
          { duration: 5000 },
        ),
    });
  }

  typeLabel(type: AccountType): string {
    return ACCOUNT_TYPE_LABELS[type];
  }

  private finishUpdate(id: string): void {
    this.updating.update((ids) => new Set([...ids].filter((item) => item !== id)));
  }
}
