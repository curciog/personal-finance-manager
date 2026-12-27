import { Component } from '@angular/core';

// The name of the app, drawn. On the menu, and on the pages outside the layout.
@Component({
  selector: 'app-brand',
  templateUrl: './brand.component.html',
  // The size is the one of the menu. A page that wants it larger sets it on the element.
  styles: `
    :host {
      display: block;
      width: 97px;
      height: 44px;
      color: var(--acento);
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class BrandComponent {}
