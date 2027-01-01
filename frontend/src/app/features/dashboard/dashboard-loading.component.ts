import { Component } from '@angular/core';
import { injectSmallScreen } from '../../shared/small-screen';
import { StoneComponent } from '../../shared/stone.component';
import { LoadingDrawing } from './loading.drawing';

// Resumo before its first answer: the stone with the pencil, and gray bars where the cards will be.
@Component({
  selector: 'app-dashboard-loading',
  imports: [LoadingDrawing, StoneComponent],
  template: `
    @if (!smallScreen()) {
      <header class="page-header">
        <div>
          <h1>Resumo</h1>
          <p>Buscando suas contas</p>
        </div>
      </header>
    }
    <div role="status">
      <!-- In words, which the handwriting is not. -->
      <span class="visually-hidden">Carregando suas contas</span>
      <app-stone>
        <app-loading-drawing />
      </app-stone>
      <!-- Only the shape of what is to come: nothing in them to be read. -->
      <div class="cards" aria-hidden="true">
        @for (card of smallScreen() ? phoneCards : cards; track $index) {
          <div class="card">
            <i class="bone title"></i>
            <!-- The balance and the bar of the first card of a computer. -->
            @if (card.total) {
              <i class="bone total"></i>
              <i class="bone bar"></i>
            }
            @for (width of card.rows; track $index) {
              <div class="row">
                <i class="bone square"></i>
                <i class="bone" [style.width]="width"></i>
              </div>
            }
          </div>
        }
      </div>
    </div>
    <!-- The way to Ajustes, on a phone. -->
    <ng-content />
  `,
  styleUrl: './dashboard-loading.component.scss',
})
export class DashboardLoadingComponent {
  readonly smallScreen = injectSmallScreen();

  readonly cards = [
    { total: true, rows: ['72%', '58%', '66%', '50%'] },
    { total: false, rows: ['72%', '58%', '66%', '50%'] },
  ];
  readonly phoneCards = [{ total: false, rows: ['72%', '58%', '66%'] }];
}
