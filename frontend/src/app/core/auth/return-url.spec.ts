import { appUrl, returnParams } from './return-url';

describe('the address to return to', () => {
  it.each([
    '/',
    '/accounts',
    '/accounts/a1/edit',
    '/transactions?page=2&type=EXPENSE',
    '/transactions?from=a%20b%2F%2Fc',
  ])('accepts %s', (url) => {
    expect(appUrl(url)).toBe(url);
  });

  it.each([
    null,
    '',
    'accounts',
    'https://evil.example',
    'https:evil.example',
    'javascript:alert(1)',
    ' //evil.example',
    '//evil.example',
    '///evil.example',
    '/\\evil.example',
    '\\/evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/accounts\\..\\x',
  ])('goes to the dashboard instead of %j', (url) => {
    expect(appUrl(url)).toBe('/');
  });

  it('is left out of the address of the login when it is the dashboard', () => {
    expect(returnParams('/')).toEqual({});
    expect(returnParams('/accounts')).toEqual({ returnUrl: '/accounts' });
  });
});
