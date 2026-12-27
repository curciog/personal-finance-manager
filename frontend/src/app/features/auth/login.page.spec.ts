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
    // Touched fields are the ones that show their errors.
    expect(page.form.touched).toBe(true);
  });

  it('sends only one request when submitted twice', () => {
    page.form.setValue({ email: 'test@example.com', password: 'password123' });
    page.submit();
    page.submit();

    expect(api.match('/api/v1/auth/login')).toHaveLength(1);
  });

  it('shows a message when the credentials are wrong', () => {
    page.form.setValue({ email: 'test@example.com', password: 'wrong-password' });
    page.submit();

    api.expectOne('/api/v1/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(page.errorMessage()).toBe('E-mail ou senha não conferem. Tente de novo.');
  });

  it.each([
    ['900', 'Muitas tentativas. Tente de novo em 15 minutos.'],
    ['61', 'Muitas tentativas. Tente de novo em 2 minutos.'],
    ['1', 'Muitas tentativas. Tente de novo em 1 minuto.'],
  ])('says how long to wait when the server asks for %s seconds', (seconds, message) => {
    page.form.setValue({ email: 'test@example.com', password: 'wrong-password' });
    page.submit();

    api.expectOne('/api/v1/auth/login').flush(null, {
      status: 429,
      statusText: 'Too Many Requests',
      headers: { 'Retry-After': seconds },
    });

    expect(page.errorMessage()).toBe(message);
  });

  it('puts the wait on the screen after too many attempts', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    const element: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();
    fixture.componentInstance.form.setValue({
      email: 'test@example.com',
      password: 'wrong-password',
    });
    element.querySelector('form')!.dispatchEvent(new Event('submit'));

    api.expectOne('/api/v1/auth/login').flush(null, {
      status: 429,
      statusText: 'Too Many Requests',
      headers: { 'Retry-After': '900' },
    });
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'Muitas tentativas. Tente de novo em 15 minutos.',
    );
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
    expect(page.errorMessage()).toBe('Você entrou, mas a página não abriu. Recarregue a página.');
  });
});
