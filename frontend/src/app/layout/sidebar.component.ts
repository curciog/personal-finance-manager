import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { catchError, merge, of, startWith, Subject, switchMap } from 'rxjs';
import { Account, AccountService } from '../features/accounts/account.service';

// The menu of a computer, with what each account has.
@Component({
  selector: 'app-sidebar',
  imports: [CurrencyPipe, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  // The cover of Lápis, whose colors lapis.css keeps apart from those of the rest of the screen.
  host: { class: 'capa' },
})
export class SidebarComponent {
  private readonly accountService = inject(AccountService);
  private readonly retries = new Subject<void>();

  readonly signOut = output<void>();

  // Null until they arrive, and after a failure.
  readonly accounts = signal<Account[] | null>(null);
  readonly failed = signal(false);

  // An archived account stays while it has money, because the total counts it, as the summary does.
  readonly listed = computed(() =>
    (this.accounts() ?? []).filter((account) => account.active || account.currentBalance !== 0),
  );
  // Summed in cents: in fractions, 0.3 minus 0.1 and 0.2 would be shown as -R$ 0,00.
  readonly total = computed(
    () =>
      this.listed().reduce(
        (cents, account) => cents + Math.round(account.currentBalance * 100),
        0,
      ) / 100,
  );

  constructor() {
    merge(this.accountService.balancesChanged, this.retries)
      .pipe(
        startWith(undefined),
        // After a newer change, the answer still on the way is an old one.
        switchMap(() => this.accountService.list().pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((accounts) => {
        this.accounts.set(accounts);
        this.failed.set(accounts === null);
      });
  }

  load(): void {
    this.failed.set(false);
    this.retries.next();
  }
}
