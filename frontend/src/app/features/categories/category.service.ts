import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export type CategoryType = 'INCOME' | 'EXPENSE';

export const CATEGORY_TYPE_LABELS: Record<CategoryType, string> = {
  INCOME: 'Income',
  EXPENSE: 'Expense',
};

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  color: string;
  icon: string;
  isDefault: boolean;
  active: boolean;
}

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly http = inject(HttpClient);

  list(): Observable<Category[]> {
    return this.http.get<Category[]>('/api/v1/categories');
  }

  deactivate(id: string): Observable<Category> {
    return this.http.patch<Category>(`/api/v1/categories/${id}/deactivate`, {});
  }

  activate(id: string): Observable<Category> {
    return this.http.patch<Category>(`/api/v1/categories/${id}/activate`, {});
  }
}
