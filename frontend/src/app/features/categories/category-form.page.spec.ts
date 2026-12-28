import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  ParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import type { MockInstance } from 'vitest';
import { CategoryFormPage } from './category-form.page';
import { Category } from './category.service';

describe('CategoryFormPage', () => {
  let fixture: ComponentFixture<CategoryFormPage>;
  let page: CategoryFormPage;
  let api: HttpTestingController;
  let navigate: MockInstance<Router['navigate']>;
  let params: BehaviorSubject<ParamMap>;

  // What is filled on the screen.
  const data = { name: 'Pets', type: 'EXPENSE' as const };
  // What the API asks for besides it, on a new category.
  const look = { color: '#24262D', icon: 'category' };
  // One that already has its own.
  const saved: Category = {
    ...data,
    color: '#8e24aa',
    icon: 'pets',
    id: '1',
    isDefault: false,
    active: true,
  };

  const createPage = (id?: string): void => {
    params = new BehaviorSubject(convertToParamMap(id ? { id } : {}));
    TestBed.overrideProvider(ActivatedRoute, { useValue: { paramMap: params } });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(CategoryFormPage);
    page = fixture.componentInstance;
    api = TestBed.inject(HttpTestingController);
  };
  const text = (): string => fixture.nativeElement.textContent;
  const element = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector);
  const submitButton = () => element('button[type=submit]') as HTMLButtonElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => api.verify());

  it.each([
    ['the name is empty', { name: '' }],
    ['the name is only spaces', { name: '   ' }],
    ['the name is longer than 60 characters', { name: 'x'.repeat(61) }],
    ['no type was chosen', { type: '' as const }],
  ])('does not call the API when %s', (_, invalid) => {
    createPage();
    page.form.setValue({ ...data, ...invalid });
    page.save();

    api.expectNone('/api/v1/categories');
  });

  it('creates the category with its type and returns to the list', () => {
    createPage();
    page.form.setValue(data);
    page.save();

    const request = api.expectOne({ method: 'POST', url: '/api/v1/categories' });
    expect(request.request.body).toEqual({ ...data, ...look });
    request.flush(saved);

    expect(navigate).toHaveBeenCalledWith(['/categories']);
  });

  it('locks the type when editing and does not send it', async () => {
    createPage('1');
    api.expectOne('/api/v1/categories/1').flush(saved);
    await fixture.whenStable();

    expect(element('mat-select[formcontrolname=type]').getAttribute('aria-disabled')).toBe('true');
    expect(page.form.getRawValue()).toEqual(data);
    page.form.patchValue({ name: 'Animals' });
    page.save();

    // The color and the icon go back as they came, or the edit would change them.
    const request = api.expectOne({ method: 'PUT', url: '/api/v1/categories/1' });
    expect(request.request.body).toEqual({ name: 'Animals', color: '#8e24aa', icon: 'pets' });
    request.flush(saved);
  });

  // Whatever they are, also the ones the app would not choose.
  it.each([
    ['a default category', '#EF6C00', 'restaurant'],
    ['one with an icon of its own', '#000000', 'anchor'],
  ])('gives back the color and the icon of %s', async (_, color, icon) => {
    createPage('1');
    api.expectOne('/api/v1/categories/1').flush({ ...saved, color, icon });
    await fixture.whenStable();

    page.form.patchValue({ name: 'Animals' });
    page.save();

    const { request } = api.expectOne({ method: 'PUT', url: '/api/v1/categories/1' });
    expect(request.body).toEqual({ name: 'Animals', color, icon });
  });

  it('gives back the color and the icon of the category on screen, not of the last one', async () => {
    createPage('1');
    api.expectOne('/api/v1/categories/1').flush(saved);

    params.next(convertToParamMap({ id: '2' }));
    const other = { ...saved, id: '2', color: '#EF6C00', icon: 'restaurant' };
    api.expectOne('/api/v1/categories/2').flush(other);
    await fixture.whenStable();
    page.save();

    const { request } = api.expectOne({ method: 'PUT', url: '/api/v1/categories/2' });
    expect(request.body).toEqual({ name: 'Pets', color: '#EF6C00', icon: 'restaurant' });
  });

  it('asks for neither a color nor an icon', async () => {
    createPage();
    await fixture.whenStable();

    const labels = [...fixture.nativeElement.querySelectorAll('mat-label')];
    expect(labels.map((label: HTMLElement) => label.textContent!.trim())).toEqual(['Nome', 'Tipo']);
    expect(element('input[type=color], mat-icon')).toBeNull();
  });

  it('says when the category does not exist', async () => {
    createPage('1');
    api.expectOne('/api/v1/categories/1').flush(null, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();

    expect(text()).toContain('Categoria não encontrada.');
  });

  it('can try again when the category cannot be loaded', async () => {
    createPage('1');
    api.expectOne('/api/v1/categories/1').flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(text()).toContain('A categoria não carregou.');

    element('.message button').click();
    api.expectOne('/api/v1/categories/1').flush(saved);
    await fixture.whenStable();

    expect(element('form')).not.toBeNull();
  });

  it('sends only one request when saved twice', () => {
    createPage();
    page.form.setValue(data);
    page.save();
    page.save();

    expect(api.match('/api/v1/categories')).toHaveLength(1);
  });

  it('disables Save and Cancel while saving', async () => {
    createPage();
    page.form.setValue(data);
    page.save();
    await fixture.whenStable();

    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
    expect(buttons.map((button) => button.disabled)).toEqual([true, true]);
    api.expectOne('/api/v1/categories');
  });

  it.each([
    [400, undefined, 'A categoria não foi salva. Confira os dados e tente de novo.'],
    [409, 'The request conflicts with existing data', 'Já existe uma categoria com esse nome.'],
    [
      409,
      'A conflict the app does not know',
      'A categoria não foi salva. Confira os dados e tente de novo.',
    ],
    [0, undefined, 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.'],
    [500, undefined, 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.'],
  ])('releases the button and explains a %s "%s"', async (status, detail, message) => {
    createPage();
    page.form.setValue(data);
    page.save();

    api.expectOne('/api/v1/categories').flush({ detail }, { status, statusText: 'Error' });
    await fixture.whenStable();

    expect(submitButton().disabled).toBe(false);
    expect(text()).toContain(message);
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    ['is cancelled', () => Promise.resolve(false)],
    ['fails', () => Promise.reject(new Error('Navigation failed'))],
  ])('becomes an edit page when the navigation %s after creating', async (_, result) => {
    createPage();
    navigate.mockImplementation(result);
    page.form.setValue(data);
    page.save();
    // The API gives back what it was sent.
    api.expectOne('/api/v1/categories').flush({ ...saved, ...look });
    await vi.waitFor(() => expect(page.saving()).toBe(false));
    await fixture.whenStable();

    expect(element('h1').textContent).toContain('Editar categoria');
    expect(TestBed.inject(Location).path()).toBe('/categories/1/edit');
    expect(text()).toContain('Categoria salva, mas a lista não abriu.');

    // Saving again must change the category already created, without its type.
    page.save();
    const request = api.expectOne({ method: 'PUT', url: '/api/v1/categories/1' });
    expect(request.request.body).toEqual({ name: 'Pets', ...look });
  });

  it('ignores a category that arrives after another one was opened', async () => {
    createPage('1');
    const first = api.expectOne('/api/v1/categories/1');

    params.next(convertToParamMap({ id: '2' }));
    api.expectOne('/api/v1/categories/2').flush({ ...saved, id: '2', name: 'Salary' });
    await fixture.whenStable();

    expect(first.cancelled).toBe(true);
    expect(page.form.controls.name.value).toBe('Salary');
  });

  it('ignores a save that finishes after another category was opened', () => {
    createPage('1');
    api.expectOne('/api/v1/categories/1').flush(saved);
    page.save();
    const lateSave = api.expectOne({ method: 'PUT', url: '/api/v1/categories/1' });

    params.next(convertToParamMap({ id: '2' }));
    api.expectOne('/api/v1/categories/2').flush({ ...saved, id: '2' });
    lateSave.flush(saved);

    expect(navigate).not.toHaveBeenCalled();
    expect(page.saving()).toBe(false);
  });

  it('cancels the category load when the page is left', () => {
    createPage('1');
    const request = api.expectOne('/api/v1/categories/1');

    fixture.destroy();

    expect(request.cancelled).toBe(true);
  });

  it('does not blame the name when the category was changed by another request', async () => {
    createPage('1');
    api.expectOne('/api/v1/categories/1').flush(saved);
    page.save();

    api
      .expectOne({ method: 'PUT', url: '/api/v1/categories/1' })
      .flush(
        { detail: 'The data was changed by another request' },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();

    expect(submitButton().disabled).toBe(false);
    expect(page.errorMessage()).toBe(
      'Essa categoria mudou ao mesmo tempo. Recarregue a página e tente de novo.',
    );
  });

  it('does not pull the user back when the save finishes after leaving the page', () => {
    createPage();
    page.form.setValue(data);
    page.save();
    const request = api.expectOne('/api/v1/categories');

    fixture.destroy();
    request.flush(saved);

    expect(navigate).not.toHaveBeenCalled();
  });
});
