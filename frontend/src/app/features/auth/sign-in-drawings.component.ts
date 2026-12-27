import { Component } from '@angular/core';

// The drawings of the sign-in screens. In the page and not in an <img>: only so does the handwriting
// load, and the color follow --desenho.
@Component({
  selector: 'app-sign-in-drawings',
  templateUrl: './sign-in-drawings.component.html',
  // The layout they are in says how wide the screen is.
  styles: `
    :host {
      display: contents;
    }

    svg {
      display: block;
      width: 100%;
      height: auto;
    }

    .on-computer {
      max-width: 520px;
      align-self: center;
      transform: rotate(-3deg);
    }

    .on-phone {
      display: none;
    }

    @container sign-in (max-width: 820px) {
      .on-computer {
        display: none;
      }

      .on-phone {
        display: block;
      }
    }
  `,
})
export class SignInDrawingsComponent {}
