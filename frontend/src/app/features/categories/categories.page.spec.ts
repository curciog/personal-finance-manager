import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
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

  const rows = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('tbody tr')].map((row) => row.textContent);
  const buttons = (): HTMLButtonElement[] => [
    ...fixture.nativeElement.querySelectorAll('tbody button'),
  ];

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(CategoriesPage);
    api = TestBed.inject(HttpTestingController);
    api.expectOne('/api/v1/categories').flush([food, pets, bills]);
    await fixture.whenStable();
  });

  afterEach(() => api.verify());

  it('sends only one request when the button is clicked twice', () => {
    const [button] = buttons();
    button.click();
    button.click();

    api.expectOne('/api/v1/categories/1/deactivate');
  });

  it('disables only the button of the category being updated', async () => {
    buttons()[0].click();
    await fixture.whenStable();

    expect(buttons().map((button) => button.disabled)).toEqual([true, false, false]);
    api.expectOne('/api/v1/categories/1/deactivate');
  });

  it('updates only the row of the deactivated category', async () => {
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
