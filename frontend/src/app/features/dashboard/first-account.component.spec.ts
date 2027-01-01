import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth/auth.service';
import { fakeScreen } from '../../shared/screen.fake';
import { FirstAccountComponent } from './first-account.component';

describe('FirstAccountComponent', () => {
  let fixture: ComponentFixture<FirstAccountComponent>;
  let api: HttpTestingController;
  let screen: ReturnType<typeof fakeScreen>;
  let created: number;

  const find = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);
  const input = (id: string): HTMLInputElement => find('#' + id) as HTMLInputElement;
  const help = (id: string): string => find(`#${id}-help`)!.textContent!.trim();
  const type = (id: string, value: string): void => {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
  };
  const send = async (): Promise<void> => {
    find('button[type=submit]')!.click();
    await fixture.whenStable();
  };
  const request = () => api.expectOne('/api/v1/accounts');

  const open = async (width = 1280): Promise<void> => {
    screen = fakeScreen(width);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        screen.provider,
        { provide: AuthService, useValue: { user: signal({ name: ' Marina  Alves' }) } },
      ],
    });
    fixture = TestBed.createComponent(FirstAccountComponent);
    api = TestBed.inject(HttpTestingController);
    created = 0;
    fixture.componentInstance.created.subscribe(() => created++);
    // In the page, or nothing in it takes the focus.
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();
  };

  afterEach(() => {
    try {
      api.verify();
    } finally {
      fixture.nativeElement.remove();
      TestBed.resetTestingModule();
    }
  });

  it('welcomes by the first name on a computer, with the form on the stone', async () => {
    await open();

    expect(find('h1')!.textContent).toBe('Boas-vindas, Marina');
    expect(find('app-stone form')).not.toBeNull();
  });

  it('has the stone as the title on a phone, and keeps what was typed across widths', async () => {
    await open();
    type('name', 'Carteira');

    screen.resize(375);
    await fixture.whenStable();

    expect(find('h1')!.textContent).toBe('Comece pela conta que você mais usa.');
    expect(find('app-stone form')).toBeNull();
    expect(input('name').value).toBe('Carteira');
  });

  it.each([
    ['', 0],
    ['1.250,00', 1250],
    ['-80,5', -80.5],
  ])('creates a checking account with the balance "%s" as %s', async (balance, initialBalance) => {
    await open();
    type('name', 'Itaú');
    type('balance', balance);
    await send();

    const asked = request();
    expect(asked.request.method).toBe('POST');
    expect(asked.request.body).toEqual({
      name: 'Itaú',
      description: null,
      type: 'CHECKING',
      initialBalance,
    });
    asked.flush({ id: 'a1' });
    expect(created).toBe(1);
  });

  it.each([
    ['name', '', 'A conta precisa de um nome.'],
    ['name', '   ', 'A conta precisa de um nome.'],
    ['name', 'a'.repeat(101), 'Use até 100 caracteres.'],
    ['balance', 'dez', 'Não entendi o saldo. Escreva como 1.250,00.'],
    ['balance', 'R$ 10', 'Não entendi o saldo. Escreva como 1.250,00.'],
    ['balance', '1,234', 'Não entendi o saldo. Escreva como 1.250,00.'],
  ])('does not send the %s "%s", and goes to it', async (id, value, message) => {
    await open();
    type('name', 'Itaú');
    type(id, value);
    await send();

    expect(help(id)).toBe(message);
    expect(input(id).getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(input(id));
  });

  it('creates one account for two clicks in a row', async () => {
    await open();
    type('name', 'Itaú');
    const button = find('button[type=submit]')!;
    // Both before the screen is drawn again.
    button.click();
    button.click();

    // Fails with more than one request.
    request().flush({ id: 'a1' });
    expect(created).toBe(1);
  });

  const service = 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.';
  const refused = 'A conta não foi salva. Confira os dados e tente de novo.';

  // 0 is no answer at all, as without a network.
  it.each([
    [500, service],
    [0, service],
    [400, refused],
  ])(
    'keeps the two fields when it fails with %s, says why below, and tries again',
    async (status, said) => {
      await open();
      type('name', 'Itaú');
      type('balance', '-1.250,5');
      await send();

      request().flush(null, { status, statusText: 'Error' });
      await fixture.whenStable();

      const reason = find('[role=alert]')!;
      expect(reason.textContent).toBe(said);
      expect(input('balance').compareDocumentPosition(reason)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect([input('name').value, input('balance').value]).toEqual(['Itaú', '-1.250,5']);
      expect(find('button[type=submit]')!.getAttribute('aria-disabled')).toBe('false');
      expect(created).toBe(0);

      await send();
      expect(find('[role=alert]')).toBeNull();
      request().flush({ id: 'a1' });
      expect(created).toBe(1);
    },
  );
});
