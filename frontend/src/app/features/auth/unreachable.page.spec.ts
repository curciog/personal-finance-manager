import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fakeScreen } from '../../shared/screen.fake';
import { UnreachablePage } from './unreachable.page';

// Getting here and trying again are tested with the guard, in the whole app.
describe('UnreachablePage', () => {
  let fixture: ComponentFixture<UnreachablePage>;
  let element: HTMLElement;
  let screen: ReturnType<typeof fakeScreen>;

  beforeEach(async () => {
    screen = fakeScreen(1280);
    TestBed.configureTestingModule({ providers: [provideRouter([]), screen.provider] });
    fixture = TestBed.createComponent(UnreachablePage);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  const find = (selector: string): Element => element.querySelector(selector)!;
  const text = (selector: string): string =>
    find(selector).textContent!.replace(/\s+/g, ' ').trim();

  it('says that it did not load, that nothing is lost, and offers to try again', () => {
    expect(text('main [role=heading][aria-level="1"]')).toBe('Não deu para carregar suas contas.');
    expect(text('p')).toBe(
      'Não deu para carregar suas contas. Pode ser a sua internet ou o nosso servidor. O que você já anotou está guardado.',
    );
    expect(text('button')).toBe('Tentar de novo');
    // Read out as it appears, the title included.
    expect(find('[role=heading]').closest('[role="alert"]')).not.toBeNull();
  });

  it('says less on a phone', async () => {
    screen.resize(375);
    await fixture.whenStable();

    expect(text('p')).toBe(
      'Não deu para carregar suas contas. O que você já anotou está guardado.',
    );
  });

  it('draws the pencil and the handwriting of the kit, hidden from screen readers', () => {
    const drawings = [...element.querySelectorAll('svg')];

    expect(drawings.map((drawing) => drawing.getAttribute('aria-hidden'))).toEqual([
      'true',
      'true',
    ]);
    expect(drawings.every((drawing) => drawing.querySelector('path'))).toBe(true);
    expect(element.querySelector('img')).toBeNull();
  });
});
