import { BreakpointObserver } from '@angular/cdk/layout';
import { Provider } from '@angular/core';
import { BehaviorSubject, map } from 'rxjs';

// Stands for the window in tests, because jsdom has no width to answer a media query with.
export function fakeScreen(initialWidth = 1280) {
  const width = new BehaviorSubject(initialWidth);
  const observer = {
    observe: (query: string | readonly string[]) => {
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
  };
}
