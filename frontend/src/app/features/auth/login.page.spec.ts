import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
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

  describe('the screen', () => {
    let fixture: ComponentFixture<LoginPage>;
    let element: HTMLElement;

    beforeEach(async () => {
      fixture = TestBed.createComponent(LoginPage);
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

    it('has the texts and the fields of the kit, and no way to recover a password', () => {
      expect(text('main h1')).toBe('Que bom te ver de novo');
      expect(text('.lead')).toBe('Suas contas estão onde você deixou.');
      expect(
        [...element.querySelectorAll('label')].map((l) => [l.textContent!.trim(), l.control?.id]),
      ).toEqual([
        ['E-mail', 'email'],
        ['Senha', 'password'],
      ]);
      expect(input('email').placeholder).toBe('voce@exemplo.com.br');
      expect(text('.other')).toBe('Primeira vez aqui? Criar conta');
      // "Esqueci a senha" is left out until there is something behind it.
      expect(links()).toEqual([['Criar conta', '/register']]);
    });

    it('marks a field as wrong once it is left, and says what is expected', async () => {
      expect(field('email')).toEqual([false, 'false', '']);

      type('email', 'ana');
      await leave('email');
      expect(field('email')).toEqual([
        true,
        'true',
        'Confira o e-mail. Escreva como nome@exemplo.com.br.',
      ]);
      expect(field('password')).toEqual([false, 'false', '']);

      type('email', 'ana@example.com');
      await fixture.whenStable();
      expect(field('email')).toEqual([false, 'false', '']);
    });

    it('marks every field left empty when the form is sent', async () => {
      await send();

      expect(field('email')[0]).toBe(true);
      expect(field('password')).toEqual([true, 'true', 'Escreva a sua senha.']);
    });

    it('keeps the button in reach of the keyboard while signing in', async () => {
      const button = element.querySelector<HTMLButtonElement>('button[type=submit]')!;
      type('email', 'ana@example.com');
      type('password', 'password123');

      await send();
      expect(button.textContent!.trim()).toBe('Entrando...');
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.disabled).toBe(false);
      await send();

      // One request, although the button was used twice.
      api.expectOne('/api/v1/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });
      await fixture.whenStable();
      expect(button.textContent!.trim()).toBe('Entrar');
      expect(button.getAttribute('aria-disabled')).toBe('false');
      expect(text('[role="alert"]')).toBe('E-mail ou senha não conferem. Tente de novo.');
    });

    it('shows the password while "Mostrar" is pressed, without sending the form', async () => {
      const reveal = element.querySelector<HTMLButtonElement>('.reveal')!;
      const state = (): [string, string | null] => [
        input('password').type,
        reveal.getAttribute('aria-pressed'),
      ];
      expect(reveal.textContent!.trim()).toBe('Mostrar');
      expect(state()).toEqual(['password', 'false']);
      expect(input('password').getAttribute('autocomplete')).toBe('current-password');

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
