import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Transaction, TransactionData, TransactionService } from './transaction.service';

describe('TransactionService', () => {
  let service: TransactionService;
  let api: HttpTestingController;

  const data: TransactionData = {
    accountId: 'a1',
    categoryId: 'c1',
    description: 'Lunch',
    amount: 10.5,
    transactionDate: '2026-12-24',
    notes: null,
  };
  const saved: Transaction = { ...data, id: 't1', type: 'EXPENSE' };

  // Read from the URL, which is what actually goes to the server.
  const sentParams = (): Record<string, string> => {
    const { request } = api.expectOne((r) => r.url === '/api/v1/transactions');
    return Object.fromEntries(new URL(request.urlWithParams, 'http://localhost').searchParams);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TransactionService);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  it('sends only the page and the size without filters', () => {
    service.list(0, 20).subscribe();

    expect(sentParams()).toEqual({ page: '0', size: '20' });
  });

  it('sends every filled filter', () => {
    const filters = {
      from: '2026-12-01',
      to: '2026-12-31',
      accountId: 'a1',
      categoryId: 'c1',
      type: 'EXPENSE' as const,
    };

    service.list(2, 10, filters).subscribe();

    expect(sentParams()).toEqual({ ...filters, page: '2', size: '10' });
  });

  it('leaves out the empty filters', () => {
    service
      .list(0, 20, { from: '2026-12-01', to: '', accountId: null, categoryId: undefined, type: '' })
      .subscribe();

    expect(sentParams()).toEqual({ from: '2026-12-01', page: '0', size: '20' });
  });

  describe('all of a filter', () => {
    const month = { from: '2026-12-01', to: '2026-12-31' };
    const received = vi.fn();
    const failed = vi.fn();
    const pageUrl = (page: number) =>
      `/api/v1/transactions?from=${month.from}&to=${month.to}&page=${page}&size=100`;
    // Each row tells which page it came in.
    const answer = (page: number, totalPages: number) =>
      api.expectOne(pageUrl(page)).flush({ items: [{ ...saved, id: `t${page}` }], totalPages });
    const ids = () => received.mock.lastCall![0].map(({ id }: Transaction) => id);

    beforeEach(() => {
      received.mockReset();
      failed.mockReset();
      service.listAll(month).subscribe({ next: received, error: failed });
    });

    it('asks for the first page, and then for the others, keeping their order', () => {
      answer(0, 3);
      expect(received).not.toHaveBeenCalled();
      // Answered out of order.
      answer(2, 3);
      answer(1, 3);

      expect(ids()).toEqual(['t0', 't1', 't2']);
    });

    it.each([0, 1])('asks for nothing else when there are %s pages', (totalPages) => {
      answer(0, totalPages);

      expect(ids()).toEqual(['t0']);
    });

    it('fails as a whole when one page fails', () => {
      answer(0, 2);

      api.expectOne(pageUrl(1)).flush(null, { status: 500, statusText: 'Server Error' });

      expect(failed).toHaveBeenCalledOnce();
      expect(received).not.toHaveBeenCalled();
    });
  });

  it('gets one transaction by id', () => {
    const received = vi.fn();
    service.get('t1').subscribe(received);

    api.expectOne({ method: 'GET', url: '/api/v1/transactions/t1' }).flush(saved);

    expect(received).toHaveBeenCalledExactlyOnceWith(saved);
  });

  it('creates a transaction', () => {
    service.create(data).subscribe();

    const { request } = api.expectOne({ method: 'POST', url: '/api/v1/transactions' });
    expect(request.body).toEqual(data);
  });

  it('updates a transaction', () => {
    service.update('t1', data).subscribe();

    const { request } = api.expectOne({ method: 'PUT', url: '/api/v1/transactions/t1' });
    expect(request.body).toEqual(data);
  });

  it('deletes a transaction by id', () => {
    const completed = vi.fn();
    service.delete('t1').subscribe({ complete: completed });

    api.expectOne({ method: 'DELETE', url: '/api/v1/transactions/t1' }).flush(null);

    expect(completed).toHaveBeenCalledOnce();
  });

  it('does not send the id or the type, even when given a whole transaction', () => {
    service.create(saved).subscribe();
    service.update('t1', saved).subscribe();

    expect(api.expectOne({ method: 'POST' }).request.body).toEqual(data);
    expect(api.expectOne({ method: 'PUT' }).request.body).toEqual(data);
  });
});
