import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export type CategoryType = 'INCOME' | 'EXPENSE';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  color: string;
  icon: string;
  isDefault: boolean;
  active: boolean;
}

// The type is chosen on creation and the API does not let it change afterwards.
export type CategoryUpdate = Pick<Category, 'name' | 'color' | 'icon'>;
export type NewCategory = CategoryUpdate & Pick<Category, 'type'>;

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly http = inject(HttpClient);

  list(): Observable<Category[]> {
    return this.http.get<Category[]>('/api/v1/categories');
  }

  get(id: string): Observable<Category> {
    return this.http.get<Category>(`/api/v1/categories/${id}`);
  }

  create(data: NewCategory): Observable<Category> {
    return this.http.post<Category>('/api/v1/categories', data);
  }

  update(id: string, data: CategoryUpdate): Observable<Category> {
    return this.http.put<Category>(`/api/v1/categories/${id}`, data);
  }

  deactivate(id: string): Observable<Category> {
    return this.http.patch<Category>(`/api/v1/categories/${id}/deactivate`, {});
  }

  activate(id: string): Observable<Category> {
    return this.http.patch<Category>(`/api/v1/categories/${id}/activate`, {});
  }
}
