import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { UnreachablePage } from './unreachable.page';

// Getting here and trying again are tested with the guard, in the whole app.
describe('UnreachablePage', () => {
  let fixture: ComponentFixture<UnreachablePage>;
  let element: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(UnreachablePage);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  const text = (selector: string): string => element.querySelector(selector)!.textContent!.trim();

  it('says that it did not load, that nothing is lost, and offers to try again', () => {
    expect(text('main h1')).toBe('Não deu para carregar');
    expect(text('p')).toBe('Pode ser a internet. O que você já anotou continua guardado.');
    expect(text('button')).toBe('Tentar de novo');
    // Read out as it appears, the title included.
    expect(element.querySelector('h1')!.closest('[role="alert"]')).not.toBeNull();
  });

  it('draws the drawing of the kit in the page, in the color of the theme', () => {
    const drawing = element.querySelector('app-load-failure-drawing > svg')!;

    expect(drawing.getAttribute('aria-hidden')).toBe('true');
    const lines = [...drawing.querySelectorAll('path')];
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((line) => line.getAttribute('style')!.includes('var(--desenho'))).toBe(true);
    expect(element.querySelector('img')).toBeNull();
  });
});
