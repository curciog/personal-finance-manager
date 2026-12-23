import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ACCOUNT_TYPE_LABELS, AccountService, AccountType } from './account.service';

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
  private request?: Subscription;
  // Null when creating an account.
  private id: string | null = null;

  readonly editing = signal(false);
  readonly status = signal<'loading' | 'error' | 'notFound' | 'ready'>('ready');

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
}
