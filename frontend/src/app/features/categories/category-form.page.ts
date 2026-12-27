import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { CategoryService, CategoryType } from './category.service';

const ICONS: { value: string; label: string }[] = [
  { value: 'restaurant', label: 'Food' },
  { value: 'local_cafe', label: 'Coffee' },
  { value: 'directions_bus', label: 'Bus' },
  { value: 'directions_car', label: 'Car' },
  { value: 'flight', label: 'Travel' },
  { value: 'home', label: 'Home' },
  { value: 'receipt_long', label: 'Bills' },
  { value: 'medical_services', label: 'Health' },
  { value: 'fitness_center', label: 'Fitness' },
  { value: 'school', label: 'Education' },
  { value: 'sports_esports', label: 'Games' },
  { value: 'shopping_bag', label: 'Shopping' },
  { value: 'redeem', label: 'Gift' },
  { value: 'pets', label: 'Pets' },
  { value: 'child_care', label: 'Children' },
  { value: 'payments', label: 'Money' },
  { value: 'work', label: 'Work' },
  { value: 'savings', label: 'Savings' },
  { value: 'trending_up', label: 'Investments' },
  { value: 'more_horiz', label: 'Other' },
];

@Component({
  selector: 'app-category-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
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
  // Null until the category exists.
  private readonly id = signal<string | null>(null);

  readonly editing = computed(() => this.id() !== null);
  readonly status = signal<'loading' | 'error' | 'notFound' | 'ready'>('ready');
  readonly saving = signal(false);
  readonly errorMessage = signal('');
  readonly icons = signal(ICONS);

  readonly form = inject(NonNullableFormBuilder).group({
    // The pattern rejects a name made only of spaces, as the API does.
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(60)]],
    type: ['' as CategoryType | '', Validators.required],
    color: ['#757575'],
    icon: ['', Validators.required],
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

  iconLabel(value: string): string {
    return this.icons().find((icon) => icon.value === value)?.label ?? value;
  }

  load(): void {
    // A late response for the previous id must not fill the form.
    this.request?.unsubscribe();
    this.view++;
    this.saving.set(false);
    this.errorMessage.set('');
    this.icons.set(ICONS);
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
        // Keeps an icon that is not in the list, so editing does not lose it.
        if (!ICONS.some((option) => option.value === icon)) {
          this.icons.set([...ICONS, { value: icon, label: icon }]);
        }
        this.form.reset({ name, type, color, icon });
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
    const { name, type, color, icon } = this.form.getRawValue();
    const view = this.view;
    const id = this.id();
    const request =
      id === null
        ? this.categoryService.create({ name, type: type as CategoryType, color, icon })
        : this.categoryService.update(id, { name, color, icon });
    request.subscribe({
      next: (category) => {
        if (view === this.view) {
          // Saving again after a failed navigation must not create a second category.
          this.id.set(category.id);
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
    if (status === 409) {
      // The API uses 409 for both cases and only the detail text tells them apart.
      return error?.detail === 'The data was changed by another request'
        ? 'This category was changed at the same time. Please reload and try again.'
        : 'A category with this name already exists for this type.';
    }
    return status === 0 || status >= 500
      ? 'Could not reach the service. Please try again later.'
      : 'Could not save the category. Check the data and try again.';
  }

  private async openList(): Promise<void> {
    const view = this.view;
    const opened = await this.router.navigate(['/categories']).catch(() => false);
    if (!opened && view === this.view) {
      // Reloading must reopen the saved category, not an empty form.
      this.location.replaceState(`/categories/${this.id()}/edit`);
      this.saving.set(false);
      this.errorMessage.set(
        'Category saved, but the list could not be opened. Please reload and open Categories.',
      );
    }
  }
}
