import { ComponentFixture } from '@angular/core/testing';

// What the tests of a list read on a small screen, where it takes the place of the table. The
// fixture is asked for at each use, as each test creates its own.
export function smallScreenList(fixture: () => ComponentFixture<unknown>) {
  const element = (): HTMLElement => fixture().nativeElement;
  return {
    items: (): HTMLElement[] => [...element().querySelectorAll('li')],
    parts: (item: HTMLElement, selector: string): string[] =>
      [...item.querySelectorAll(selector)].map((part) =>
        part.textContent!.replace(/\s+/g, ' ').trim(),
      ),
    table: (): HTMLElement | null => element().querySelector('table'),
  };
}
