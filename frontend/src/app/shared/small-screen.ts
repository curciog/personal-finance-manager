import { BreakpointObserver } from '@angular/cdk/layout';
import { inject, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

// Up to this width the shell hides the menu, and the tables give way to lists.
const SMALL_SCREEN = '(max-width: 768px)';

export function injectSmallScreen(): Signal<boolean> {
  return toSignal(
    inject(BreakpointObserver)
      .observe(SMALL_SCREEN)
      .pipe(map((result) => result.matches)),
    { initialValue: false },
  );
}
