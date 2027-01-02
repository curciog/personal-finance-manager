import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { EntryService } from '../features/transactions/entry.service';
import { TransactionData, TransactionService } from '../features/transactions/transaction.service';
import { UnrestoredComponent } from './unrestored.component';

describe('UnrestoredComponent', () => {
  let fixture: ComponentFixture<UnrestoredComponent>;
  let api: HttpTestingController;
  const data: TransactionData = {
    accountId: 'a1',
    categoryId: 'c1',
    description: 'Coffee',
    amount: 10.5,
    transactionDate: '2026-12-01',
    notes: 'With Bia',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(UnrestoredComponent);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  const expectPost = () => api.expectOne({ method: 'POST', url: '/api/v1/transactions' });
  const fail = async (status = 0): Promise<void> => {
    TestBed.inject(EntryService).restore(data);
    expectPost().flush(null, { status, statusText: 'Error' });
    await fixture.whenStable();
  };
  const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ').trim();
  const button = (): HTMLButtonElement => fixture.nativeElement.querySelector('button');
  // Whether the browser would ask before leaving.
  const asksToLeave = (): boolean => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('stays through other notices until written again, with all its data', async () => {
    await fail();
    TestBed.inject(MatSnackBar).open('Something else', 'Fechar');
    await fixture.whenStable();

    expect(text()).toBe(
      'Não deu para desfazer “Coffee”. Não foi possível falar com o serviço. Tente de novo daqui a ' +
        'pouco. Tentar de novo',
    );
    expect(asksToLeave()).toBe(true);

    button().click();
    // A second press while on its way sends nothing.
    button().click();
    const again = expectPost();
    expect(again.request.body).toEqual(data);
    again.flush({ ...data, id: 't9', type: 'EXPENSE' });
    await fixture.whenStable();

    expect(text()).toBe('');
    expect(TestBed.inject(TransactionService).written()).toBe('t9');
    expect(asksToLeave()).toBe(false);
  });

  it('stays after failing again, with the new reason', async () => {
    await fail();

    button().click();
    expectPost().flush({ detail: 'Account is inactive' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();

    expect(text()).toContain('Essa conta foi arquivada.');
    expect(asksToLeave()).toBe(true);
  });

  it('is kept while on its way, before any failure', () => {
    TestBed.inject(EntryService).restore(data);

    expect(asksToLeave()).toBe(true);
    expectPost().flush({ ...data, id: 't9', type: 'EXPENSE' });
    expect(asksToLeave()).toBe(false);
  });

  it('is shown to nobody else', async () => {
    const auth = TestBed.inject(AuthService);
    const user = vi.spyOn(auth, 'user').mockReturnValue({ id: '1' } as never);
    await fail();
    expect(button()).not.toBeNull();

    user.mockReturnValue({ id: '2' } as never);
    TestBed.inject(TransactionService).unrestored.update((all) => [...all]);
    await fixture.whenStable();

    expect(button()).toBeNull();
  });
});
