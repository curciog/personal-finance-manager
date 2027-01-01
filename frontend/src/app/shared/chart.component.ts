import { MediaMatcher } from '@angular/cdk/layout';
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
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  ChartData as LibraryData,
  ChartOptions as LibraryOptions,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';

// Only what a bar chart uses, with its two axes, so the other kinds of chart stay out of the bundle.
Chart.register(BarController, BarElement, CategoryScale, LinearScale, Legend, Tooltip);

// Named here so that whoever shows a chart imports nothing from the library.
export type ChartData = LibraryData<'bar', number[], string>;
export type ChartOptions = LibraryOptions<'bar'>;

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
  // To change the chart, pass a new object: changes made inside this one go unnoticed.
  readonly data = input.required<ChartData>();
  readonly options = input<ChartOptions>({});
  readonly description = input.required<string>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart?: Chart<'bar', number[], string>;
  // Unless told, the library writes its numbers, such as the ones of an axis, the way the
  // language of the browser does, where 7.000 can stand beside an R$7,000.00 of the app.
  private readonly locale = inject(LOCALE_ID);
  // No style reaches what moves on a canvas.
  private readonly lessMotion = inject(MediaMatcher).matchMedia('(prefers-reduced-motion: reduce)');

  constructor() {
    // Runs once the canvas exists, and again when the data or the options change.
    afterRenderEffect(() => {
      // Nor does it write in the font of the page by itself.
      const family = getComputedStyle(this.canvas().nativeElement).fontFamily;
      this.draw(this.data(), {
        locale: this.locale,
        ...(family && { font: { family } }),
        ...this.options(),
        ...(this.lessMotion.matches && { animation: false }),
      });
    });
    // Without this the library keeps the chart, its canvas and its listeners in memory.
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }

  // Takes a copy of the options because the library writes into the object it gets.
  private draw(data: ChartData, options: ChartOptions): void {
    // Its canvas takes one chart at a time, so the one on it is changed.
    if (this.chart) {
      this.chart.data = data;
      this.chart.options = options;
      this.chart.update();
      return;
    }
    const config: ChartConfiguration<'bar', number[], string> = { type: 'bar', data, options };
    this.chart = new Chart(this.canvas().nativeElement, config);
  }
}
