import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { CategoriesPage } from './categories.page';
import { Category } from './category.service';

describe('CategoriesPage', () => {
  let fixture: ComponentFixture<CategoriesPage>;
  let api: HttpTestingController;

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
      names: [...section.querySelectorAll('tbody .mat-column-name')].map((cell) =>
        cell.textContent!.replace('Default', '').trim(),
      ),
    }));
  const rows = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('tbody tr')].map((row) => row.textContent);
  const buttons = (): HTMLButtonElement[] => [
    ...fixture.nativeElement.querySelectorAll('tbody button'),
  ];

  const links = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('a')].map((link) => link.getAttribute('href'));

  const receiveCategories = async (categories: Category[]): Promise<void> => {
    api.expectOne('/api/v1/categories').flush(categories);
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(CategoriesPage);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  it('lists each category in the section of its type', async () => {
    await receiveCategories([food, salary, pets]);

    expect(sections()).toEqual([
      { title: 'Expenses', names: ['Food', 'Pets'] },
      { title: 'Income', names: ['Salary'] },
    ]);
  });

  it('shows a message when there are no categories', async () => {
    await receiveCategories([]);

    expect(text()).toContain('You do not have any categories yet.');
    expect(text()).not.toContain('Could not load your categories.');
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

    expect(text()).toContain('Could not load your categories.');
    expect(text()).not.toContain('You do not have any categories yet.');
  });

  it('sends only one request when the button is clicked twice', async () => {
    await receiveCategories([food, pets, bills]);
    const [button] = buttons();
    button.click();
    button.click();

    api.expectOne('/api/v1/categories/1/deactivate');
  });

  it('disables only the button of the category being updated', async () => {
    await receiveCategories([food, pets, bills]);
    buttons()[0].click();
    await fixture.whenStable();

    expect(buttons().map((button) => button.disabled)).toEqual([true, false, false]);
    api.expectOne('/api/v1/categories/1/deactivate');
  });

  it('updates only the row of the deactivated category', async () => {
    await receiveCategories([food, pets, bills]);
    const otherRows = rows().slice(1);
    buttons()[0].click();
    api.expectOne('/api/v1/categories/1/deactivate').flush({ ...food, active: false });
    await fixture.whenStable();

    expect(rows()[0]).toContain('Inactive');
    expect(rows()[0]).toContain('Reactivate');
    expect(rows().slice(1)).toEqual(otherRows);
    expect(buttons().map((button) => button.disabled)).toEqual([false, false, false]);
  });

  it('warns and releases the button when the update fails', async () => {
    await receiveCategories([food, pets, bills]);
    const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    const petsRow = rows()[1];
    buttons()[1].click();
    api
      .expectOne('/api/v1/categories/2/activate')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(openSnackBar).toHaveBeenCalledWith(
      'Could not reactivate the category. Please try again.',
      'Close',
      { duration: 5000 },
    );
    expect(rows()[1]).toBe(petsRow);
    expect(buttons().map((button) => button.disabled)).toEqual([false, false, false]);
  });
});
