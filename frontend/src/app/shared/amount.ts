import { AbstractControl, ValidationErrors } from '@angular/forms';

// Money is typed as text: a number input reads "10,50" as 1050 in a browser set to English.
// Up to 999999999999.99, far below where a JavaScript number starts losing cents. A comma or a dot
// separates the cents, and there is no thousands separator.
const AMOUNT_PATTERN = /^-?\d{1,12}([.,]\d{1,2})?$/;

// For a value that passed one of the validators below.
export function toNumber(amount: string): number {
  return Number(amount.trim().replace(',', '.'));
}

// Negative, zero or positive. An empty value is left to Validators.required.
export function validAmount({ value }: AbstractControl<string>): ValidationErrors | null {
  return !value || AMOUNT_PATTERN.test(value.trim()) ? null : { amount: true };
}

// Greater than zero.
export function validPositiveAmount(control: AbstractControl<string>): ValidationErrors | null {
  const { value } = control;
  return validAmount(control) ?? (value && toNumber(value) <= 0 ? { amount: true } : null);
}
