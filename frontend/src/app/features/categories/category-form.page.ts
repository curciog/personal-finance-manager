import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { Category, CategoryService, CategoryType } from './category.service';
import { PageHeaderComponent } from '../../shared/page-header.component';

// The design uses neither a color nor an icon, but the API asks for both. A new category is sent with
// these, and an edited one with the ones it already has.
const NEW_LOOK: Pick<Category, 'color' | 'icon'> = { color: '#24262D', icon: 'category' };

// What the API can say when it refuses to save, in the words of the app. The API keeps its texts in
// English, which is how they are told apart here.
const API_MESSAGES: Record<string, string> = {
  // The name is what the database keeps unique.
  'The request conflicts with existing data': 'Já existe uma categoria com esse nome.',
  'The data was changed by another request':
    'Essa categoria mudou ao mesmo tempo. Recarregue a página e tente de novo.',
};

@Component({
  selector: 'app-category-form-page',
  imports: [
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
  ],
  templateUrl: './category-form.page.html',
  styleUrl: './category-form.page.scss',
})
export class CategoryFormPage {
  private readonly categoryService = inject(CategoryService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private request?: Subscription;
  // Changes when the page moves to another category or is closed, so a late save does not act on it.
  private view = 0;
  private look = NEW_LOOK;
  // Null until the category exists.
  private readonly id = signal<string | null>(null);

  readonly editing = computed(() => this.id() !== null);
  readonly status = signal<'loading' | 'error' | 'notFound' | 'ready'>('ready');
  readonly saving = signal(false);
  readonly errorMessage = signal('');

  readonly form = inject(NonNullableFormBuilder).group({
    // The pattern rejects a name made only of spaces, as the API does.
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(60)]],
    type: ['' as CategoryType | '', Validators.required],
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.view++;
      // A save keeps running, because it was already sent and may have changed data.
      this.request?.unsubscribe();
    });
    // Subscribes because the router reuses the page when only the id changes.
    inject(ActivatedRoute).paramMap.subscribe((params) => {
      this.id.set(params.get('id'));
      this.load();
    });
  }

  load(): void {
    // A late response for the previous id must not fill the form.
    this.request?.unsubscribe();
    this.view++;
    this.saving.set(false);
    this.errorMessage.set('');
    this.look = NEW_LOOK;
    this.form.reset();
    const id = this.id();
    if (id === null) {
      this.form.controls.type.enable();
      this.status.set('ready');
      return;
    }
    // The type cannot change after creation.
    this.form.controls.type.disable();
    this.status.set('loading');
    this.request = this.categoryService.get(id).subscribe({
      next: ({ name, type, color, icon }) => {
        this.look = { color, icon };
        this.form.reset({ name, type });
        this.status.set('ready');
      },
      error: (error: HttpErrorResponse) =>
        this.status.set(error.status === 404 ? 'notFound' : 'error'),
    });
  }

  save(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');

    // getRawValue also returns the type while it is disabled, so it is left out of the update.
    const { name, type } = this.form.getRawValue();
    const view = this.view;
    const id = this.id();
    const request =
      id === null
        ? this.categoryService.create({ name, type: type as CategoryType, ...this.look })
        : this.categoryService.update(id, { name, ...this.look });
    request.subscribe({
      next: (category) => {
        if (view === this.view) {
          // Saving again after a failed navigation must not create a second category.
          this.id.set(category.id);
          this.look = { color: category.color, icon: category.icon };
          this.form.controls.type.disable();
          // openList() handles a failed navigation itself.
          void this.openList();
        }
      },
      error: (error: HttpErrorResponse) => {
        if (view === this.view) {
          this.saving.set(false);
          this.errorMessage.set(this.messageFor(error));
        }
      },
    });
  }

  private messageFor({ status, error }: HttpErrorResponse): string {
    if (status === 0 || status >= 500) {
      return 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.';
    }
    return (
      API_MESSAGES[error?.detail] ?? 'A categoria não foi salva. Confira os dados e tente de novo.'
    );
  }

  private async openList(): Promise<void> {
    const view = this.view;
    const opened = await this.router.navigate(['/categories']).catch(() => false);
    if (!opened && view === this.view) {
      // Reloading must reopen the saved category, not an empty form.
      this.location.replaceState(`/categories/${this.id()}/edit`);
      this.saving.set(false);
      this.errorMessage.set(
        'Categoria salva, mas a lista não abriu. Recarregue a página e abra Categorias.',
      );
    }
  }
}
