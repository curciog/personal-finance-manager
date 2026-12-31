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

  afterEach(() => {
    // A failed check must not leave the test module behind for the next test.
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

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
    expect(document.activeElement).toBe(element.querySelector('#password'));
    expect(element.querySelector('[role="alert"]')).toBeNull();

    const password = element.querySelector<HTMLInputElement>('#password')!;
    const typed = async (value: string): Promise<[string, boolean]> => {
      password.value = value;
      password.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      return [help.textContent!.trim(), help.closest('.field')!.classList.contains('wrong')];
    };
    expect(await typed('abc')).toEqual(['Use pelo menos 8 caracteres. Faltam 5.', true]);
    expect(await typed('another-password')).toEqual(['Use pelo menos 8 caracteres.', false]);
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

    const rule = 'Use pelo menos 8 caracteres.';

    it.each([
      ['', rule],
      ['a', `${rule} Faltam 7.`],
      ['abcde', `${rule} Faltam 3.`],
      ['abcdefg', `${rule} Falta 1.`],
      ['abcdefgh', rule],
    ])('counts what is missing of "%s", without marking it while typed', async (typed, said) => {
      input('password').focus();
      type('password', typed);
      await fixture.whenStable();

      expect(field('password')).toEqual([false, 'false', said]);
    });

    it('marks a short password once the field is left, "Mostrar" included', async () => {
      const reveal = element.querySelector<HTMLButtonElement>('.reveal')!;
      input('password').focus();
      type('password', 'abcde');

      reveal.focus();
      await fixture.whenStable();
      expect(field('password')[0]).toBe(false);

      reveal.blur();
      await fixture.whenStable();
      expect(field('password')).toEqual([true, 'true', `${rule} Faltam 3.`]);
    });

    it('says nothing of a field that is left empty', async () => {
      for (const id of ['name', 'email', 'password']) {
        await leave(id);
        expect(field(id).slice(0, 2)).toEqual([false, 'false']);
      }
    });

    it('marks every wrong field when sent, and puts the cursor in the first one', async () => {
      await send();

      expect(field('name')).toEqual([true, 'true', 'Escreva o seu nome.']);
      expect(field('email')[0]).toBe(true);
      expect(field('password')[0]).toBe(true);
      expect(focused()).toBe('name');
      for (const id of ['name', 'email', 'password']) {
        const help = input(id).closest('.control')!.nextElementSibling;
        expect(help!.id).toBe(input(id).getAttribute('aria-describedby'));
      }

      type('name', 'Ana');
      await send();
      expect(focused()).toBe('email');

      type('email', 'ana@example.com');
      await send();
      expect(focused()).toBe('password');
    });

    it('marks an e-mail filled in wrong once it is left, and no name that is filled', async () => {
      type('name', 'Ana');
      await leave('name');
      type('email', 'ana');
      await leave('email');

      expect(field('name')).toEqual([false, 'false', '']);
      expect(field('email')).toEqual([
        true,
        'true',
        'Confira o e-mail. Escreva como nome@exemplo.com.br.',
      ]);
    });

    it('refuses a name of more than 100 characters, and takes one of 100', async () => {
      type('name', 'a'.repeat(101));
      type('email', 'ana@example.com');
      type('password', 'password123');
      await leave('name');

      expect(field('name')).toEqual([true, 'true', 'Use até 100 caracteres.']);
      await send();
      expect(focused()).toBe('name');
      api.expectNone('/api/v1/auth/register');

      type('name', 'a'.repeat(100));
      await send();
      expect(field('name')).toEqual([false, 'false', '']);
      api.expectOne('/api/v1/auth/register');
    });

    // A letter with an accent takes two of the 72 bytes that the API accepts. Who typed fewer than 72
    // characters is not told to use up to 72.
    const tooManyBytes = 'Essa senha é longa demais. Use uma menor.';

    it.each([
      ['73 letters', 'x'.repeat(73), 'x'.repeat(72), 'Use até 72 caracteres.'],
      ['37 letters with accents', 'é'.repeat(37), 'é'.repeat(36), tooManyBytes],
      ['19 emojis', '🔑'.repeat(19), '🔑'.repeat(18), tooManyBytes],
    ])('refuses a password of %s, and takes one less', async (_, long, fits, message) => {
      type('name', 'Ana');
      type('email', 'ana@example.com');
      input('password').focus();
      type('password', long);
      await fixture.whenStable();

      // Said while typing, as what is missing is, and marked only on leaving.
      expect(field('password')).toEqual([false, 'false', message]);
      await leave('password');
      expect(field('password')).toEqual([true, 'true', message]);
      await send();
      expect(focused()).toBe('password');
      api.expectNone('/api/v1/auth/register');

      type('password', fits);
      await send();
      expect(field('password')).toEqual([false, 'false', rule]);
      api.expectOne('/api/v1/auth/register');
    });

    it('stays at "Criando…" until the page opens, without sending again', async () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const label = (): string => text('button[type=submit]');
      type('name', 'Ana');
      type('email', 'ana@example.com');
      type('password', 'password123');
      await send();

      // The account is created, then signed in to, and only then is there a page to open.
      api.expectOne('/api/v1/auth/register').flush(null);
      await send();
      expect(label()).toBe('Criando…');
      api
        .expectOne('/api/v1/auth/login')
        .flush({ accessToken: 'fake-token', tokenType: 'Bearer', expiresIn: 900 });
      await send();
      api.expectOne('/api/v1/users/me').flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
      await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
      // afterEach fails if any of these sent the form again.
      await send();
      expect(label()).toBe('Criando…');
    });

    it.each([
      [409, 'Esse e-mail já tem cadastro. Entre ou use outro.'],
      [0, 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.'],
    ])('shows at the top of the form the notice for the answer %s', async (status, notice) => {
      type('name', 'Ana');
      type('email', 'ana@example.com');
      type('password', 'password123');
      await send();

      api.expectOne('/api/v1/auth/register').flush(null, { status, statusText: 'Error' });
      await fixture.whenStable();

      expect(text('[role="alert"]')).toBe(notice);
      expect(text('button[type=submit]')).toBe('Criar conta');
    });

    it('does not send a filled form when "Mostrar" is clicked', async () => {
      type('name', 'Ana');
      type('email', 'ana@example.com');
      type('password', 'password123');

      element.querySelector<HTMLButtonElement>('.reveal')!.click();
      await fixture.whenStable();

      expect(api.match('/api/v1/auth/register')).toHaveLength(0);
    });

    it('says "Criando…" while sending, and does not send again', async () => {
      const button = element.querySelector<HTMLButtonElement>('button[type=submit]')!;
      type('name', 'Ana');
      type('email', 'ana@example.com');
      type('password', 'password123');

      await send();
      await send();
      expect(button.textContent!.trim()).toBe('Criando…');
      expect(button.getAttribute('aria-disabled')).toBe('true');

      api.expectOne('/api/v1/auth/register').flush(null, { status: 409, statusText: 'Conflict' });
      await fixture.whenStable();
      expect(button.textContent!.trim()).toBe('Criar conta');
    });

    it('shows and hides the password, keeping what was typed', async () => {
      const reveal = element.querySelector<HTMLButtonElement>('.reveal')!;
      const state = (): string[] => [
        input('password').type,
        input('password').value,
        reveal.textContent!.trim(),
      ];
      expect(input('password').getAttribute('autocomplete')).toBe('new-password');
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
