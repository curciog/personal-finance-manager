import { Component, inject } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ACCOUNT_TYPE_LABELS, AccountType } from './account.service';

// One trillion, far below the tens of trillions where a JavaScript number starts losing cents.
const BALANCE_LIMIT = 1_000_000_000_000;

function atMostTwoDecimals(control: AbstractControl<number | null>): ValidationErrors | null {
  const value = control.value;
  return value === null || Number(value.toFixed(2)) === value ? null : { decimals: true };
}

@Component({
  selector: 'app-account-form-page',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './account-form.page.html',
  styleUrl: './account-form.page.scss',
})
export class AccountFormPage {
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
}
