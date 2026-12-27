import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { catchError, merge, of, startWith, Subject, switchMap } from 'rxjs';
import { Account, AccountService } from '../features/accounts/account.service';
import { injectInSettings } from '../shared/settings-pages';
import { BrandComponent } from '../shared/brand.component';
import { IconComponent } from '../shared/icon.component';

// Summed in cents: in fractions, 0.3 minus 0.1 and 0.2 would be shown as -R$ 0,00.
function sumOfBalances(accounts: Account[]): number {
  return (
    accounts.reduce((cents, account) => cents + Math.round(account.currentBalance * 100), 0) / 100
  );
}

// The menu of a computer, with what each account has.
@Component({
  selector: 'app-sidebar',
  imports: [CurrencyPipe, RouterLink, RouterLinkActive, BrandComponent, IconComponent],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  host: {
    // The cover of Lápis, whose colors lapis.css keeps apart from those of the rest of the screen.
    class: 'capa',
    '(click)': 'onClick($event)',
  },
})
export class SidebarComponent {
  private readonly accountService = inject(AccountService);
  private readonly retries = new Subject<void>();

  readonly inSettings = injectInSettings();

  readonly signOut = output<void>();
  // A link or the way out was clicked, so a drawer can be put away.
  readonly itemChosen = output<void>();

  // Null until the first ones arrive. After that, the last ones that did.
  readonly accounts = signal<Account[] | null>(null);
  readonly failed = signal(false);

  readonly inUse = computed(() => (this.accounts() ?? []).filter((account) => account.active));
  // The archived ones have one line between them.
  readonly archivedBalance = computed(() =>
    sumOfBalances((this.accounts() ?? []).filter((account) => !account.active)),
  );
  // Counts the archived ones, as the summary does.
  readonly total = computed(() => sumOfBalances(this.accounts() ?? []));

  constructor() {
    merge(this.accountService.balancesChanged, this.retries)
      .pipe(
        startWith(undefined),
        // After a newer change, the answer still on the way is an old one.
        switchMap(() => this.accountService.list().pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((accounts) => {
        // A failure keeps the balances already on screen.
        if (accounts) {
          this.accounts.set(accounts);
        }
        this.failed.set(accounts === null);
      });
  }

  // Trying again is not choosing: the menu stays, to show the balances arriving.
  onClick(event: Event): void {
    if ((event.target as Element).closest('a, .foot button')) {
      this.itemChosen.emit();
    }
  }

  load(): void {
    this.failed.set(false);
    this.retries.next();
  }
}
