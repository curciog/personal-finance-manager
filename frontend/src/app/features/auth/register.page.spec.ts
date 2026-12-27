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

    expect(api.match('/api/v1/auth/register')).toHaveLength(1);
  });

  it('shows a service message when the server fails', () => {
    page.form.setValue(data);
    page.submit();

    api.expectOne('/api/v1/auth/register').flush(null, { status: 500, statusText: 'Server Error' });

    expect(page.errorMessage()).toBe('Could not reach the service. Please try again later.');
  });

  it('says how long to wait after too many attempts', () => {
    page.form.setValue(data);
    page.submit();

    api.expectOne('/api/v1/auth/register').flush(null, {
      status: 429,
      statusText: 'Too Many Requests',
      headers: { 'Retry-After': '3600' },
    });

    expect(page.errorMessage()).toBe('Too many attempts. Try again in 60 minutes.');
  });

  it('puts the wait on the screen after too many attempts', async () => {
    const fixture = TestBed.createComponent(RegisterPage);
    const element: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();
    fixture.componentInstance.form.setValue(data);
    element.querySelector('form')!.dispatchEvent(new Event('submit'));

    api.expectOne('/api/v1/auth/register').flush(null, {
      status: 429,
      statusText: 'Too Many Requests',
      headers: { 'Retry-After': '3600' },
    });
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'Too many attempts. Try again in 60 minutes.',
    );
  });

  it('shows on the password field that the password is too common', async () => {
    const fixture = TestBed.createComponent(RegisterPage);
    const element: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();
    fixture.componentInstance.form.setValue(data);
    element.querySelector('form')!.dispatchEvent(new Event('submit'));

    api
      .expectOne('/api/v1/auth/register')
      .flush(
        { errors: [{ field: 'password', message: 'is too easy to guess' }] },
        { status: 400, statusText: 'Bad Request' },
      );
    await fixture.whenStable();

    expect(element.querySelector('mat-error')?.textContent?.trim()).toBe(
      'This password is too common. Choose another one.',
    );
    expect(element.querySelector('[role="alert"]')).toBeNull();

    fixture.componentInstance.form.controls.password.setValue('another-password');
    expect(fixture.componentInstance.form.valid).toBe(true);
  });

  it('keeps the general message when the password is refused for another reason', () => {
    page.form.setValue(data);
    page.submit();

    api
      .expectOne('/api/v1/auth/register')
      .flush(
        { errors: [{ field: 'password', message: 'size must be between 8 and 72' }] },
        { status: 400, statusText: 'Bad Request' },
      );

    expect(page.errorMessage()).toBe(
      'Could not create your account. Check the data and try again.',
    );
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
