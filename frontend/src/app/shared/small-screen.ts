import { BreakpointObserver } from '@angular/cdk/layout';
import { inject, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

// Up to this width the shell hides the menu, and the tables give way to lists.
export const SMALL_SCREEN = '(max-width: 768px)';

export function injectSmallScreen(): Signal<boolean> {
  return injectWidth(SMALL_SCREEN);
}

// Up to this width the menu of a computer does not stay beside the page: it is a drawer. It is also
// true on a small screen.
export function injectDrawerScreen(): Signal<boolean> {
  return injectWidth('(max-width: 1180px)');
}

function injectWidth(query: string): Signal<boolean> {
  return toSignal(
    inject(BreakpointObserver)
      .observe(query)
      .pipe(map((result) => result.matches)),
    { initialValue: false },
  );
}
