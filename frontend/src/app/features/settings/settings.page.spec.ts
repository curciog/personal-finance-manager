import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { chooseTheme } from '../../core/theme';
import { fakeScreen } from '../../shared/screen.fake';
import { Correction, TransactionService } from '../transactions/transaction.service';
import { SettingsPage } from './settings.page';

describe('SettingsPage', () => {
  let fixture: ComponentFixture<SettingsPage>;
  let page: SettingsPage;
  let element: HTMLElement;
  let api: HttpTestingController;
  let notify: ReturnType<typeof vi.spyOn>;
  let screen: ReturnType<typeof fakeScreen>;

  const data = {
    currentPassword: 'Test-passphrase-42',
    newPassword: 'Another-passphrase-7',
    confirmation: 'Another-passphrase-7',
  };

  beforeEach(async () => {
    screen = fakeScreen();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        screen.provider,
      ],
    });
    api = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(AuthService);
    auth.login('ana@example.com', 'password').subscribe();
    api.expectOne('/api/v1/auth/login').flush({ accessToken: 'token' });
    api.expectOne('/api/v1/users/me').flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
    notify = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

    fixture = TestBed.createComponent(SettingsPage);
    page = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => api.verify());

  const submit = async (values = data): Promise<void> => {
    page.form.setValue(values);
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };
  // The errors on screen, each with the label of its field.
  const fieldErrors = (): [string, string][] =>
    [...element.querySelectorAll('mat-form-field')]
      .filter((field) => field.querySelector('mat-error'))
      .map((field) => [
        field.querySelector('mat-label')!.textContent!.trim(),
        field.querySelector('mat-error')!.textContent!.trim(),
      ]);
  const alert = (): string | undefined =>
    element.querySelector('[role="alert"]')?.textContent?.trim();
  const refuse = async (status: number, body: object | null, headers = {}): Promise<void> => {
    api
      .expectOne('/api/v1/users/me/password')
      .flush(body, { status, statusText: 'Error', headers });
    await fixture.whenStable();
  };

  const signOutButton = (): HTMLButtonElement | undefined =>
    [...element.querySelectorAll('button')].find((item) => item.textContent!.trim() === 'Sair');
  const onAPhone = async (): Promise<void> => {
    screen.resize(375);
    await fixture.whenStable();
  };

  it('has the way out on a computer too, as the menu has none', () => {
    expect(signOutButton()).toBeDefined();
  });

  it('draws the way out with its icon', async () => {
    await onAPhone();

    expect(signOutButton()!.querySelector('app-icon')?.getAttribute('name')).toBe('signOut');
  });

  it('signs out from the page on a phone, and shows the login', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await onAPhone();
    const transactions = TestBed.inject(TransactionService);
    transactions.draft.set({ userId: '1', cents: 500 });
    transactions.corrections.set(new Map([['t1', {} as Correction]]));

    signOutButton()!.click();
    api.expectOne('/api/v1/auth/logout').flush(null);

    expect(transactions.draft()).toBeNull();
    expect(transactions.corrections().size).toBe(0);
    expect(navigate).toHaveBeenCalledWith(['/login'], expect.anything());
    expect(TestBed.inject(AuthService).accessToken).toBeNull();
  });

  it('says that it could not sign out, and stays', async () => {
    await onAPhone();

    signOutButton()!.click();
    api.expectOne('/api/v1/auth/logout').flush(null, { status: 500, statusText: 'Error' });

    expect(notify).toHaveBeenCalledWith(
      'Você continua conectado: não deu para sair. Tente de novo.',
      'Fechar',
      { duration: 5000 },
    );
    expect(TestBed.inject(AuthService).accessToken).toBe('token');
  });

  it('shows the name and the email', () => {
    expect([...element.querySelectorAll('dd')].map((item) => item.textContent!.trim())).toEqual([
      'Ana',
      'ana@example.com',
    ]);
  });

  it('sends the two passwords, once', async () => {
    await submit();
    await submit();

    const request = api.expectOne('/api/v1/users/me/password');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      currentPassword: 'Test-passphrase-42',
      newPassword: 'Another-passphrase-7',
    });
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('clears the form and says that the other devices were signed out', async () => {
    await submit();

    api
      .expectOne('/api/v1/users/me/password')
      .flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    expect(notify).toHaveBeenCalledWith(
      'Senha trocada. Os outros aparelhos saíram.',
      'Fechar',
      expect.anything(),
    );
    expect(page.form.getRawValue()).toEqual({
      currentPassword: '',
      newPassword: '',
      confirmation: '',
    });
    // The empty fields must not be shown as mistakes.
    expect(fieldErrors()).toEqual([]);
    expect(page.saving()).toBe(false);
  });

  it.each([
    ['currentPassword', 'is incorrect', 'Senha atual', 'A senha atual não confere. Tente de novo.'],
    [
      'newPassword',
      'is too easy to guess',
      'Nova senha',
      'Essa senha é muito comum. Escolha outra.',
    ],
    [
      'newPassword',
      'must be different from the current password',
      'Nova senha',
      'Escolha uma senha diferente da atual.',
    ],
    ['newPassword', 'is too long', 'Nova senha', 'Essa senha é longa demais. Use uma menor.'],
    // The messages of the built-in rules come in the language of the browser.
    [
      'newPassword',
      'tamanho deve ser entre 8 e 72',
      'Nova senha',
      'Essa senha não foi aceita. Escolha outra.',
    ],
  ])('shows on its field that %s %s', async (field, message, label, text) => {
    await submit();

    await refuse(400, { errors: [{ field, message }] });

    expect(fieldErrors()).toEqual([[label, text]]);
    expect(alert()).toBeUndefined();
    expect(page.form.getRawValue()).toEqual(data);
    expect(page.saving()).toBe(false);
  });

  it('accepts the form again after the refused field is changed', async () => {
    await submit();
    await refuse(400, { errors: [{ field: 'currentPassword', message: 'is incorrect' }] });

    page.form.controls.currentPassword.setValue('Test-passphrase-43');

    expect(page.form.valid).toBe(true);
  });

  it('says how long to wait after too many attempts', async () => {
    await submit();

    await refuse(429, null, { 'Retry-After': '900' });

    expect(alert()).toBe('Muitas tentativas. Tente de novo em 15 minutos.');
  });

  it.each([
    [500, 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.'],
    [400, 'A senha não foi trocada. Tente de novo.'],
  ])('shows a general message for a %i without field errors', async (status, message) => {
    await submit();

    await refuse(status, null);

    expect(alert()).toBe(message);
  });

  it.each([
    [
      { ...data, confirmation: 'something-else' },
      'Repita a nova senha',
      'As senhas não são iguais. Escreva a mesma nas duas.',
    ],
    [
      { ...data, newPassword: 'short', confirmation: 'short' },
      'Nova senha',
      'A nova senha precisa de pelo menos 8 caracteres.',
    ],
    [
      { ...data, newPassword: 'x'.repeat(73), confirmation: 'x'.repeat(73) },
      'Nova senha',
      'Use até 72 caracteres.',
    ],
  ])('does not send what is wrong on its face: %o', async (values, label, text) => {
    await submit(values);

    expect(fieldErrors()).toEqual([[label, text]]);
    api.expectNone('/api/v1/users/me/password');
  });

  describe('the appearance', () => {
    const radios = (): HTMLInputElement[] => [
      ...element.querySelectorAll<HTMLInputElement>('[type=radio]'),
    ];
    const choice = (): (string | null)[] => [
      document.documentElement.getAttribute('data-tema'),
      localStorage.getItem('tema'),
    ];

    afterEach(() => {
      vi.restoreAllMocks();
      localStorage.clear();
      document.documentElement.removeAttribute('data-tema');
    });

    it('offers the three themes as radios of one group, that of the system checked', () => {
      expect(element.querySelector('fieldset legend')!.textContent!.trim()).toBe('Aparência');
      expect(
        radios().map((radio) => [radio.labels![0].textContent!.trim(), radio.checked]),
      ).toEqual([
        ['Igual ao aparelho', true],
        ['Claro', false],
        ['Escuro', false],
      ]);
      expect(new Set(radios().map((radio) => radio.name)).size).toBe(1);
    });

    it('changes the theme at once and keeps it on the device, without calling the API', () => {
      const [system, light, dark] = radios();

      dark.click();
      expect(choice()).toEqual(['escuro', 'escuro']);

      light.click();
      expect(choice()).toEqual(['claro', 'claro']);

      system.click();
      expect(choice()).toEqual([null, null]);
      // afterEach fails on any request.
    });

    it('still changes the theme when the browser blocks the storage', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('blocked', 'SecurityError');
      });

      radios()[2].click();

      expect(choice()).toEqual(['escuro', null]);
    });

    it('opens with the theme of the page checked', async () => {
      document.documentElement.setAttribute('data-tema', 'escuro');
      const again = TestBed.createComponent(SettingsPage);
      await again.whenStable();

      const checked = again.nativeElement.querySelector('[type=radio]:checked') as HTMLInputElement;

      expect(checked.value).toBe('escuro');
    });

    it('moves the check when the theme is changed elsewhere, as by the button of the menu', async () => {
      const checked = (): boolean[] => radios().map((radio) => radio.checked);

      chooseTheme('escuro');
      await vi.waitFor(() => expect(checked()).toEqual([false, false, true]));

      chooseTheme('claro');
      await vi.waitFor(() => expect(checked()).toEqual([false, true, false]));
    });
  });

  it('checks the confirmation again when the new password changes', async () => {
    page.form.setValue(data);

    page.form.controls.newPassword.setValue('Changed-afterwards-1');

    expect(page.form.controls.confirmation.hasError('mismatch')).toBe(true);
  });
});
