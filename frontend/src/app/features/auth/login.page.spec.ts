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

  afterEach(() => {
    // A failed check must not leave the test module behind for the next test.
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('does not call the API when the form is empty', () => {
    page.submit();

    api.expectNone('/api/v1/auth/login');
    expect(page.mistakes.has('email')).toBe(true);
    expect(page.mistakes.has('password')).toBe(true);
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
    // Goes into the field and out of it.
    const leave = async (id: string): Promise<void> => {
      input(id).focus();
      input(id).blur();
      await fixture.whenStable();
    };
    const focused = (): string | undefined => document.activeElement?.id;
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

    it('says nothing of a field that is left empty', async () => {
      await leave('email');
      await leave('password');

      expect(field('email')).toEqual([false, 'false', '']);
      expect(field('password')).toEqual([false, 'false', '']);
    });

    it('marks a field filled in wrong once it is left, and not while it is typed', async () => {
      const wrong = [true, 'true', 'Confira o e-mail. Escreva como nome@exemplo.com.br.'];
      input('email').focus();
      type('email', 'ana');
      await fixture.whenStable();
      expect(field('email')).toEqual([false, 'false', '']);

      input('email').blur();
      await fixture.whenStable();
      expect(field('email')).toEqual(wrong);

      input('email').focus();
      type('email', 'ana@example.com');
      await fixture.whenStable();
      expect(field('email')).toEqual([false, 'false', '']);

      // Left right, so a new visit starts over.
      input('email').blur();
      input('email').focus();
      type('email', 'ana@');
      await fixture.whenStable();
      expect(field('email')).toEqual([false, 'false', '']);
      input('email').blur();
      await fixture.whenStable();
      expect(field('email')).toEqual(wrong);
    });

    it('marks every wrong field when sent, and puts the cursor in the first one', async () => {
      await send();

      expect(field('email')[0]).toBe(true);
      expect(field('password')).toEqual([true, 'true', 'Escreva a sua senha.']);
      expect(focused()).toBe('email');
      for (const id of ['email', 'password']) {
        const help = input(id).closest('.control')!.nextElementSibling;
        expect(help!.id).toBe(input(id).getAttribute('aria-describedby'));
      }

      type('email', 'ana@example.com');
      await send();
      expect(focused()).toBe('password');
    });

    it('keeps the mistake that sending showed until the field is right', async () => {
      await send();

      await leave('email');
      expect(field('email')[0]).toBe(true);

      type('email', 'ana@example.com');
      await fixture.whenStable();
      expect(field('email')).toEqual([false, 'false', '']);
    });

    it('stays at "Entrando…" until the page opens, without sending again', async () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      const label = (): string => text('button[type=submit]');
      type('email', 'ana@example.com');
      type('password', 'password123');
      await send();

      api
        .expectOne('/api/v1/auth/login')
        .flush({ accessToken: 'fake-token', tokenType: 'Bearer', expiresIn: 900 });
      await send();
      expect(label()).toBe('Entrando…');

      api.expectOne('/api/v1/users/me').flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
      await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
      // afterEach fails if any of these sent the form again.
      await send();
      expect(label()).toBe('Entrando…');
    });

    it.each([0, 500])('keeps the general notice when the service answers %s', async (status) => {
      type('email', 'ana@example.com');
      type('password', 'password123');
      await send();

      api.expectOne('/api/v1/auth/login').flush(null, { status, statusText: 'Error' });
      await fixture.whenStable();

      expect(text('[role="alert"]')).toBe('Algo deu errado. Tente de novo.');
    });

    it('does not send a filled form when "Mostrar" is clicked', async () => {
      type('email', 'ana@example.com');
      type('password', 'password123');

      element.querySelector<HTMLButtonElement>('.reveal')!.click();
      await fixture.whenStable();

      expect(api.match('/api/v1/auth/login')).toHaveLength(0);
    });

    it('says "Entrando…" while sending, and does not send again', async () => {
      const button = element.querySelector<HTMLButtonElement>('button[type=submit]')!;
      type('email', 'ana@example.com');
      type('password', 'password123');

      await send();
      expect(button.textContent!.trim()).toBe('Entrando…');
      expect(button.getAttribute('aria-disabled')).toBe('true');
      // Not disabled, which would drop the focus of who sent it with the keyboard.
      expect(button.disabled).toBe(false);
      await send();
      // Nor does what was changed in the meantime count as a new attempt.
      type('email', '');
      await send();
      expect(field('email')[0]).toBe(false);

      api.expectOne('/api/v1/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });
      await fixture.whenStable();
      expect(button.textContent!.trim()).toBe('Entrar');
      expect(button.getAttribute('aria-disabled')).toBe('false');
      expect(text('[role="alert"]')).toBe('E-mail ou senha não conferem. Tente de novo.');
    });

    it('shows and hides the password, keeping what was typed', async () => {
      const reveal = element.querySelector<HTMLButtonElement>('.reveal')!;
      const state = (): string[] => [
        input('password').type,
        input('password').value,
        reveal.textContent!.trim(),
      ];
      expect(input('password').getAttribute('autocomplete')).toBe('current-password');
      type('password', 'typed by hand');
      expect(state()).toEqual(['password', 'typed by hand', 'Mostrar']);

      reveal.click();
      await fixture.whenStable();
      expect(state()).toEqual(['text', 'typed by hand', 'Esconder']);

      reveal.click();
      await fixture.whenStable();
      expect(state()).toEqual(['password', 'typed by hand', 'Mostrar']);
    });

    it.each(['.reveal', 'button[type=submit]'])(
      'leaves the cursor in the field when %s is clicked',
      (selector) => {
        const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });

        element.querySelector(selector)!.dispatchEvent(press);

        // A press that is prevented does not move the focus.
        expect(press.defaultPrevented).toBe(true);
      },
    );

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
