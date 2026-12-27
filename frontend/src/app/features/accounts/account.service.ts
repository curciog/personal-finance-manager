import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, Subject, tap } from 'rxjs';

export type AccountType = 'CHECKING' | 'SAVINGS' | 'CASH' | 'INVESTMENT' | 'OTHER';

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  CHECKING: 'Corrente',
  SAVINGS: 'Poupança',
  CASH: 'Dinheiro',
  INVESTMENT: 'Investimento',
  OTHER: 'Outra',
};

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
  private readonly changes = new Subject<void>();

  // Emits each time something a balance comes from is saved, for the balances that stay on screen.
  readonly balancesChanged = this.changes.asObservable();

  announcingBalanceChange<T>(request: Observable<T>): Observable<T> {
    return request.pipe(tap(() => this.changes.next()));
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
