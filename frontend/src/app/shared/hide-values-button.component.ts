import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { HiddenValues } from '../core/hidden-values';
import { IconComponent } from './icon.component';
import { injectSmallScreen } from './small-screen';

// Hides and shows every app-money. With its words on a computer, and only the eye on a phone.
@Component({
  selector: 'app-hide-values-button',
  imports: [IconComponent, MatButtonModule],
  // The words say what a press does, so the button has no pressed state to say besides.
  template: `
    @if (smallScreen()) {
      <button mat-icon-button type="button" [attr.aria-label]="label()" (click)="values.toggle()">
        <app-icon name="eye" [size]="20" />
      </button>
    } @else {
      <button mat-stroked-button type="button" (click)="values.toggle()">
        <app-icon matButtonIcon name="eye" [size]="20" />
        {{ label() }}
      </button>
    }
  `,
  styles: `
    // Material spaces only its own icons.
    app-icon[matButtonIcon] {
      margin-right: 8px;
    }

    // Centered, as Material places a drawing of its own size only. On the stone, --azul is light.
    button[mat-icon-button] {
      display: inline-flex;
      align-items: center;
      justify-content: center;

      &:focus-visible {
        outline: 2px solid var(--azul);
      }
    }
  `,
})
export class HideValuesButtonComponent {
  readonly values = inject(HiddenValues);
  readonly smallScreen = injectSmallScreen();
  readonly label = computed(() => (this.values.hidden() ? 'Mostrar valores' : 'Esconder valores'));
}
