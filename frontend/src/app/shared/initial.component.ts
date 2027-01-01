import { Component, computed, inject } from '@angular/core';
import { AuthService } from '../core/auth/auth.service';

// The first letter of the name of who is signed in, on --borracha. It says nothing by itself: who
// uses it writes the name, or names the link.
@Component({
  selector: 'app-initial',
  template: '{{ initial() }}',
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      border-radius: 12px;
      background: var(--borracha);
      color: var(--sobre-borracha);
      font-weight: 700;
    }
  `,
})
export class InitialComponent {
  private readonly user = inject(AuthService).user;

  // By code point, so that a name that begins with an emoji does not show half of it.
  readonly initial = computed(() => [...(this.user()?.name.trim() ?? '')][0]?.toUpperCase());
}
