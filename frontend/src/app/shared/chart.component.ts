import {
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  LOCALE_ID,
  viewChild,
} from '@angular/core';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  ChartData as LibraryData,
  ChartOptions as LibraryOptions,
  DoughnutController,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';

// Only what a doughnut and a bar chart use, so the other kinds of chart stay out of the bundle.
Chart.register(
  // Doughnut.
  DoughnutController,
  ArcElement,
  // Bar, with its two axes.
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  // Both.
  Legend,
  Tooltip,
);

// Named here so that whoever shows a chart imports nothing from the library.
export type ChartType = 'bar' | 'doughnut';
export type ChartData = LibraryData<ChartType, number[], string>;
export type ChartOptions = LibraryOptions<ChartType>;

@Component({
  selector: 'app-chart',
  // A canvas says nothing to a screen reader, so it is announced as an image with a description.
  template: `<canvas #canvas role="img" [attr.aria-label]="description()"></canvas>`,
  // The library sizes the canvas after this box, which must be positioned and hold nothing else.
  styles: `
    :host {
      display: block;
      position: relative;
    }
  `,
})
export class ChartComponent {
  readonly type = input.required<ChartType>();
  // To change the chart, pass a new object: changes made inside this one go unnoticed.
  readonly data = input.required<ChartData>();
  readonly options = input<ChartOptions>({});
  readonly description = input.required<string>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart?: Chart;
  private shownType?: ChartType;
  // Unless told, the library writes its numbers, such as the ones of an axis, the way the
  // language of the browser does, where 7.000 can stand beside an R$7,000.00 of the app.
  private readonly locale = inject(LOCALE_ID);

  constructor() {
    // Runs once the canvas exists, and again when the type, the data or the options change.
    afterRenderEffect(() => {
      // Nor does it write in the font of the page by itself.
      const family = getComputedStyle(this.canvas().nativeElement).fontFamily;
      this.draw(this.type(), this.data(), {
        locale: this.locale,
        ...(family && { font: { family } }),
        ...this.options(),
      });
    });
    // Without this the library keeps the chart, its canvas and its listeners in memory.
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }

  // Takes a copy of the options because the library writes into the object it gets.
  private draw(type: ChartType, data: ChartData, options: ChartOptions): void {
    // The library's types do not take "one of two types", so they are told here.
    const config = { type, data, options } as ChartConfiguration;
    if (this.chart && type === this.shownType) {
      this.chart.data = config.data;
      this.chart.options = config.options!;
      this.chart.update();
      return;
    }
    // A chart keeps its type, and its canvas takes one chart at a time.
    this.chart?.destroy();
    this.chart = new Chart(this.canvas().nativeElement, config);
    this.shownType = type;
  }
}
