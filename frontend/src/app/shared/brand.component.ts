import { Component } from '@angular/core';

// The icon and the name of the app, for the pages outside the layout.
@Component({
  selector: 'app-brand',
  // The name is written beside the icon, which therefore has nothing to say.
  template: `
    <img src="favicon.svg" alt="" width="48" height="48" />
    <span>Finance Manager</span>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 12px;
      font: var(--mat-sys-headline-small);
    }
  `,
})
export class BrandComponent {}
