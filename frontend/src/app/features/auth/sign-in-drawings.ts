import { Component } from '@angular/core';

// The drawings of the sign-in screens, from the prototype of the Lazuri kit. Each file is the template
// of a component, so that it goes into the page as it is and not into an <img>: only so do its colors
// follow the theme, and its parts move. Which one shows is for the layout to say.
const styles = `
  :host {
    display: block;
  }

  svg {
    display: block;
    width: 100%;
    height: auto;
    fill: currentColor;
  }

  /* The handwriting: filled, and thickened by a line of its own color. */
  .tinta {
    stroke: currentColor;
    stroke-width: 0.9;
    stroke-linejoin: round;
  }

  .ros {
    fill: var(--lapis-pedra);
  }

  .tinta.ros {
    stroke: var(--lapis-pedra);
  }

  /* One part after the other shows up, from left to right, as if being written. */
  .escreve {
    animation: escreve 0.5s ease-out backwards;
  }

  @keyframes escreve {
    from {
      clip-path: inset(-20% 100% -20% 0);
    }

    to {
      clip-path: inset(-20% -5% -20% 0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .escreve {
      animation: none;
    }
  }
`;

@Component({
  selector: 'app-computer-drawing',
  templateUrl: './drawings/entrar-computador.svg',
  // Leaves room for the brand and the phrase on a short window.
  styles: [styles, 'svg { max-height: max(220px, calc(100vh - 380px)); }'],
})
export class ComputerDrawing {}

@Component({
  selector: 'app-phone-drawing',
  templateUrl: './drawings/entrar-celular.svg',
  styles: [styles, 'svg { max-width: 330px; }'],
})
export class PhoneDrawing {}
