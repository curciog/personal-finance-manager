import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { BrokenPencilDrawing, BrokenTipWords } from './load-failure.drawings';
import { injectSmallScreen } from './small-screen';

// What could not be loaded, and the way to try again: the .vazio of the error in the kit. The same
// for Resumo and for the whole app when the service is out.
@Component({
  selector: 'app-load-failure',
  imports: [BrokenPencilDrawing, BrokenTipWords, MatButtonModule],
  template: `
    <div class="card" role="alert">
      <app-broken-pencil-drawing />
      <app-broken-tip-words />
      <!-- Shorter on a phone, as in the kit. -->
      <p>
        <span role="heading" [attr.aria-level]="headingLevel()"
          >Não deu para carregar suas contas.</span
        >
        @if (!smallScreen()) {
          Pode ser a sua internet ou o nosso servidor.
        }
        O que você já anotou está guardado.
      </p>
      <button mat-flat-button type="button" (click)="retry.emit()">Tentar de novo</button>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .card {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 64px 24px 72px;
      border-radius: var(--app-card-radius);
      background: var(--folha);
      box-shadow: var(--sombra);
      text-align: center;
    }

    // Blue in the light theme, and gold in the dark one, where --acao exists.
    app-broken-pencil-drawing,
    app-broken-tip-words {
      color: var(--acao, var(--azul));
    }

    app-broken-tip-words {
      max-width: 100%;
      margin-top: 12px;
    }

    p {
      max-width: 440px;
      margin: 8px 0 22px;
      font-size: 16px;
      line-height: 24px;
      text-wrap: balance;
    }

    @media (max-width: 768px) {
      .card {
        padding: 48px 20px;
      }

      button {
        width: 100%;
        height: 52px;
      }
    }
  `,
})
export class LoadFailureComponent {
  // 1 where the page has no other title.
  readonly headingLevel = input(2);
  readonly retry = output<void>();
  readonly smallScreen = injectSmallScreen();
}
