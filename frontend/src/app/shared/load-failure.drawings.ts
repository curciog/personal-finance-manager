import { Component } from '@angular/core';

// The broken pencil, and "quebrou a ponta" in handwriting, both from the prototype of the Lazuri
// kit. In the page, and not in an <img>, so that they take the color of the text around them.
const styles = `
  :host,
  svg {
    display: block;
  }

  svg {
    max-width: 100%;
    height: auto;
    margin: 0 auto;
    fill: currentColor;
  }

  /* The handwriting is thickened by a line of its own color. */
  .tinta {
    stroke: currentColor;
    stroke-width: 0.9;
    stroke-linejoin: round;
  }
`;

@Component({
  selector: 'app-broken-pencil-drawing',
  templateUrl: './drawings/lapis-quebrado.svg',
  styles,
})
export class BrokenPencilDrawing {}

@Component({
  selector: 'app-broken-tip-words',
  templateUrl: './drawings/quebrou-a-ponta.svg',
  styles,
})
export class BrokenTipWords {}
