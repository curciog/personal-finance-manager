import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Validators } from '@angular/forms';
import { Observable, Subject, tap } from 'rxjs';

export type AccountType = 'CHECKING' | 'SAVINGS' | 'CASH' | 'INVESTMENT' | 'OTHER';

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  CHECKING: 'Corrente',
  SAVINGS: 'Poupança',
  CASH: 'Dinheiro',
  INVESTMENT: 'Investimento',
  OTHER: 'Outra',
};

// The rules and messages of the account form, also for the first account, on Resumo.
// The pattern rejects a name made only of spaces, as the API does.
export const ACCOUNT_NAME_RULES = [
  Validators.required,
  Validators.pattern(/\S/),
  Validators.maxLength(100),
];

export const ACCOUNT_MESSAGES = {
  nameMissing: 'A conta precisa de um nome.',
  nameTooLong: 'Use até 100 caracteres.',
  balanceUnreadable: 'Não entendi o saldo. Escreva como 1.250,00.',
};

export function accountSaveError({ status }: HttpErrorResponse): string {
  return status === 0 || status >= 500
    ? 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.'
    : 'A conta não foi salva. Confira os dados e tente de novo.';
}

export interface Account {
  id: string;
  name: string;
  description: string | null;
  type: AccountType;
  initialBalance: number;
  currentBalance: number;
  active: boolean;
}

// The fields the user fills in. The API sets the id, calculates the current balance and changes
// active in its own endpoints.
export type AccountData = Omit<Account, 'id' | 'currentBalance' | 'active'>;

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly changes = new Subject<object | undefined>();

  // Emits each time something a balance comes from may have changed, for the balances that stay on
  // screen. With who made the change, when it has it on screen already.
  readonly balancesChanged = this.changes.asObservable();

  // A change that fails can still have happened: with no answer or an error of the service, nobody
  // knows, and what is not found was already changed elsewhere. A refusal changes nothing.
  // A failure names nobody: who asked does not know what happened either.
  announcingBalanceChange<T>(request: Observable<T>, by?: object): Observable<T> {
    return request.pipe(
      tap({
        next: () => this.changes.next(by),
        error: ({ status }: HttpErrorResponse) => {
          if (status === 0 || status === 404 || status >= 500) {
            this.changes.next(undefined);
          }
        },
      }),
    );
  }

  list(): Observable<Account[]> {
    return this.http.get<Account[]>('/api/v1/accounts');
  }

  get(id: string): Observable<Account> {
    return this.http.get<Account>(`/api/v1/accounts/${id}`);
  }

  create(data: AccountData): Observable<Account> {
    return this.announcingBalanceChange(this.http.post<Account>('/api/v1/accounts', data));
  }

  update(id: string, data: AccountData): Observable<Account> {
    return this.announcingBalanceChange(this.http.put<Account>(`/api/v1/accounts/${id}`, data));
  }

  deactivate(id: string): Observable<Account> {
    return this.announcingBalanceChange(
      this.http.patch<Account>(`/api/v1/accounts/${id}/deactivate`, {}),
    );
  }

  activate(id: string): Observable<Account> {
    return this.announcingBalanceChange(
      this.http.patch<Account>(`/api/v1/accounts/${id}/activate`, {}),
    );
  }
}
