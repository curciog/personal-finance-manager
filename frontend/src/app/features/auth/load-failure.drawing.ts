import { Component } from '@angular/core';

// The drawing for what did not load. The file of the kit is the template, so that it goes into the
// page and takes its color from --desenho, which follows the theme.
@Component({
  selector: 'app-load-failure-drawing',
  templateUrl: './drawings/falha-ao-carregar.svg',
  styles: `
    :host,
    svg {
      display: block;
    }
  `,
})
export class LoadFailureDrawing {}
