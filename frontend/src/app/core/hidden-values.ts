import { Injectable, signal } from '@angular/core';

const KEY = 'esconder-valores';

function kept(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

// Whether money is hidden from who looks over the shoulder. The choice is kept on this device only.
@Injectable({ providedIn: 'root' })
export class HiddenValues {
  // Read as soon as it is asked for, before any value is drawn: none shows for an instant.
  private readonly state = signal(kept());
  readonly hidden = this.state.asReadonly();

  toggle(): void {
    this.state.update((hidden) => !hidden);
    try {
      if (this.state()) {
        localStorage.setItem(KEY, 'sim');
      } else {
        localStorage.removeItem(KEY);
      }
    } catch {
      // Storage blocked: the choice lasts until the page is closed or loaded again.
    }
  }
}
