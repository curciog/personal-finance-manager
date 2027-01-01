import { ComponentFixture } from '@angular/core/testing';

// What the tests of the two sign-in screens read and do on them. The fixture is asked for at each
// use, as each test creates its own.
export function signInScreen(fixture: () => ComponentFixture<unknown>) {
  const find = <T extends Element = HTMLElement>(selector: string): T =>
    (fixture().nativeElement as HTMLElement).querySelector<T>(selector)!;
  const text = (selector: string): string =>
    find(selector).textContent!.replace(/\s+/g, ' ').trim();
  const input = (id: string): HTMLInputElement => find<HTMLInputElement>('#' + id);
  return {
    text,
    input,
    links: (): [string, string | null][] =>
      [...(fixture().nativeElement as HTMLElement).querySelectorAll('a')].map((link) => [
        link.textContent!.trim(),
        link.getAttribute('href'),
      ]),
    type: (id: string, value: string): void => {
      input(id).value = value;
      input(id).dispatchEvent(new Event('input'));
    },
    // Goes into the field and out of it.
    leave: async (id: string): Promise<void> => {
      input(id).focus();
      input(id).blur();
      await fixture().whenStable();
    },
    focused: (): string | undefined => document.activeElement?.id,
    send: async (): Promise<void> => {
      find<HTMLButtonElement>('button[type=submit]').click();
      await fixture().whenStable();
    },
    // Whether the field is marked as wrong, for the eyes and for a screen reader, and what it says.
    field: (id: string): [boolean, string | null, string] => [
      input(id).closest('.field')!.classList.contains('wrong'),
      input(id).getAttribute('aria-invalid'),
      text('#' + input(id).getAttribute('aria-describedby')),
    ],
  };
}
