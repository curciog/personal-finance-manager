import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { Category, CATEGORY_TYPE_LABELS, CategoryService, CategoryType } from './category.service';

@Component({
  selector: 'app-categories-page',
  imports: [MatButtonModule, MatProgressSpinnerModule, MatTableModule],
  templateUrl: './categories.page.html',
  styleUrl: './categories.page.scss',
})
export class CategoriesPage {
  private readonly categoryService = inject(CategoryService);

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly categories = signal<Category[]>([]);

  readonly columns = ['name', 'type', 'active'];

  constructor() {
    this.load();
  }

  load(): void {
    this.status.set('loading');
    this.categoryService.list().subscribe({
      next: (categories) => {
        this.categories.set(categories);
        this.status.set('ready');
      },
      error: () => this.status.set('error'),
    });
  }

  typeLabel(type: CategoryType): string {
    return CATEGORY_TYPE_LABELS[type];
  }
}
