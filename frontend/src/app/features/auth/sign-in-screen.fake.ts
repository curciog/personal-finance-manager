import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
// Imported, as the build of the app also checks the types of this file, without the test globals.
import { expect, it } from 'vitest';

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
    // The text of each label, and the id of the field it names.
    labels: (): [string, string | undefined][] =>
      [...(fixture().nativeElement as HTMLElement).querySelectorAll('label')].map((label) => [
        label.textContent!.trim(),
        label.control?.id,
      ]),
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

// The tests that hold for both screens, declared inside the "describe" of each.
export function itDoesWhatBothScreensDo(
  fixture: () => ComponentFixture<unknown>,
  screen: { url: string; filled: Record<string, string>; autocomplete: string },
): void {
  const { text, input, type } = signInScreen(fixture);
  const element = (): HTMLElement => fixture().nativeElement;
  const reveal = (): HTMLButtonElement => element().querySelector('.reveal')!;

  it('does not send a filled form when "Mostrar" is clicked', async () => {
    Object.entries(screen.filled).forEach(([id, value]) => type(id, value));

    reveal().click();
    await fixture().whenStable();

    expect(TestBed.inject(HttpTestingController).match(screen.url)).toHaveLength(0);
  });

  it('shows and hides the password, keeping what was typed', async () => {
    const state = (): string[] => [
      input('password').type,
      input('password').value,
      reveal().textContent!.trim(),
    ];
    expect(input('password').getAttribute('autocomplete')).toBe(screen.autocomplete);
    type('password', 'typed by hand');
    expect(state()).toEqual(['password', 'typed by hand', 'Mostrar']);

    reveal().click();
    await fixture().whenStable();
    expect(state()).toEqual(['text', 'typed by hand', 'Esconder']);

    reveal().click();
    await fixture().whenStable();
    expect(state()).toEqual(['password', 'typed by hand', 'Mostrar']);
  });

  it.each(['.reveal', 'button[type=submit]'])(
    'leaves the cursor in the field when %s is clicked',
    (selector) => {
      const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });

      element().querySelector(selector)!.dispatchEvent(press);

      // A press that is prevented does not move the focus.
      expect(press.defaultPrevented).toBe(true);
    },
  );

  it('has the drawings of the kit in the page, over the stone, hidden from screen readers', () => {
    const drawings = ['app-computer-drawing', 'app-phone-drawing'].map((name) =>
      element().querySelector(`app-stone ${name} > svg`)!,
    );

    expect(drawings.map((svg) => svg.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
    // The handwriting is drawn, and its colors are those of the theme, never one of its own.
    for (const svg of drawings) {
      expect(svg.querySelectorAll('text')).toHaveLength(0);
      expect(svg.querySelectorAll('path').length).toBeGreaterThan(0);
      expect(svg.outerHTML).not.toMatch(/(fill|stroke)="#/);
    }
    // The only picture is that of the stone, which is decoration.
    expect([...element().querySelectorAll('img')].map((img) => img.getAttribute('alt'))).toEqual([
      '',
    ]);
    expect(element().querySelector('app-stone app-brand')).not.toBeNull();
    expect(text('.phrase')).toBe('Suas contas, na ponta do lápis.');
    expect(element().querySelector('mat-form-field, mat-card, [mat-flat-button]')).toBeNull();
  });
}
