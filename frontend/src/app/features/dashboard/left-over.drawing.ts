import { Component } from '@angular/core';

// "sobrou" in handwriting, from the prototype of the Lazuri kit. It is only a drawing: who uses it
// also writes the word for a screen reader.
@Component({
  selector: 'app-left-over-drawing',
  templateUrl: './drawings/sobrou.svg',
  styles: `
    :host,
    svg {
      display: block;
    }

    // The handwriting is thickened by a line of its own color.
    path {
      fill: var(--lapis-pedra);
      stroke: var(--lapis-pedra);
      stroke-width: 0.9;
      stroke-linejoin: round;
    }
  `,
})
export class LeftOverDrawing {}
