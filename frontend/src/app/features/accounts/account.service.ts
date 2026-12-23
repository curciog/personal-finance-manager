import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export type AccountType = 'CHECKING' | 'SAVINGS' | 'CASH' | 'INVESTMENT' | 'OTHER';

export interface Account {
  id: string;
  name: string;
  description: string | null;
  type: AccountType;
  initialBalance: number;
  active: boolean;
}

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);

  list(): Observable<Account[]> {
    return this.http.get<Account[]>('/api/v1/accounts');
  }

  deactivate(id: string): Observable<Account> {
    return this.http.patch<Account>(`/api/v1/accounts/${id}/deactivate`, {});
  }

  activate(id: string): Observable<Account> {
    return this.http.patch<Account>(`/api/v1/accounts/${id}/activate`, {});
  }
}
