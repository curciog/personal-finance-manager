import { Component } from '@angular/core';

// The drawing of the first visit. The file of the kit is the template, so that it goes into the page
// and takes its color from --desenho.
@Component({
  selector: 'app-first-account-drawing',
  templateUrl: './drawings/primeira-conta-celular.svg',
  styles: `
    :host,
    svg {
      display: block;
    }
  `,
})
export class FirstAccountDrawing {}
