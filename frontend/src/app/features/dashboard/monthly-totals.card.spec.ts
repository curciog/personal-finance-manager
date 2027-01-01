import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MonthlyTotal } from './dashboard.service';
import { MonthlyTotalsCard } from './monthly-totals.card';

registerLocaleData(localePt);

describe('MonthlyTotalsCard', () => {
  let fixture: ComponentFixture<MonthlyTotalsCard>;

  const months = ['2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01'];
  const totals: MonthlyTotal[] = months.map((month, index) => ({
    month,
    income: 9000,
    expense: index * 500,
  }));
  const zeros = totals.map((total) => ({ ...total, expense: 0 }));

  const all = (selector: string): HTMLElement[] => [
    ...fixture.nativeElement.querySelectorAll(selector),
  ];
  const texts = (selector: string): string[] =>
    all(selector).map((element) => element.textContent!.replace(/\s+/g, ' ').trim());
  const shares = (): string[] => all('li i').map((bar) => bar.style.getPropertyValue('--share'));
  const chosen = (): string[] => texts('li[aria-current] .name');

  const show = async (value: MonthlyTotal[], month = '2026-01'): Promise<void> => {
    fixture.componentRef.setInput('totals', value);
    fixture.componentRef.setInput('month', month);
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'pt-BR' }] });
    fixture = TestBed.createComponent(MonthlyTotalsCard);
  });

  it('draws the expense of each month in proportion to the largest', async () => {
    await show(totals);

    expect(texts('.name')).toEqual(['Ago', 'Set', 'Out', 'Nov', 'Dez', 'Jan']);
    expect(shares()).toEqual(['0', '0.2', '0.4', '0.6', '0.8', '1']);
    expect(texts('.value')).toEqual([
      '0,00',
      '500,00',
      '1.000,00',
      '1.500,00',
      '2.000,00',
      '2.500,00',
    ]);
  });

  it('makes only the month on screen stand out, and follows it', async () => {
    await show(totals);
    expect(chosen()).toEqual(['Jan']);

    await show(totals, '2025-10');
    expect(chosen()).toEqual(['Out']);
  });

  it('reads to a screen reader each month and its value, and none of the drawing', async () => {
    await show(totals);

    expect(texts('li .visually-hidden')[1]).toBe('setembro de 2025: R$ 500,00');
    expect(texts('li .visually-hidden')[5]).toBe('janeiro de 2026: R$ 2.500,00');
    expect(
      all('li > :not(.visually-hidden)').map((part) => part.getAttribute('aria-hidden')),
    ).toEqual(Array(12).fill('true'));
    // Without it Safari does not call a list without bullets a list.
    expect(all('ul')[0].getAttribute('role')).toBe('list');
  });

  it.each([
    [9999.99, false],
    [10000, true],
  ])(
    'stands the values of a phone upright when the largest is %s: %s',
    async (expense, upright) => {
      await show(totals.map((total, index) => ({ ...total, expense: index === 0 ? expense : 1 })));

      expect(all('ul')[0].classList.contains('long')).toBe(upright);
    },
  );

  it('says so, in place of the bars, when nothing was spent, whatever came in', async () => {
    await show(zeros);

    expect(texts('.empty')).toEqual(['Nenhum gasto nesses seis meses.']);
    expect(all('ul')).toEqual([]);

    await show(totals);
    expect(all('li').length).toBe(6);
  });
});
