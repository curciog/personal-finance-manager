import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { categoryColor, CategoryIconComponent } from '../../shared/category-icon.component';
import { CategoryService } from '../categories/category.service';
import { CategoryExpense } from './dashboard.service';
import { MoneyComponent } from '../../shared/money.component';

@Component({
  selector: 'app-expenses-by-category-card',
  imports: [
    MoneyComponent,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    MatCardModule,
    CategoryIconComponent,
  ],
  templateUrl: './expenses-by-category.card.html',
  styleUrl: './expenses-by-category.card.scss',
})
export class ExpensesByCategoryCard {
  // Largest first, as the API sends them.
  readonly expenses = input.required<CategoryExpense[]>();
  // The month they are of, like 2026-12.
  readonly month = input.required<string>();
  // Whether it is the month going on, whose expenses stop today.
  readonly current = input.required<boolean>();

  // The dashboard does not send the icons: they come from the list of categories.
  private readonly icons = signal(new Map<string, string>());

  readonly total = computed(() => this.expenses().reduce((sum, { total }) => sum + total, 0));
  readonly rows = computed(() => {
    const spent = this.total();
    const icons = this.icons();
    return this.expenses().map((expense) => ({
      ...expense,
      share: expense.total / spent,
      paint: categoryColor(expense.color),
      category: {
        type: 'EXPENSE' as const,
        // None, which is drawn as Outros, until the list answers or if it fails.
        icon: icons.get(expense.categoryId) ?? '',
        color: expense.color,
      },
    }));
  });

  constructor() {
    const request = inject(CategoryService)
      .list()
      .subscribe({
        next: (categories) => this.icons.set(new Map(categories.map(({ id, icon }) => [id, icon]))),
        // Nothing to say: the names and values are all there.
        error: () => undefined,
      });
    inject(DestroyRef).onDestroy(() => request.unsubscribe());
  }
}
