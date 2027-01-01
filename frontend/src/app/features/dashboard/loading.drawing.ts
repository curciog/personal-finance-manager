import { Component } from '@angular/core';

// The pencil that scribbles while Resumo loads, and "só um instante" in handwriting, both from the
// prototype of the Lazuri kit. In the page, and not in an <img>, so that the parts move.
@Component({
  selector: 'app-loading-drawing',
  templateUrl: './drawings/carregando.svg',
  styles: `
    :host,
    svg {
      display: block;
    }

    svg {
      max-width: 80%;
      margin: 0 auto;
      fill: currentColor;
    }

    .scribble {
      width: 360px;
      // The pencil goes past the edges of the drawing.
      overflow: visible;
    }

    .words {
      width: 232px;
    }

    .ros,
    .scribble path {
      fill: var(--lapis-pedra);
    }

    // The handwriting is thickened by a line of its own color.
    .tinta {
      stroke: currentColor;
      stroke-width: 0.9;
      stroke-linejoin: round;
    }

    // The line shows up from left to right, and the pencil goes at its end.
    .rabisca {
      animation: rabisca 2.6s linear infinite;
    }

    .passeia {
      animation: passeia 2.6s linear infinite;
    }

    @keyframes rabisca {
      0% {
        clip-path: inset(-30% 100% -30% 0);
      }

      70%,
      100% {
        clip-path: inset(-30% 0 -30% 0);
      }
    }

    @keyframes passeia {
      0% {
        transform: translate(-304px, 10px);
      }
      5% {
        transform: translate(-282px, -12px);
      }
      9.5% {
        transform: translate(-262px, -22px);
      }
      18% {
        transform: translate(-226px, 6px);
      }
      26.5% {
        transform: translate(-189px, 31px);
      }
      35% {
        transform: translate(-152px, 4px);
      }
      43.5% {
        transform: translate(-115px, -21px);
      }
      52% {
        transform: translate(-78px, 6px);
      }
      60.8% {
        transform: translate(-40px, 30px);
      }
      65% {
        transform: translate(-22px, 20px);
      }
      70%,
      100% {
        transform: none;
      }
    }

    // Still, with the line drawn and the pencil at its end.
    @media (prefers-reduced-motion: reduce) {
      .rabisca,
      .passeia {
        animation: none;
      }
    }
  `,
})
export class LoadingDrawing {}
