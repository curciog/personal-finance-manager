import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Dashboard } from './dashboard.service';
import { MonthBarsComponent } from './month-bars.component';

registerLocaleData(localePt);

describe('MonthBarsComponent', () => {
  let fixture: ComponentFixture<MonthBarsComponent>;

  // The pieces of text one after the other, as the template leaves no space between them.
  const text = (element: Element): string =>
    [...element.querySelectorAll('span, b')]
      .map((part) => part.textContent!.trim())
      .join(' ')
      .replace(/\s+/g, ' ');
  const labels = (): string[] => [...fixture.nativeElement.querySelectorAll('.label')].map(text);
  const widths = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('.bar')].map((bar: HTMLElement) => bar.style.width);
  const rest = (): string | null => {
    const found = fixture.nativeElement.querySelector('.rest');
    return found && text(found);
  };
  const drawing = (): Element | null => fixture.nativeElement.querySelector('.rest svg');

  const show = async (income: number, expense: number, current = true): Promise<void> => {
    const totals = { month: '2026-12', income, expense, result: income - expense } as Dashboard;
    fixture.componentRef.setInput('totals', totals);
    fixture.componentRef.setInput('current', current);
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'pt-BR' }] });
    fixture = TestBed.createComponent(MonthBarsComponent);
  });

  it('gives the whole width to the larger, and says in handwriting what was left', async () => {
    await show(500, 125);

    expect(labels()).toEqual(['Entrou em dezembro R$ 500,00', 'Gastou até hoje R$ 125,00']);
    expect(widths()).toEqual(['100%', '25%']);
    expect(rest()).toBe('Sobrou R$ 375,00');
    expect(drawing()!.getAttribute('aria-hidden')).toBe('true');
  });

  it('says how much went past, without handwriting, when more was spent', async () => {
    await show(100, 400);

    expect(widths()).toEqual(['25%', '100%']);
    expect(rest()).toBe('Passou R$ 300,00');
    expect(drawing()).toBeNull();
  });

  it.each([
    ['without movement', 0, ['0%', '0%']],
    ['that broke even', 80, ['100%', '100%']],
  ])('says nothing of what was left in a month %s', async (_, value, expected) => {
    await show(value, value);

    expect(widths()).toEqual(expected);
    expect(rest()).toBeNull();
  });

  it('names a past month on both, as its expenses do not stop today', async () => {
    await show(0.5, 0.25, false);

    expect(labels()[1]).toBe('Gastou em dezembro R$ 0,25');
    expect(widths()).toEqual(['100%', '50%']);
  });
});
