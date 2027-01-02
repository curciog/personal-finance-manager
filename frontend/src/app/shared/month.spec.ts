import { monthDays, readMonth, shiftMonth } from './month';

describe('month', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 15));
  });

  afterEach(() => vi.useRealTimers());

  it.each([
    ['2026-12', 1, '2027-01'],
    ['2027-01', -1, '2026-12'],
    ['2026-03', -1, '2026-02'],
  ])('goes from %s by %s to %s', (month, by, expected) => {
    expect(shiftMonth(month, by)).toBe(expected);
  });

  it.each([
    ['2026-01', '31'],
    ['2026-02', '28'],
    ['2028-02', '29'],
    ['2026-04', '30'],
    ['2026-12', '31'],
  ])('ends %s on day %s', (month, last) => {
    expect(monthDays(month)).toEqual({ from: `${month}-01`, to: `${month}-${last}` });
  });

  it('reads a month of the address', () => {
    expect(readMonth('2025-07')).toBe('2025-07');
  });

  it.each([null, '', '2026-13', '2026-00', '0000-05', '2026-1', 'soon', '2026-12-01'])(
    'gives the current month for %s',
    (value) => {
      expect(readMonth(value)).toBe('2026-12');
    },
  );
});
