import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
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

    expect(page.errorMessage()).toBe(
      'Não foi possível falar com o serviço. Tente de novo daqui a pouco.',
    );
  });

  it('says how long to wait after too many attempts', () => {
    page.form.setValue(data);
    page.submit();

    api.expectOne('/api/v1/auth/register').flush(null, {
      status: 429,
      statusText: 'Too Many Requests',
      headers: { 'Retry-After': '3600' },
    });

    expect(page.errorMessage()).toBe('Muitas tentativas. Tente de novo em 60 minutos.');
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
      'Muitas tentativas. Tente de novo em 60 minutos.',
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

    // Sent without the field ever being left, as with Enter, and the error still shows.
    const help = element.querySelector('#password-help')!;
    expect(help.textContent!.trim()).toBe('Essa senha é muito comum. Escolha outra.');
    expect(help.closest('.field')!.classList).toContain('wrong');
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

    expect(page.errorMessage()).toBe('A conta não foi criada. Confira os dados e tente de novo.');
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
      'Conta criada, mas a página não abriu. Recarregue a página e entre.',
    );
  });

  describe('the screen', () => {
    let fixture: ComponentFixture<RegisterPage>;
    let element: HTMLElement;

    beforeEach(async () => {
      fixture = TestBed.createComponent(RegisterPage);
      element = fixture.nativeElement;
      await fixture.whenStable();
    });

    const text = (selector: string): string =>
      element.querySelector(selector)!.textContent!.replace(/\s+/g, ' ').trim();
    const input = (id: string): HTMLInputElement => element.querySelector('#' + id)!;
    const links = (): [string, string | null][] =>
      [...element.querySelectorAll('a')].map((link) => [
        link.textContent!.trim(),
        link.getAttribute('href'),
      ]);
    const type = (id: string, value: string): void => {
      input(id).value = value;
      input(id).dispatchEvent(new Event('input'));
    };
    const leave = async (id: string): Promise<void> => {
      input(id).dispatchEvent(new Event('blur'));
      await fixture.whenStable();
    };
    const send = async (): Promise<void> => {
      element.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await fixture.whenStable();
    };
    // Whether the field is marked as wrong, for the eyes and for a screen reader, and what it says.
    const field = (id: string): [boolean, string | null, string] => [
      input(id).closest('.field')!.classList.contains('wrong'),
      input(id).getAttribute('aria-invalid'),
      text('#' + input(id).getAttribute('aria-describedby')),
    ];

    it('has the texts and the three fields that were asked for', () => {
      expect(text('main h1')).toBe('Vamos começar');
      expect(text('.lead')).toBe('Três campos e você já pode anotar.');
      expect(
        [...element.querySelectorAll('label')].map((l) => [l.textContent!.trim(), l.control?.id]),
      ).toEqual([
        ['Seu nome ou apelido', 'name'],
        ['E-mail', 'email'],
        ['Senha', 'password'],
      ]);
      expect(text('.other')).toBe('Já usa o Lápis? Entrar');
      expect(links()).toEqual([['Entrar', '/login']]);
    });

    it('says the rule of the password from the start, and marks it when broken', async () => {
      const rule = 'Use pelo menos 8 caracteres.';
      expect(field('password')).toEqual([false, 'false', rule]);

      type('password', 'short');
      await leave('password');

      expect(field('password')).toEqual([true, 'true', rule]);
    });

    it('marks every field left empty when the form is sent', async () => {
      await send();

      expect(field('name')).toEqual([true, 'true', 'Escreva o seu nome.']);
      expect(field('email')[0]).toBe(true);
      expect(field('password')[0]).toBe(true);
    });

    it('shows the password while "Mostrar" is pressed, without sending the form', async () => {
      const reveal = element.querySelector<HTMLButtonElement>('.reveal')!;
      const state = (): [string, string | null] => [
        input('password').type,
        reveal.getAttribute('aria-pressed'),
      ];
      expect(reveal.textContent!.trim()).toBe('Mostrar');
      expect(state()).toEqual(['password', 'false']);
      expect(input('password').getAttribute('autocomplete')).toBe('new-password');

      reveal.click();
      await fixture.whenStable();
      expect(state()).toEqual(['text', 'true']);

      reveal.click();
      await fixture.whenStable();
      expect(state()).toEqual(['password', 'false']);
    });

    it('has the drawings of the kit in the page, hidden from screen readers', () => {
      const drawings = ['app-computer-drawing', 'app-phone-drawing'].map((name) =>
        element.querySelector(`${name} > svg`)!,
      );

      expect(drawings.map((svg) => svg.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
      // What a drawing in an <img> could not do: take its color and its handwriting from the page.
      const parts = drawings.flatMap((svg) => [...svg.querySelectorAll<SVGElement>('path, text')]);
      expect(
        parts.filter((part) => !part.getAttribute('style')!.includes('var(--desenho')),
      ).toEqual([]);
      const written = [...drawings[0].querySelectorAll('text')];
      expect(written.map((word) => word.textContent!.trim())).toContain('pão');
      expect(written.every((w) => w.getAttribute('style')!.includes('var(--fonte-mao'))).toBe(true);
      expect(element.querySelector('img')).toBeNull();
      expect(text('.phrase')).toBe('Suas contas, na ponta do lápis.');
      expect(element.querySelector('mat-form-field, mat-card, [mat-flat-button]')).toBeNull();
    });
  });
});
