import { Component, inject } from '@angular/core';
import { HiddenValues } from '../core/hidden-values';

// A value of money, written inside it, which gives way to dots while the values are hidden. The value
// is then not in the page at all.
@Component({
  selector: 'app-money',
  template: `
    @if (values.hidden()) {
      <span aria-hidden="true">R$&nbsp;••••</span
      ><span class="visually-hidden">valor escondido</span>
    } @else {
      <ng-content />
    }
  `,
})
export class MoneyComponent {
  readonly values = inject(HiddenValues);
}
