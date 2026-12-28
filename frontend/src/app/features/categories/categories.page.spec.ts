import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { fakeScreen } from '../../shared/screen.fake';
import { CategoriesPage } from './categories.page';
import { Category } from './category.service';

describe('CategoriesPage', () => {
  let fixture: ComponentFixture<CategoriesPage>;
  let api: HttpTestingController;
  let screen: ReturnType<typeof fakeScreen>;

  const food: Category = {
    id: '1',
    name: 'Food',
    type: 'EXPENSE',
    color: '#EF6C00',
    icon: 'restaurant',
    isDefault: true,
    active: true,
  };
  const pets: Category = { ...food, id: '2', name: 'Pets', isDefault: false, active: false };
  // A second active one, to notice a change that leaks into other rows.
  const bills: Category = { ...food, id: '3', name: 'Bills' };

  const salary: Category = { ...food, id: '4', name: 'Salary', type: 'INCOME' };

  const text = (): string => fixture.nativeElement.textContent;
  // Each section with its heading and the names listed under it.
  const sections = () =>
    [...fixture.nativeElement.querySelectorAll('section')].map((section: HTMLElement) => ({
      title: section.querySelector('h2')!.textContent!.trim(),
      names: [...section.querySelectorAll('tbody .mat-column-name .one-line')].map((name) =>
        name.textContent!.trim(),
      ),
    }));
  const rows = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('tbody tr')].map((row) => row.textContent);
  const buttons = (): HTMLButtonElement[] => [
    ...fixture.nativeElement.querySelectorAll('tbody button'),
  ];

  const links = (): string[] =>
    // Those of the page itself, without the tabs to the other pages of Ajustes.
    [...fixture.nativeElement.querySelectorAll('a')]
      .filter((link) => !link.closest('app-settings-tabs'))
      .map((link) => link.getAttribute('href'));

  const receiveCategories = async (categories: Category[]): Promise<void> => {
    api.expectOne('/api/v1/categories').flush(categories);
    await fixture.whenStable();
  };

  beforeEach(() => {
    screen = fakeScreen();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        screen.provider,
      ],
    });
    fixture = TestBed.createComponent(CategoriesPage);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  describe('on a small screen', () => {
    const items = (): HTMLElement[] => [...fixture.nativeElement.querySelectorAll('li')];
    const parts = (item: HTMLElement, selector: string): string[] =>
      [...item.querySelectorAll(selector)].map((part) =>
        part.textContent!.replace(/\s+/g, ' ').trim(),
      );
    const table = (): HTMLElement | null => fixture.nativeElement.querySelector('table');

    beforeEach(() => screen.resize(390));

    it('lists each section, with name and status', async () => {
      await receiveCategories([food, salary, pets]);

      expect(table()).toBeNull();
      const lists = [...fixture.nativeElement.querySelectorAll('section ul')];
      expect(lists.map((list: HTMLElement) => parts(list, '.name'))).toEqual([
        ['Food', 'Pets Arquivada'],
        ['Salary'],
      ]);
      expect(items().map((item) => item.classList.contains('archived'))).toEqual([
        false,
        true,
        false,
      ]);
    });

    it('has the Edit and Deactivate of each category, and they work', async () => {
      await receiveCategories([food]);

      const actions = items()[0].querySelectorAll('.item-actions > *');
      expect(actions[0].getAttribute('href')).toBe('/categories/1/edit');
      (actions[1] as HTMLButtonElement).click();
      api.expectOne('/api/v1/categories/1/deactivate').flush({ ...food, active: false });
      await fixture.whenStable();

      expect(parts(items()[0], '.mark')).toEqual(['Arquivada']);
    });

    it.each([
      [768, false],
      [769, true],
    ])('at %s px shows a table: %s', async (width, isTable) => {
      screen.resize(width);
      await receiveCategories([food]);

      expect(table() !== null).toBe(isTable);
      expect(items().length).toBe(isTable ? 0 : 1);
    });
  });

  it('lists each category in the section of its type', async () => {
    await receiveCategories([food, salary, pets]);

    expect(sections()).toEqual([
      { title: 'Gastos', names: ['Food', 'Pets'] },
      { title: 'Receitas', names: ['Salary'] },
    ]);
  });

  it.each([
    ['a table', 1280],
    ['a list', 390],
  ])('shows neither the icon nor the color of a category in %s', async (_, width) => {
    screen.resize(width);
    await receiveCategories([food]);

    expect(text()).toContain('Food');
    expect(text()).not.toContain('restaurant');
    expect(fixture.nativeElement.querySelector('mat-icon, [style*="background"]')).toBeNull();
  });

  it.each([
    ['a table', 1280, 'tbody tr', '.one-line'],
    ['a list', 390, 'li', '.name'],
  ])(
    'puts the archived categories at the end of their section in %s',
    async (_, width, row, name) => {
      screen.resize(width);
      const old: Category = { ...salary, id: '5', name: 'Bonus', active: false };
      // By name, as the API sends them.
      await receiveCategories([bills, old, pets, food, salary]);

      const names = [...fixture.nativeElement.querySelectorAll('section')].map(
        (section: HTMLElement) =>
          [...section.querySelectorAll(row)].map((item) =>
            item
              .querySelector(name)!
              .textContent!.replace(/\s+/g, ' ')
              .replace('Arquivada', '')
              .trim(),
          ),
      );
      expect(names).toEqual([
        ['Bills', 'Food', 'Pets'],
        ['Salary', 'Bonus'],
      ]);
    },
  );

  it('says only of an archived category how it is', async () => {
    await receiveCategories([food, pets]);

    expect(rows()[0]).not.toContain('Arquivada');
    expect(rows()[1]).toContain('Arquivada');
    expect(text()).not.toContain('Em uso');
    expect(text()).not.toContain('Padrão');
    expect(text()).not.toContain('Situação');
    const marked = [...fixture.nativeElement.querySelectorAll('tbody tr')] as HTMLElement[];
    expect(marked.map((item) => item.classList.contains('archived'))).toEqual([false, true]);
  });

  it('shows a message when there are no categories', async () => {
    await receiveCategories([]);

    expect(text()).toContain('Nenhuma categoria ainda. Comece em Nova categoria.');
    expect(text()).not.toContain('As categorias não carregaram.');
    expect(sections()).toEqual([]);
  });

  it.each([
    ['there are categories', [food]],
    ['the list is empty', []],
  ])('links to the new category page when %s', async (_, categories) => {
    await receiveCategories(categories);

    expect(links()).toContain('/categories/new');
  });

  it('links each row to its edit page', async () => {
    await receiveCategories([food, salary]);

    expect(links()).toEqual(['/categories/new', '/categories/1/edit', '/categories/4/edit']);
  });

  it('shows an error instead of the empty message when loading fails', async () => {
    api.expectOne('/api/v1/categories').flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(text()).toContain('As categorias não carregaram.');
    expect(text()).not.toContain('Nenhuma categoria ainda. Comece em Nova categoria.');
  });

  it('sends only one request when the button is clicked twice', async () => {
    await receiveCategories([food, pets, bills]);
    const [button] = buttons();
    button.click();
    button.click();

    expect(api.match('/api/v1/categories/1/deactivate')).toHaveLength(1);
  });

  it('disables only the button of the category being updated', async () => {
    await receiveCategories([food, pets, bills]);
    buttons()[0].click();
    await fixture.whenStable();

    expect(buttons().map((button) => button.disabled)).toEqual([true, false, false]);
    api.expectOne('/api/v1/categories/1/deactivate');
  });

  it('updates only the row of the deactivated category, which moves down', async () => {
    await receiveCategories([food, pets, bills]);
    const [, billsRow, petsRow] = rows();
    buttons()[0].click();
    api.expectOne('/api/v1/categories/1/deactivate').flush({ ...food, active: false });
    await fixture.whenStable();

    expect(rows()[1]).toContain('Food');
    expect(rows()[1]).toContain('Arquivada');
    expect(rows()[1]).toContain('Voltar a usar');
    expect([rows()[0], rows()[2]]).toEqual([billsRow, petsRow]);
    expect(buttons().map((button) => button.disabled)).toEqual([false, false, false]);
  });

  it('warns and releases the button when the update fails', async () => {
    await receiveCategories([food, pets, bills]);
    const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    // Archived, so after the two in use.
    const petsRow = rows()[2];
    buttons()[2].click();
    api
      .expectOne('/api/v1/categories/2/activate')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(openSnackBar).toHaveBeenCalledWith(
      'A categoria não voltou para a lista. Tente de novo.',
      'Fechar',
      { duration: 5000 },
    );
    expect(rows()[2]).toBe(petsRow);
    expect(buttons().map((button) => button.disabled)).toEqual([false, false, false]);
  });
});
