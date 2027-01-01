import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { Dashboard } from './dashboard.service';
import { LeftOverDrawing } from './left-over.drawing';
import { MoneyComponent } from '../../shared/money.component';

// What came in and what was spent in a month, as two bars to compare at a glance. Goes on the stone.
@Component({
  selector: 'app-month-bars',
  imports: [MoneyComponent, CurrencyPipe, DatePipe, LeftOverDrawing],
  templateUrl: './month-bars.component.html',
  styleUrl: './month-bars.component.scss',
})
export class MonthBarsComponent {
  readonly totals = input.required<Dashboard>();
  // Whether it is the month going on, whose totals stop today.
  readonly current = input.required<boolean>();

  // The larger of the two, which takes the whole width. One, so as not to divide by zero.
  readonly largest = computed(() => Math.max(this.totals().income, this.totals().expense) || 1);
}
