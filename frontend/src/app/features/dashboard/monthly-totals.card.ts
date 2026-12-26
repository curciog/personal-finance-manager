import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { ChartComponent, ChartData, ChartOptions } from '../../shared/chart.component';
import { MonthlyTotal } from './dashboard.service';

// The green and the red of the signed amounts. A canvas cannot read the variables of the theme.
const INCOME_COLOR = '#146c2e';
const EXPENSE_COLOR = '#ba1a1a';

@Component({
  selector: 'app-monthly-totals-card',
  imports: [CurrencyPipe, MatCardModule, ChartComponent],
  templateUrl: './monthly-totals.card.html',
  styleUrl: './monthly-totals.card.scss',
})
export class MonthlyTotalsCard {
  private readonly date = new DatePipe(inject(LOCALE_ID));
  private readonly currency = new CurrencyPipe(inject(LOCALE_ID));

  // Oldest first, as the API sends them.
  readonly totals = input.required<MonthlyTotal[]>();

  readonly empty = computed(() =>
    this.totals().every(({ income, expense }) => income === 0 && expense === 0),
  );
  // With the name of each month, like Dec 2026, for both the chart and the table.
  readonly months = computed(() =>
    this.totals().map((total) => ({ ...total, name: this.date.transform(total.month, 'MMM y')! })),
  );
  readonly chartData = computed<ChartData>(() => ({
    labels: this.months().map(({ name }) => name),
    datasets: [
      {
        label: 'Income',
        data: this.months().map(({ income }) => income),
        backgroundColor: INCOME_COLOR,
      },
      {
        label: 'Expenses',
        data: this.months().map(({ expense }) => expense),
        backgroundColor: EXPENSE_COLOR,
      },
    ],
  }));

  readonly chartOptions: ChartOptions = {
    // The height comes from the styles, so the chart does not get flat on a phone.
    maintainAspectRatio: false,
    // Hovering anywhere over a month shows both values, even when a bar is too short to point at.
    interaction: { mode: 'index', intersect: false },
    // Every month keeps its name: the library tilts them when they do not fit.
    scales: { x: { ticks: { autoSkip: false } } },
    plugins: {
      tooltip: {
        callbacks: {
          label: ({ dataset, raw }) =>
            ` ${dataset.label}: ${this.currency.transform(Number(raw), 'BRL')}`,
        },
      },
    },
  };
}
