import { Component, input } from '@angular/core';
import type { ChartData, ChartOptions, ChartType } from './chart.component';

// Takes the place of the chart in the tests of whoever shows one: jsdom cannot draw.
@Component({ selector: 'app-chart', template: '' })
export class ChartStubComponent {
  readonly type = input.required<ChartType>();
  readonly data = input.required<ChartData>();
  readonly options = input<ChartOptions>({});
  readonly description = input.required<string>();
}
