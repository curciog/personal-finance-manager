import { CurrencyPipe, PercentPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { CategoryExpense } from './dashboard.service';

@Component({
  selector: 'app-expenses-by-category-card',
  imports: [CurrencyPipe, PercentPipe, MatCardModule],
  templateUrl: './expenses-by-category.card.html',
  styleUrl: './expenses-by-category.card.scss',
})
export class ExpensesByCategoryCard {
  // Largest first, as the API sends them.
  readonly expenses = input.required<CategoryExpense[]>();

  // With the share of each one in what was spent, and its size beside the largest, for its bar.
  readonly rows = computed(() => {
    const totals = this.expenses().map(({ total }) => total);
    const spent = totals.reduce((sum, total) => sum + total, 0);
    const largest = Math.max(...totals);
    return this.expenses().map((expense) => ({
      ...expense,
      share: expense.total / spent,
      size: expense.total / largest,
    }));
  });
}
