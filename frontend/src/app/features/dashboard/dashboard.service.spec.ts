import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Dashboard, DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let service: DashboardService;
  let api: HttpTestingController;

  const december: Dashboard = {
    month: '2026-12',
    totalBalance: 120,
    income: 50,
    expense: 30,
    result: 20,
    expensesByCategory: [{ categoryId: 'c1', name: 'Food', color: '#000000', total: 30 }],
    monthlyTotals: [{ month: '2026-12', income: 50, expense: 30 }],
    hasAccounts: true,
    hasTransactions: true,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DashboardService);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  it('asks for the given month and returns what the API answers', () => {
    let received: Dashboard | undefined;

    service.get('2026-12').subscribe((dashboard) => (received = dashboard));

    const request = api.expectOne('/api/v1/dashboard?month=2026-12');
    expect(request.request.method).toBe('GET');
    request.flush(december);
    expect(received).toEqual(december);
  });

  it.each([
    ['no month is given', undefined],
    ['the month is empty', ''],
  ])('sends no month when %s', (_, month) => {
    service.get(month).subscribe();

    // Matched against the whole URL, so any parameter would make this fail.
    api.expectOne('/api/v1/dashboard').flush(december);
  });
});
