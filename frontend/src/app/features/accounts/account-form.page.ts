import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ACCOUNT_TYPE_LABELS, AccountData, AccountService, AccountType } from './account.service';

// One trillion, far below the tens of trillions where a JavaScript number starts losing cents.
const BALANCE_LIMIT = 1_000_000_000_000;

function atMostTwoDecimals(control: AbstractControl<number | null>): ValidationErrors | null {
  const value = control.value;
  return value === null || Number(value.toFixed(2)) === value ? null : { decimals: true };
}

@Component({
  selector: 'app-account-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
  ],
  templateUrl: './account-form.page.html',
  styleUrl: './account-form.page.scss',
})
export class AccountFormPage {
  private readonly accountService = inject(AccountService);
  private readonly router = inject(Router);
  private request?: Subscription;
  // Changes when the page moves to another account or is closed, so a late save does not act on it.
  private view = 0;
  // Null when creating an account.
  private id: string | null = null;

  readonly editing = signal(false);
  readonly status = signal<'loading' | 'error' | 'notFound' | 'ready'>('ready');
  readonly saving = signal(false);
  readonly errorMessage = signal('');

  readonly form = inject(NonNullableFormBuilder).group({
    // The pattern rejects a name made only of spaces, as the API does.
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    description: ['', Validators.maxLength(255)],
    type: ['' as AccountType | '', Validators.required],
    initialBalance: [
      0 as number | null,
      [
        Validators.required,
        Validators.min(-BALANCE_LIMIT),
        Validators.max(BALANCE_LIMIT),
        atMostTwoDecimals,
      ],
    ],
  });

  readonly types = Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[];
  readonly typeLabels = ACCOUNT_TYPE_LABELS;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.view++);
    // Subscribes because the router reuses the page when only the id changes.
    inject(ActivatedRoute).paramMap.subscribe((params) => {
      this.id = params.get('id');
      this.editing.set(this.id !== null);
      this.load();
    });
  }

  load(): void {
    // A late response for the previous id must not fill the form.
    this.request?.unsubscribe();
    this.view++;
    this.saving.set(false);
    this.errorMessage.set('');
    this.form.reset();
    if (this.id === null) {
      this.status.set('ready');
      return;
    }
    this.status.set('loading');
    this.request = this.accountService.get(this.id).subscribe({
      next: ({ name, description, type, initialBalance }) => {
        this.form.reset({ name, description: description ?? '', type, initialBalance });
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

    const { name, description, type, initialBalance } = this.form.getRawValue();
    // The validators guarantee a chosen type and a number.
    const data = { name, description: description || null, type, initialBalance } as AccountData;
    const view = this.view;
    const request =
      this.id === null
        ? this.accountService.create(data)
        : this.accountService.update(this.id, data);
    request.subscribe({
      next: (account) => {
        if (view === this.view) {
          // Saving again after a failed navigation must not create a second account.
          this.id = account.id;
          this.openList();
        }
      },
      error: (error: HttpErrorResponse) => {
        if (view === this.view) {
          this.saving.set(false);
          this.errorMessage.set(
            error.status === 0 || error.status >= 500
              ? 'Could not reach the service. Please try again later.'
              : 'Could not save the account. Check the data and try again.',
          );
        }
      },
    });
  }

  private async openList(): Promise<void> {
    const opened = await this.router.navigate(['/accounts']).catch(() => false);
    if (!opened) {
      this.saving.set(false);
      this.errorMessage.set(
        'Account saved, but the list could not be opened. Please reload and open Accounts.',
      );
    }
  }
}
