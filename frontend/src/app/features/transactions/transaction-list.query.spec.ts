import { convertToParamMap, Params } from '@angular/router';
import { ListQuery, readQuery, writeQuery } from './transaction-list.query';

const read = (params: Params): ListQuery => readQuery(convertToParamMap(params));

describe('transaction list address', () => {
  const nothing: ListQuery = {
    filters: { from: '', to: '', accountId: '', categoryId: '', type: '' },
    pageIndex: 0,
    pageSize: 20,
  };

  it('is the whole list, from the first page, when there is nothing in it', () => {
    expect(read({})).toEqual(nothing);
    expect(writeQuery(nothing)).toEqual({});
  });

  it('writes what it reads', () => {
    const params = {
      from: '1899-01-01',
      to: '2028-02-29',
      accountId: 'a1',
      categoryId: 'c1',
      type: 'INCOME',
      page: '3',
      size: '100',
    };

    expect(writeQuery(read(params))).toEqual(params);
  });

  it('leaves the defaults out', () => {
    expect(writeQuery(read({ page: '1', size: '20', type: '', from: '' }))).toEqual({});
  });

  it.each([
    ['from', 'today'],
    ['from', '2026-1-5'],
    ['from', '2026-02-30'],
    ['from', '2027-02-29'],
    ['from', '2026-13-01'],
    ['from', '2026-01-00'],
    ['from', '0000-01-01'],
    ['to', '2026-04-31'],
    ['to', '+10000-01-01'],
    ['type', 'income'],
    ['type', 'BOTH'],
    ['page', '0'],
    ['page', '-1'],
    ['page', '1.5'],
    ['page', 'two'],
    // More than the API accepts.
    ['page', '21474838'],
    ['size', '0'],
    ['size', '33'],
    ['size', '1000'],
    ['size', 'all'],
  ])('ignores %s "%s"', (name, value) => {
    expect(read({ [name]: value })).toEqual(nothing);
  });

  it('ignores both dates when From is after To, and only then', () => {
    expect(read({ from: '2026-02-01', to: '2026-01-31' })).toEqual(nothing);
    expect(read({ from: '2026-02-01', to: '2026-02-01' }).filters.to).toBe('2026-02-01');
  });

  it('takes the first of a repeated parameter', () => {
    expect(read({ page: ['2', '5'] }).pageIndex).toBe(1);
  });
});
