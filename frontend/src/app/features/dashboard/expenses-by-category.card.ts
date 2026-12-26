import { CurrencyPipe, PercentPipe } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { ChartComponent, ChartData, ChartOptions } from '../../shared/chart.component';
import { CategoryExpense } from './dashboard.service';

@Component({
  selector: 'app-expenses-by-category-card',
  imports: [CurrencyPipe, PercentPipe, MatCardModule, ChartComponent],
  templateUrl: './expenses-by-category.card.html',
  styleUrl: './expenses-by-category.card.scss',
})
export class ExpensesByCategoryCard {
  // The same format as the list, for the values the chart shows on hover.
  private readonly currency = new CurrencyPipe(inject(LOCALE_ID));

  // Largest first, as the API sends them.
  readonly expenses = input.required<CategoryExpense[]>();

  // With the share of each one in what was spent.
  readonly rows = computed(() => {
    const spent = this.expenses().reduce((sum, { total }) => sum + total, 0);
    return this.expenses().map((expense) => ({ ...expense, share: expense.total / spent }));
  });

  readonly chartData = computed<ChartData>(() => ({
    labels: this.expenses().map(({ name }) => name),
    datasets: [
      {
        data: this.expenses().map(({ total }) => total),
        backgroundColor: this.expenses().map(({ color }) => color),
      },
    ],
  }));

  readonly chartOptions: ChartOptions = {
    plugins: {
      // The list beside the chart is its legend.
      legend: { display: false },
      tooltip: {
        callbacks: { label: ({ raw }) => ` ${this.currency.transform(Number(raw), 'BRL')}` },
      },
    },
  };
}
