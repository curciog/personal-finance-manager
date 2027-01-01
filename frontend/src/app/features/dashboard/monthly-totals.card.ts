import { CurrencyPipe, DatePipe, DecimalPipe, formatDate, TitleCasePipe } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MonthlyTotal } from './dashboard.service';
import { MoneyComponent } from '../../shared/money.component';

// What was spent in each of the six months, in bars of HTML and CSS.
@Component({
  selector: 'app-monthly-totals-card',
  imports: [MoneyComponent, CurrencyPipe, DatePipe, DecimalPipe, TitleCasePipe, MatCardModule],
  templateUrl: './monthly-totals.card.html',
  styleUrl: './monthly-totals.card.scss',
})
export class MonthlyTotalsCard {
  private readonly locale = inject(LOCALE_ID);

  // Oldest first, as the API sends them.
  readonly totals = input.required<MonthlyTotal[]>();
  // The month on screen, like 2026-12, whose bar stands out.
  readonly month = input.required<string>();

  // The largest expense, which takes the whole height. Zero when nothing was spent.
  readonly largest = computed(() => Math.max(0, ...this.totals().map(({ expense }) => expense)));
  readonly bars = computed(() =>
    this.totals().map(({ month, expense }) => ({
      month,
      expense,
      // Like "jan", without the dot the locale puts after it.
      name: formatDate(month, 'MMM', this.locale).replace('.', ''),
      share: expense / this.largest(),
    })),
  );
}
