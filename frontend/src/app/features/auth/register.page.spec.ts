import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RegisterPage } from './register.page';

describe('RegisterPage', () => {
  let page: RegisterPage;
  let api: HttpTestingController;

  const data = { name: 'Test User', email: 'test@example.com', password: 'password123' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    page = TestBed.createComponent(RegisterPage).componentInstance;
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  it('sends only one request when submitted twice', () => {
    page.form.setValue(data);
    page.submit();
    page.submit();

    api.expectOne('/api/v1/auth/register');
  });

  it('shows a service message when the server fails', () => {
    page.form.setValue(data);
    page.submit();

    api
      .expectOne('/api/v1/auth/register')
      .flush(null, { status: 500, statusText: 'Server Error' });

    expect(page.errorMessage()).toBe('Could not reach the service. Please try again later.');
  });

  it.each([
    ['is cancelled', () => Promise.resolve(false)],
    ['fails', () => Promise.reject(new Error('Navigation failed'))],
  ])('releases the button when the navigation %s', async (_, navigate) => {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(navigate);
    page.form.setValue(data);
    page.submit();

    api.expectOne('/api/v1/auth/register').flush(null);
    api
      .expectOne('/api/v1/auth/login')
      .flush({ accessToken: 'fake-token', tokenType: 'Bearer', expiresIn: 900 });
    api
      .expectOne('/api/v1/users/me')
      .flush({ id: '1', name: 'Test User', email: 'test@example.com' });

    await vi.waitFor(() => expect(page.loading()).toBe(false));
    expect(page.errorMessage()).toBe(
      'Account created, but the page could not be opened. Please reload and sign in.',
    );
  });
});