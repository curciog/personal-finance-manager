import { CurrencyPipe } from '@angular/common';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { appConfig } from './app.config';

describe('appConfig', () => {
  it('writes money the Brazilian way', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    const currency = new CurrencyPipe(TestBed.inject(LOCALE_ID));

    // With a space that does not break the line.
    expect(currency.transform(1250, 'BRL')).toBe('R$\u00a01.250,00');
  });
});
