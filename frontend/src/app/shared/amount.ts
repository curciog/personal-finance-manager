import { formatNumber } from '@angular/common';
import { AbstractControl, ValidationErrors } from '@angular/forms';

// Money is typed as text: a number input reads "10,50" as 1050 in a browser set to English.
// Up to 999999999999.99, far below where a JavaScript number starts losing cents. Written the
// Brazilian way, 1.250,00, with the dots of the thousands left out if wanted. A dot followed by one or
// two digits, as in 12.50, separates the cents.
export const AMOUNT_PATTERN = /^-?(\d{1,3}(\.\d{3}){1,3}(,\d{1,2})?|\d{1,12}([.,]\d{1,2})?)$/;
const DOT_BEFORE_CENTS = /^-?\d+\.\d{1,2}$/;

// For a value that passed one of the validators below.
export function toNumber(amount: string): number {
  const text = amount.trim();
  return Number(DOT_BEFORE_CENTS.test(text) ? text : text.replaceAll('.', '').replace(',', '.'));
}

// As a field shows an amount that came from the API: 1.250,00. Always the Brazilian way, which is how
// toNumber reads it back.
export function toAmountText(amount: number): string {
  return formatNumber(amount, 'pt-BR', '1.2-2');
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
