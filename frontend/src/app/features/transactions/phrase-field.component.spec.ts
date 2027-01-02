import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { HiddenValues } from '../../core/hidden-values';
import { PhraseFieldComponent } from './phrase-field.component';

// On top of a page. What it does in the window is in phrase.dialog.spec.ts.
describe('PhraseFieldComponent', () => {
  let fixture: ComponentFixture<PhraseFieldComponent>;
  let api: HttpTestingController;

  const wallet = { id: 'a1', name: 'Carteira', active: true };
  const bank = { id: 'a2', name: 'Itaú', active: true };
  const category = (id: string, name: string) => ({
    id,
    name,
    icon: 'category',
    type: 'EXPENSE',
    active: true,
  });

  const element = (): HTMLElement => fixture.nativeElement;
  const box = (): HTMLInputElement => element().querySelector('input')!;
  const tags = (): string[] =>
    [...element().querySelectorAll('.tag')].map((tag) => tag.textContent!.trim());
  const type = async (text: string): Promise<void> => {
    box().value = text;
    box().dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  // What Enter in the field does, which jsdom does not do by itself.
  const enter = (): void => element().querySelector('form')!.requestSubmit();
  const use = async (accounts = [wallet, bank]): Promise<void> => {
    box().focus();
    api.expectOne('/api/v1/accounts').flush(accounts);
    api.expectOne('/api/v1/categories').flush([category('c1', 'Pet'), category('c2', 'Casa')]);
    api
      .expectOne('/api/v1/transactions?page=0&size=100')
      .flush({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 });
    await fixture.whenStable();
  };
  const expectSave = () => api.expectOne({ method: 'POST', url: '/api/v1/transactions' });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 15));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PhraseFieldComponent);
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    TestBed.inject(MatSnackBar).dismiss();
    api.verify();
  });

  it('asks for nothing before it is used, and says nothing before something is typed', async () => {
    api.expectNone(() => true);

    await use();
    // Again does not ask again: afterEach fails if it does.
    box().blur();
    box().focus();

    expect(tags()).toEqual([]);
    await type('ração');
    expect(tags()[0]).toBe('Ração');
  });

  it('writes one after another with Enter, each repeating what it can', async () => {
    const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    await use();

    await type('coisa 50 no itau');
    // No category yet: Enter does nothing.
    enter();
    api.expectNone({ method: 'POST' });

    await type('ração pet 50 no itau');
    enter();
    await fixture.whenStable();
    expect(box().readOnly).toBe(true);
    const first = expectSave();
    first.flush({ id: 't1', type: 'EXPENSE', ...(first.request.body as object) });
    await fixture.whenStable();

    expect(notice).toHaveBeenCalledWith('Anotado: Ração pet, R$\u00a050,00.', 'Desfazer', {
      duration: 10000,
    });
    expect(box().value).toBe('');
    expect(box().readOnly).toBe(false);
    expect(document.activeElement).toBe(box());
    expect(tags()).toEqual([]);

    // Neither the account nor the category is written: those of the one just saved.
    await type('ração pet 12');
    enter();
    const second = expectSave();
    expect(second.request.body).toMatchObject({ accountId: 'a2', categoryId: 'c1', amount: 12 });
    second.flush({ id: 't2', type: 'EXPENSE', ...(second.request.body as object) });
  });

  const save = async (text: string) => {
    await type(text);
    enter();
    const request = expectSave();
    request.flush({ id: 't9', type: 'EXPENSE', ...(request.request.body as object) });
    await fixture.whenStable();
    return request;
  };

  it.each([
    ['pet 87,40 no itau', 'Anotado: Pet, R$\u00a087,40.'],
    ['pet 87,40 no itau 30/11', 'Anotado: Pet, R$\u00a087,40, em novembro.'],
    ['pet 87,40 no itau 27/12/25', 'Anotado: Pet, R$\u00a087,40, em dezembro de 2025.'],
  ])('says what was written by "%s"', async (text, message) => {
    const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    await use();

    await save(text);

    expect(notice.mock.lastCall![0]).toBe(message);
  });

  it('leaves the value out of the notice while the values are hidden', async () => {
    TestBed.inject(HiddenValues).toggle();
    const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    await use();

    await save('pet 87,40 no itau 30/11');

    expect(notice.mock.lastCall![0]).toBe('Anotado: Pet, em novembro.');
  });

  it('deletes it with "Desfazer", and stops repeating it', async () => {
    await use();
    await save('ração pet 50 no itau');

    const undo = await vi.waitFor(() => {
      const button = document.querySelector<HTMLButtonElement>('mat-snack-bar-container button');
      expect(button).not.toBeNull();
      return button!;
    });
    undo.click();
    api.expectOne({ method: 'DELETE', url: '/api/v1/transactions/t9' }).flush(null);

    await type('ração pet 12');
    // The category is still that of the name in the phrase, but the account is no longer guessed.
    expect(tags()).toContain('Falta a conta');
  });

  it('writes only once with two Enters in a row', async () => {
    await use();
    await type('pet 50 no itau');

    enter();
    enter();

    // expectOne fails with two of them.
    expectSave().flush({ id: 't9' });
  });

  it('sends nothing on an Enter after the one that saved', async () => {
    await use();
    await save('pet 50 no itau');

    enter();

    api.expectNone({ method: 'POST' });
  });

  it('takes a category chosen by hand for one phrase only', async () => {
    await use();
    await type('pet 50 no itau');
    element()
      .querySelector<HTMLElement>('mat-select[aria-label=Categoria] .mat-mdc-select-trigger')!
      .click();
    await fixture.whenStable();
    [...document.querySelectorAll<HTMLElement>('mat-option')]
      .find((option) => option.textContent!.trim() === 'Casa')!
      .click();
    await fixture.whenStable();

    const first = await save('pet 50 no itau');
    expect(first.request.body).toMatchObject({ categoryId: 'c2' });

    await type('coisa de pet 5');
    expect(tags()).toContain('Pet');
    expect(tags()).not.toContain('Casa');
  });

  it('asks for an account, once something is typed, and sends nothing without one', async () => {
    await use([]);
    const link = (): Element | null => element().querySelector('a[href^="/accounts/new"]');
    expect(link()).toBeNull();

    await type('pet 50');
    enter();

    expect(link()!.textContent!.trim()).toBe('Adicionar conta');
    expect(tags()).toContain('Falta a conta');
    api.expectNone({ method: 'POST' });
  });

  it('keeps the phrase when it is not saved, with the reason until it changes', async () => {
    await use();
    await type('pet 50 no itau');

    enter();
    expectSave().flush(
      { detail: 'Account is inactive' },
      { status: 400, statusText: 'Bad Request' },
    );
    await fixture.whenStable();

    expect(box().value).toBe('pet 50 no itau');
    expect(box().readOnly).toBe(false);
    const reason = (): Element | null => element().querySelector('[role=alert]');
    expect(reason()!.textContent).toBe('Essa conta foi arquivada. Escolha outra.');

    await type('pet 50 na carteira');
    expect(reason()).toBeNull();
  });

  it('says the phrase in a notice when it fails after the page is left', async () => {
    const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    await use();
    await type('pet 50 no itau');
    enter();
    const request = expectSave();

    fixture.destroy();
    request.flush(null, { status: 0, statusText: 'Error' });

    expect(notice.mock.lastCall![0]).toContain('“pet 50 no itau” não foi anotado.');
  });

  it('says that phrase without its amount while the values are hidden', async () => {
    TestBed.inject(HiddenValues).toggle();
    const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    await use();
    await type('pet 50 no itau');
    enter();
    const request = expectSave();

    fixture.destroy();
    request.flush(null, { status: 0, statusText: 'Error' });

    expect(notice.mock.lastCall![0]).toContain('“pet •••• no itau” não foi anotado.');
    localStorage.clear();
  });
});
