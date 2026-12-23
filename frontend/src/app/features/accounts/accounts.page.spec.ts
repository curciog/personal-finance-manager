import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Account } from './account.service';
import { AccountsPage } from './accounts.page';

describe('AccountsPage', () => {
  let fixture: ComponentFixture<AccountsPage>;
  let api: HttpTestingController;

  const wallet: Account = {
    id: '1',
    name: 'Wallet',
    description: null,
    type: 'CASH',
    initialBalance: 10.5,
    active: true,
  };
  const savings: Account = { ...wallet, id: '2', name: 'Savings', type: 'SAVINGS', active: false };

  const buttons = (): HTMLButtonElement[] => [
    ...fixture.nativeElement.querySelectorAll('tbody button'),
  ];

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(AccountsPage);
    api = TestBed.inject(HttpTestingController);
    api.expectOne('/api/v1/accounts').flush([wallet, savings]);
    await fixture.whenStable();
  });

  afterEach(() => api.verify());

  it('sends only one request when the button is clicked twice', () => {
    const [button] = buttons();
    button.click();
    button.click();

    api.expectOne('/api/v1/accounts/1/deactivate');
  });

  it('disables only the button of the account being updated', async () => {
    buttons()[0].click();
    await fixture.whenStable();

    expect(buttons().map((button) => button.disabled)).toEqual([true, false]);
    api.expectOne('/api/v1/accounts/1/deactivate');
  });

  it('updates only the changed account with the response', async () => {
    buttons()[0].click();
    api.expectOne('/api/v1/accounts/1/deactivate').flush({ ...wallet, active: false });
    await fixture.whenStable();

    expect(fixture.componentInstance.accounts()).toEqual([{ ...wallet, active: false }, savings]);
    expect(buttons().map((button) => button.disabled)).toEqual([false, false]);
  });

  it('warns and releases the button when the update fails', async () => {
    const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    buttons()[1].click();
    api
      .expectOne('/api/v1/accounts/2/activate')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(openSnackBar).toHaveBeenCalledWith(
      'Could not reactivate the account. Please try again.',
      'Close',
      { duration: 5000 },
    );
    expect(fixture.componentInstance.accounts()).toEqual([wallet, savings]);
    expect(buttons().map((button) => button.disabled)).toEqual([false, false]);
  });
});
