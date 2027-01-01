import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatSelectHarness } from '@angular/material/select/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import type { MockInstance } from 'vitest';
import { AccountFormPage } from './account-form.page';
import { Account } from './account.service';

describe('AccountFormPage', () => {
  let fixture: ComponentFixture<AccountFormPage>;
  let page: AccountFormPage;
  let api: HttpTestingController;
  let navigate: MockInstance<Router['navigate']>;

  // As typed on the form, and as sent to the API.
  const data = { name: 'Wallet', description: '', type: 'CASH' as const, initialBalance: '10,50' };
  const sent = { ...data, description: null, initialBalance: 10.5 };
  const saved: Account = { ...sent, id: '1', currentBalance: 99, active: true };

  const createPage = (id?: string, query: Record<string, string> = {}): void => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: {
        paramMap: of(convertToParamMap(id ? { id } : {})),
        snapshot: { queryParamMap: convertToParamMap(query) },
      },
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(AccountFormPage);
    page = fixture.componentInstance;
    api = TestBed.inject(HttpTestingController);
  };

  const submitButton = (): HTMLButtonElement =>
    fixture.nativeElement.querySelector('button[type=submit]');
  const cancelButton = (): HTMLButtonElement =>
    [...fixture.nativeElement.querySelectorAll('button')].find(
      (button: HTMLButtonElement) => button.textContent?.trim() === 'Cancelar',
    );

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => api.verify());

  it('offers the types of account in Portuguese', async () => {
    createPage();
    const types = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await types.open();

    const options = await types.getOptions();
    expect(await Promise.all(options.map((option) => option.getText()))).toEqual([
      'Corrente',
      'Poupança',
      'Dinheiro',
      'Investimento',
      'Outra',
    ]);
  });

  it('does not call the API when the form is invalid', () => {
    createPage();
    page.save();

    api.expectNone('/api/v1/accounts');
    // Touched fields are the ones that show their errors.
    expect(page.form.touched).toBe(true);
  });

  it('sends only one request when saved twice', () => {
    createPage();
    page.form.setValue(data);
    page.save();
    page.save();

    expect(api.match('/api/v1/accounts')).toHaveLength(1);
  });

  it('disables the button while saving', async () => {
    createPage();
    page.form.setValue(data);
    await fixture.whenStable();
    submitButton().click();
    await fixture.whenStable();

    expect(submitButton().disabled).toBe(true);
    api.expectOne('/api/v1/accounts');
  });

  it('creates the account and returns to the list', () => {
    createPage();
    page.form.setValue(data);
    page.save();

    const request = api.expectOne({ method: 'POST', url: '/api/v1/accounts' });
    expect(request.request.body).toEqual(sent);
    request.flush(saved);

    expect(navigate).toHaveBeenCalledWith(['/accounts']);
  });

  it('updates the account with the changed fields and returns to the list', () => {
    createPage('1');
    api.expectOne('/api/v1/accounts/1').flush(saved);
    expect(page.form.getRawValue()).toEqual({ ...data, initialBalance: '10,50' });

    const changes = {
      name: 'Trip fund',
      description: 'Next summer',
      type: 'SAVINGS' as const,
      initialBalance: '-7,25',
    };
    page.form.setValue(changes);
    page.save();

    const request = api.expectOne({ method: 'PUT', url: '/api/v1/accounts/1' });
    expect(request.request.body).toEqual({ ...changes, initialBalance: -7.25 });
    request.flush({ ...saved, ...changes, initialBalance: -7.25 });

    expect(navigate).toHaveBeenCalledWith(['/accounts']);
  });

  it.each([
    [400, 'A conta não foi salva. Confira os dados e tente de novo.'],
    [0, 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.'],
    [500, 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.'],
  ])('releases the button and explains a %s response', async (status, message) => {
    createPage();
    page.form.setValue(data);
    page.save();

    api.expectOne('/api/v1/accounts').flush(null, { status, statusText: 'Error' });
    await fixture.whenStable();

    expect(submitButton().disabled).toBe(false);
    expect(fixture.nativeElement.textContent).toContain(message);
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    ['is cancelled', () => Promise.resolve(false)],
    ['fails', () => Promise.reject(new Error('Navigation failed'))],
  ])('releases the button when the navigation %s', async (_, result) => {
    createPage();
    navigate.mockImplementation(result);
    page.form.setValue(data);
    page.save();
    api.expectOne('/api/v1/accounts').flush(saved);

    await vi.waitFor(() => expect(page.saving()).toBe(false));
    expect(page.errorMessage()).toBe(
      'Conta salva, mas a lista não abriu. Recarregue a página e abra Contas.',
    );

    // Saving again must change the account already created, not create another one.
    page.save();
    api.expectOne({ method: 'PUT', url: '/api/v1/accounts/1' });
  });

  it('goes back to the list on Cancel without saving', async () => {
    createPage();
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await fixture.whenStable();
    cancelButton().click();

    expect(String(navigateByUrl.mock.calls[0][0])).toBe('/accounts');
    api.expectNone('/api/v1/accounts');
  });

  it('disables Cancel while saving', async () => {
    createPage();
    page.form.setValue(data);
    page.save();
    await fixture.whenStable();

    expect(cancelButton().disabled).toBe(true);
    api.expectOne('/api/v1/accounts');
  });

  it('reads as an existing account when the list cannot be opened after creating', async () => {
    createPage();
    // A real failed navigation, because the router rewrites the URL when one fails.
    navigate.mockRestore();
    const router = TestBed.inject(Router);
    router.resetConfig([{ path: 'accounts/new', children: [] }]);
    await router.navigateByUrl('/accounts/new');
    page.form.setValue(data);
    page.save();
    api.expectOne('/api/v1/accounts').flush(saved);
    await vi.waitFor(() => expect(page.saving()).toBe(false));
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Editar conta');
    expect(TestBed.inject(Location).path()).toBe('/accounts/1/edit');
  });

  it('keeps the way back to the transaction when it cannot be opened', async () => {
    createPage(undefined, { returnTo: '/transactions/new' });
    navigate.mockRestore();
    const router = TestBed.inject(Router);
    // Without a route for the transaction form, going back to it fails.
    router.resetConfig([{ path: 'accounts/new', children: [] }]);
    await router.navigateByUrl('/accounts/new?returnTo=%2Ftransactions%2Fnew');
    page.form.setValue(data);
    page.save();
    api.expectOne('/api/v1/accounts').flush(saved);
    await vi.waitFor(() => expect(page.saving()).toBe(false));
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain(
      'Conta salva, mas o lançamento não abriu.',
    );
    // Reloading there saves the same account and still goes back.
    expect(TestBed.inject(Location).path()).toBe('/accounts/1/edit?returnTo=%2Ftransactions%2Fnew');
  });

  describe('initial balance', () => {
    // Found by the label, as a user would.
    const balance = (): HTMLInputElement =>
      [...fixture.nativeElement.querySelectorAll('mat-form-field')]
        .find(
          (field: HTMLElement) =>
            field.querySelector('mat-label')!.textContent!.trim() === 'Saldo inicial',
        )
        .querySelector('input');
    const typeAndSave = async (value: string): Promise<void> => {
      createPage();
      page.form.patchValue({ name: 'Wallet', type: 'CASH' });
      await fixture.whenStable();
      balance().value = value;
      balance().dispatchEvent(new Event('input'));
      submitButton().click();
      await fixture.whenStable();
    };
    const error = (): string | undefined =>
      fixture.nativeElement.querySelector('mat-error')?.textContent.replace(/\s+/g, ' ').trim();

    it('is a text field that starts at zero', async () => {
      createPage();
      await fixture.whenStable();

      expect(balance().type).toBe('text');
      expect(balance().value).toBe('0,00');
    });

    it.each([
      ['10,50', 10.5],
      ['1.250', 1250],
      ['1.234,56', 1234.56],
      ['-1.250,00', -1250],
      ['999.999.999.999,99', 999999999999.99],
      ['10.50', 10.5],
      ['87,40', 87.4],
      ['12.5', 12.5],
      [' 1234,5 ', 1234.5],
      ['0', 0],
      ['-7,25', -7.25],
      ['-999999999999.99', -999999999999.99],
    ])('sends "%s" as %s', async (typed, amount) => {
      await typeAndSave(typed);

      const request = api.expectOne('/api/v1/accounts');
      expect(request.request.body.initialBalance).toBe(amount);
    });

    it.each([
      '1,234.56',
      '10,505',
      '1.00,00',
      '1,6,0',
      '1.2345',
      '1.000.000.000.000',
      '1e3',
      '--5',
      'abc',
      '1000000000000',
    ])('does not send "%s", and says why', async (typed) => {
      await typeAndSave(typed);

      api.expectNone('/api/v1/accounts');
      expect(error()).toBe('Não entendi o saldo. Escreva como 1.250,00.');
    });

    it('is required', async () => {
      await typeAndSave('');

      api.expectNone('/api/v1/accounts');
      expect(error()).toBe('Falta o saldo inicial.');
    });

    it.each([
      [10.5, '10,50'],
      [1250, '1.250,00'],
      [0, '0,00'],
      [-1250, '-1.250,00'],
    ])('shows a stored %s as "%s" when editing', async (stored, shown) => {
      createPage('1');
      api.expectOne('/api/v1/accounts/1').flush({ ...saved, initialBalance: stored });
      await fixture.whenStable();

      expect(balance().value).toBe(shown);
    });
  });

  it('cancels the account load when the page is left', () => {
    createPage('1');
    const request = api.expectOne('/api/v1/accounts/1');

    fixture.destroy();

    expect(request.cancelled).toBe(true);
  });

  it('does not pull the user back when the save finishes after leaving the page', () => {
    createPage();
    page.form.setValue(data);
    page.save();
    const request = api.expectOne('/api/v1/accounts');

    fixture.destroy();
    request.flush(saved);

    expect(navigate).not.toHaveBeenCalled();
  });
});
