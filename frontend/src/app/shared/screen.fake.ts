import { BreakpointObserver } from '@angular/cdk/layout';
import { Provider } from '@angular/core';
import { BehaviorSubject, map } from 'rxjs';

// Stands for the window in tests, because jsdom has no width, and no theme of a system, to answer a
// media query with.
export function fakeScreen(initialWidth = 1280) {
  const width = new BehaviorSubject(initialWidth);
  const dark = new BehaviorSubject(false);
  const observer = {
    observe: (query: string | readonly string[]) => {
      if (String(query) === '(prefers-color-scheme: dark)') {
        return dark.pipe(map((matches) => ({ matches, breakpoints: {} })));
      }
      // Material asks about other things too, which are all answered with no.
      const max = /^\(max-width: (\d+)px\)$/.exec(String(query));
      return width.pipe(
        map((value) => ({ matches: max !== null && value <= Number(max[1]), breakpoints: {} })),
      );
    },
  };
  return {
    provider: { provide: BreakpointObserver, useValue: observer } satisfies Provider,
    resize: (value: number) => width.next(value),
    // As when the system changes its theme.
    darken: (value = true) => dark.next(value),
    // Whether someone is still waiting to hear of it.
    watchesTheme: () => dark.observed,
  };
}
