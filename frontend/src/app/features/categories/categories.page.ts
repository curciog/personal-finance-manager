import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { Category, CategoryService, CategoryType } from './category.service';

const SECTIONS: { type: CategoryType; title: string }[] = [
  { type: 'EXPENSE', title: 'Expenses' },
  { type: 'INCOME', title: 'Income' },
];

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

  readonly sections = computed(() =>
    SECTIONS.map((section) => ({
      ...section,
      categories: this.categories().filter((category) => category.type === section.type),
    })),
  );

  readonly columns = ['name', 'active'];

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
}
