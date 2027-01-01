import { DecimalPipe, formatCurrency } from '@angular/common';
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { HiddenValues } from '../../core/hidden-values';
import { StoneComponent } from '../../shared/stone.component';
import { Account, AccountService } from '../accounts/account.service';
import { MoneyComponent } from '../../shared/money.component';

// How many accounts fit on the stone. The others are on Contas.
const SHOWN = 4;

// The money of today, on the stone. The accounts load by themselves, so the total, which comes with
// the dashboard, stays even when they fail.
@Component({
  selector: 'app-balances',
  imports: [MoneyComponent, DecimalPipe, RouterLink, StoneComponent],
  templateUrl: './balances.component.html',
  styleUrl: './balances.component.scss',
})
export class BalancesComponent {
  private readonly accountService = inject(AccountService);
  private readonly values = inject(HiddenValues);
  private request?: Subscription;

  // Of every account, the archived ones too.
  readonly total = input.required<number>();
  // The currency, the units and the cents, as the units are written larger.
  readonly parts = computed(() =>
    formatCurrency(this.total(), 'pt-BR', 'R$', 'BRL')
      .match(/^(\D*)(\d[\d.]*)(,\d\d)$/)!
      .slice(1),
  );
  // How wide the total is, in letter sizes, by the widths of Gabarito with tabular figures: 1.4 for
  // "R$ " and the cents, which are written smaller, and the rest for the units. A little over, as
  // the letters are drawn closer together. None while hidden: the size would tell how large it is.
  readonly ems = computed(() => {
    const units = this.parts()[1];
    const dots = units.split('.').length - 1;
    return this.values.hidden() ? null : 1.4 + (units.length - dots) * 0.56 + dots * 0.29;
  });

  readonly failed = signal(false);
  private readonly accounts = signal<Account[]>([]);

  private readonly inUse = computed(() => this.accounts().filter((account) => account.active));
  readonly shown = computed(() =>
    [...this.inUse()].sort((a, b) => b.currentBalance - a.currentBalance).slice(0, SHOWN),
  );
  readonly hasMore = computed(() => this.inUse().length > SHOWN);
  // Without it, what is on screen would not add up to the total. Summed in cents, so that balances
  // that cancel out give exactly zero.
  readonly archived = computed(
    () =>
      this.accounts()
        .filter((account) => !account.active)
        .reduce((cents, account) => cents + Math.round(account.currentBalance * 100), 0) / 100,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    // A save goes on after its screen is left, and can end once these are on this one.
    this.accountService.balancesChanged.pipe(takeUntilDestroyed()).subscribe(() => this.load());
    this.load();
  }

  load(): void {
    // The answer on the way can be from before the change.
    this.request?.unsubscribe();
    this.failed.set(false);
    this.request = this.accountService.list().subscribe({
      next: (accounts) => this.accounts.set(accounts),
      error: () => this.failed.set(true),
    });
  }
}
