import { DatePipe, formatDate, NgTemplateOutlet, TitleCasePipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  LOCALE_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AccountService } from '../accounts/account.service';
import { BalancesComponent } from './balances.component';
import { DashboardLoadingComponent } from './dashboard-loading.component';
import { Dashboard, DashboardService } from './dashboard.service';
import { ExpensesByCategoryCard } from './expenses-by-category.card';
import { FirstAccountComponent } from './first-account.component';
import { MonthBarsComponent } from './month-bars.component';
import { MonthlyTotalsCard } from './monthly-totals.card';
import { RecentTransactionsCard } from './recent-transactions.card';
import { HideValuesButtonComponent } from '../../shared/hide-values-button.component';
import { IconComponent } from '../../shared/icon.component';
import { InitialComponent } from '../../shared/initial.component';
import { LoadFailureComponent } from '../../shared/load-failure.component';
import { PageHeaderComponent } from '../../shared/page-header.component';
import { injectSmallScreen } from '../../shared/small-screen';

// Months are text like 2026-12, as the API writes them. Counted as numbers, so that no Date and
// its time zone get involved.
function shiftMonth(month: string, by: number): string {
  const [year, monthOfYear] = month.split('-').map(Number);
  const count = year * 12 + (monthOfYear - 1) + by;
  const shifted = String((count % 12) + 1).padStart(2, '0');
  return `${Math.floor(count / 12)}-${shifted}`;
}

// Like "Sexta, 15 de janeiro", the day the device is on.
function writtenDay(date: Date, locale: string): string {
  const day = formatDate(date, "EEEE, d 'de' MMMM", locale).replace('-feira', '');
  return day.charAt(0).toUpperCase() + day.slice(1);
}

// What a new user still lacks, without which the dashboard has only zeros to show.
type Missing = 'account' | 'transaction' | 'nothing';

@Component({
  selector: 'app-dashboard-page',
  imports: [
    PageHeaderComponent,
    BalancesComponent,
    DashboardLoadingComponent,
    NgTemplateOutlet,
    DatePipe,
    TitleCasePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    HideValuesButtonComponent,
    IconComponent,
    InitialComponent,
    LoadFailureComponent,
    MatProgressSpinnerModule,
    ExpensesByCategoryCard,
    FirstAccountComponent,
    MonthBarsComponent,
    MonthlyTotalsCard,
    RecentTransactionsCard,
  ],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  private readonly dashboardService = inject(DashboardService);
  private request?: Subscription;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly smallScreen = injectSmallScreen();
  readonly today = writtenDay(new Date(), inject(LOCALE_ID));

  // Unknown until the API answers, so that a new user does not see the zeros first. Kept while
  // another month loads.
  readonly missing = signal<Missing | 'unknown'>('unknown');

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly dashboard = signal<Dashboard | null>(null);
  // The month on screen. Null until the API answers the first request, which names none.
  readonly month = signal<string | null>(null);
  // What that answer said: the API knows which day it is in the time zone of the app.
  readonly currentMonth = signal<string | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    // The total and the month come from what was saved, which can still be on the way.
    inject(AccountService)
      .balancesChanged.pipe(takeUntilDestroyed())
      .subscribe(() => this.load());
    this.load();
  }

  load(): void {
    // A late response must not show another month under the name of this one.
    this.request?.unsubscribe();
    this.status.set('loading');
    const month = this.month();
    this.request = this.dashboardService.get(month ?? undefined).subscribe({
      next: (dashboard) => {
        if (month === null) {
          this.month.set(dashboard.month);
          this.currentMonth.set(dashboard.month);
        }
        this.dashboard.set(dashboard);
        this.missing.set(
          !dashboard.hasAccounts
            ? 'account'
            : dashboard.hasTransactions
              ? 'nothing'
              : 'transaction',
        );
        this.status.set('ready');
      },
      error: () => {
        // It cannot tell, so the recent transactions, which load by themselves, show as always.
        this.missing.update((missing) => (missing === 'unknown' ? 'nothing' : missing));
        this.status.set('error');
      },
    });
  }

  // An account that was just created has no transactions. Said before the answer, so that a load
  // that fails does not bring the form back and lead to a second account. The creation itself
  // already asked for the dashboard again.
  accountCreated(): void {
    this.missing.set('transaction');
    // The form took the focus with it: to the next step, once it is drawn.
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('.invite a')?.focus(),
      {
        injector: this.injector,
      },
    );
  }

  // Only the buttons call this, and they are there once the month is known.
  changeMonth(by: -1 | 1): void {
    this.month.set(shiftMonth(this.month()!, by));
    this.load();
  }
}
