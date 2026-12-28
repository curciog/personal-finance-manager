import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { ChartComponent, ChartData, ChartOptions } from '../../shared/chart.component';
import { injectThemeChanges, themeColor } from '../../shared/theme-color';
import { MonthlyTotal } from './dashboard.service';

@Component({
  selector: 'app-monthly-totals-card',
  imports: [CurrencyPipe, MatCardModule, ChartComponent],
  templateUrl: './monthly-totals.card.html',
  styleUrl: './monthly-totals.card.scss',
})
export class MonthlyTotalsCard {
  private readonly date = new DatePipe(inject(LOCALE_ID));
  private readonly currency = new CurrencyPipe(inject(LOCALE_ID));
  // The chart is a picture: it gets its colors again, or keeps the ones of the other theme.
  private readonly theme = injectThemeChanges();

  // Oldest first, as the API sends them.
  readonly totals = input.required<MonthlyTotal[]>();

  readonly empty = computed(() =>
    this.totals().every(({ income, expense }) => income === 0 && expense === 0),
  );
  // With the name of each month, like Dec 2026, for both the chart and the table.
  readonly months = computed(() =>
    this.totals().map((total) => ({ ...total, name: this.date.transform(total.month, 'MMM y')! })),
  );
  readonly chartData = computed<ChartData>(() => {
    this.theme();
    return {
      labels: this.months().map(({ name }) => name),
      datasets: [
        {
          label: 'Receita',
          data: this.months().map(({ income }) => income),
          backgroundColor: themeColor('--app-income-color'),
        },
        {
          label: 'Gasto',
          data: this.months().map(({ expense }) => expense),
          backgroundColor: themeColor('--app-expense-color'),
        },
      ],
    };
  });

  readonly chartOptions = computed<ChartOptions>(() => {
    this.theme();
    const text = themeColor('--tinta-2');
    const line = themeColor('--linha');
    // New objects each time, as the library writes into the ones it gets.
    const axis = () => ({
      ticks: { color: text },
      grid: { color: line },
      border: { color: line },
    });
    return {
      // The height comes from the styles, so the chart does not get flat on a phone.
      maintainAspectRatio: false,
      // Hovering anywhere over a month shows both values, even when a bar is too short to point at.
      interaction: { mode: 'index', intersect: false },
      scales: {
        // Every month keeps its name: the library tilts them when they do not fit.
        x: { ...axis(), ticks: { color: text, autoSkip: false } },
        y: axis(),
      },
      plugins: {
        legend: { labels: { color: text } },
        tooltip: {
          callbacks: {
            label: ({ dataset, raw }) =>
              ` ${dataset.label}: ${this.currency.transform(Number(raw), 'BRL')}`,
          },
        },
      },
    };
  });
}
