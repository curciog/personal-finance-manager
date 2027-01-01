import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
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
  const use = async (): Promise<void> => {
    box().focus();
    api.expectOne('/api/v1/accounts').flush([wallet, bank]);
    api.expectOne('/api/v1/categories').flush([category('c1', 'Pet'), category('c2', 'Casa')]);
    api
      .expectOne('/api/v1/transactions?page=0&size=100')
      .flush({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 });
    await fixture.whenStable();
  };
  const expectSave = () => api.expectOne({ method: 'POST', url: '/api/v1/transactions' });

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PhraseFieldComponent);
    await fixture.whenStable();
  });

  afterEach(() => api.verify());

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

    expect(notice).toHaveBeenCalledWith('Anotado: Ração pet.', 'Fechar', { duration: 5000 });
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

  it('keeps the phrase when it is not saved', async () => {
    await use();
    await type('pet 50 no itau');

    enter();
    expectSave().flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    expect(box().value).toBe('pet 50 no itau');
    expect(box().readOnly).toBe(false);
  });
});
