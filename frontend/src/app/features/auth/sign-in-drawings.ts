import { Component } from '@angular/core';

// The drawings of the sign-in screens. Each file of the kit is the template of a component, so that it
// goes into the page as it is and not into an <img>: only so does the handwriting load, and the color
// follow --desenho. How large they are, and which one shows, is for the layout to say.
const styles = `
  :host {
    display: block;
  }

  svg {
    display: block;
    width: 100%;
    height: auto;
  }
`;

@Component({
  selector: 'app-computer-drawing',
  templateUrl: './drawings/entrar-computador.svg',
  styles,
})
export class ComputerDrawing {}

@Component({
  selector: 'app-phone-drawing',
  templateUrl: './drawings/entrar-celular.svg',
  styles,
})
export class PhoneDrawing {}
