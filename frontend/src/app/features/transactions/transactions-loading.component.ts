import { Component } from '@angular/core';

// Gray bars where the rows of the month will be.
@Component({
  selector: 'app-transactions-loading',
  template: `
    <div role="status">
      <span class="visually-hidden">Carregando os lançamentos</span>
      <!-- Only the shape of what is to come: nothing in them to be read. -->
      <div class="sheet" aria-hidden="true">
        @for (width of widths; track width) {
          <div class="row">
            <i class="bone square"></i>
            <i class="bone" [style.width]="width"></i>
          </div>
        }
      </div>
    </div>
  `,
  styleUrl: './transactions-loading.component.scss',
})
export class TransactionsLoadingComponent {
  readonly widths = ['72%', '58%', '66%', '50%'];
}
