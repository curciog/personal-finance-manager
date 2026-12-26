import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LoginPage } from './login.page';

describe('LoginPage', () => {
  let page: LoginPage;
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    page = TestBed.createComponent(LoginPage).componentInstance;
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  it('does not call the API when the form is empty', () => {
    page.submit();

    api.expectNone('/api/v1/auth/login');
  });

  it('sends only one request when submitted twice', () => {
    page.form.setValue({ email: 'test@example.com', password: 'password123' });
    page.submit();
    page.submit();

    api.expectOne('/api/v1/auth/login');
  });

  it('shows a message when the credentials are wrong', () => {
    page.form.setValue({ email: 'test@example.com', password: 'wrong-password' });
    page.submit();

    api
      .expectOne('/api/v1/auth/login')
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(page.errorMessage()).toBe('Invalid email or password.');
  });

  it('releases the button when the dashboard cannot be opened', async () => {
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(false);
    page.form.setValue({ email: 'test@example.com', password: 'password123' });
    page.submit();

    api
      .expectOne('/api/v1/auth/login')
      .flush({ accessToken: 'fake-token', tokenType: 'Bearer', expiresIn: 900 });
    api
      .expectOne('/api/v1/users/me')
      .flush({ id: '1', name: 'Test User', email: 'test@example.com' });

    await vi.waitFor(() => expect(page.loading()).toBe(false));
    expect(page.errorMessage()).toBe(
      'Signed in, but the page could not be opened. Please reload.',
    );
  });
});