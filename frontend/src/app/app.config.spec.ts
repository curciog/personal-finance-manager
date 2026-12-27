import { CurrencyPipe } from '@angular/common';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { appConfig, localeProviders } from './app.config';

describe('appConfig', () => {
  // The tests take the locale from test-providers.ts, so this one looks at what the app is given.
  it('gives the app the locale of the tests', () => {
    expect(appConfig.providers).toEqual(expect.arrayContaining(localeProviders));
  });

  it('writes money the Brazilian way', () => {
    const currency = new CurrencyPipe(TestBed.inject(LOCALE_ID));

    // With a space that does not break the line.
    expect(currency.transform(1250, 'BRL')).toBe('R$\u00a01.250,00');
  });
});
