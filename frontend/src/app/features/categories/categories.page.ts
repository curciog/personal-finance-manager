import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { injectSmallScreen } from '../../shared/small-screen';
import { Category, CategoryService, CategoryType } from './category.service';
import { SettingsTabsComponent } from '../../shared/settings-tabs.component';

const SECTIONS: { type: CategoryType; title: string }[] = [
  { type: 'EXPENSE', title: 'Gastos' },
  { type: 'INCOME', title: 'Receitas' },
];

@Component({
  selector: 'app-categories-page',
  imports: [
    SettingsTabsComponent,
    NgTemplateOutlet,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTableModule,
  ],
  templateUrl: './categories.page.html',
  styleUrl: './categories.page.scss',
})
export class CategoriesPage {
  private readonly categoryService = inject(CategoryService);
  private readonly snackBar = inject(MatSnackBar);

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly categories = signal<Category[]>([]);
  // Ids of the categories waiting for the server, so only their buttons are disabled.
  readonly updating = signal<ReadonlySet<string>>(new Set());

  readonly sections = computed(() =>
    SECTIONS.map((section) => ({
      ...section,
      categories: this.categories().filter((category) => category.type === section.type),
    })),
  );

  readonly smallScreen = injectSmallScreen();
  readonly columns = ['icon', 'name', 'active', 'actions'];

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

  toggleActive(category: Category): void {
    if (this.updating().has(category.id)) {
      return;
    }
    this.updating.update((ids) => new Set(ids).add(category.id));

    const request = category.active
      ? this.categoryService.deactivate(category.id)
      : this.categoryService.activate(category.id);
    request.pipe(finalize(() => this.finishUpdate(category.id))).subscribe({
      next: (updated) =>
        this.categories.update((categories) =>
          categories.map((item) => (item.id === updated.id ? updated : item)),
        ),
      error: () =>
        this.snackBar.open(
          category.active
            ? 'A categoria não foi arquivada. Tente de novo.'
            : 'A categoria não voltou para a lista. Tente de novo.',
          'Fechar',
          { duration: 5000 },
        ),
    });
  }

  private finishUpdate(id: string): void {
    this.updating.update((ids) => new Set([...ids].filter((item) => item !== id)));
  }
}
