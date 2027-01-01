import { TestBed } from '@angular/core/testing';
import { HiddenValues } from './hidden-values';

describe('HiddenValues', () => {
  // As on a new load of the page: nothing in memory, and the device as it was.
  const reload = (): HiddenValues => {
    TestBed.resetTestingModule();
    return TestBed.inject(HiddenValues);
  };

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('shows the values until asked to hide them, and keeps the choice on the device', () => {
    const values = reload();
    expect(values.hidden()).toBe(false);

    values.toggle();
    expect(values.hidden()).toBe(true);
    expect(reload().hidden()).toBe(true);

    reload().toggle();
    expect(reload().hidden()).toBe(false);
  });

  it('keeps the choice in memory when the storage is blocked', () => {
    const blocked = (): never => {
      throw new DOMException('Blocked', 'SecurityError');
    };
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(blocked);
    }
    const values = reload();
    expect(values.hidden()).toBe(false);

    values.toggle();
    expect(values.hidden()).toBe(true);

    values.toggle();
    expect(values.hidden()).toBe(false);
  });
});
