import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { tooManyAttemptsMessage } from '../../core/auth/too-many-attempts';
import { EmailFieldComponent } from './email-field.component';
import { injectFieldMistakes } from './field-mistakes';
import { SignInLayout } from './sign-in.layout';

// The same as the API asks for.
const NAME_MAX_LENGTH = 100;
const PASSWORD_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 72;

// The API counts the bytes too, of which a letter with an accent takes two: it refuses such a
// password even with fewer characters than that.
function tooLong({ value }: AbstractControl<string>): ValidationErrors | null {
  return new TextEncoder().encode(value).length > PASSWORD_MAX_LENGTH ? { tooLong: true } : null;
}

// The API has other reasons to refuse a password, such as its length.
function refusedAsTooCommon(error: HttpErrorResponse): boolean {
  const violations: { field: string; message: string }[] = error.error?.errors ?? [];
  return violations.some(
    ({ field, message }) => field === 'password' && message === 'is too easy to guess',
  );
}

@Component({
  selector: 'app-register-page',
  imports: [ReactiveFormsModule, RouterLink, SignInLayout, EmailFieldComponent],
  templateUrl: './register.page.html',
  styleUrl: './login.page.scss',
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(PASSWORD_LENGTH), tooLong]],
  });
  readonly mistakes = injectFieldMistakes(this.form);
  readonly loading = signal(false);
  readonly passwordShown = signal(false);
  readonly errorMessage = signal('');

  // The rule of the password and, once something is typed, how much of it is still missing, or that
  // there is too much of it.
  passwordRule(): string {
    if (this.form.controls.password.hasError('tooLong')) {
      // Within the characters it is the bytes that went over, and the limit of characters would make
      // no sense to who typed fewer. An emoji counts as one, as a person counts it.
      return [...this.form.controls.password.value].length > PASSWORD_MAX_LENGTH
        ? `Use até ${PASSWORD_MAX_LENGTH} caracteres.`
        : 'Essa senha é longa demais. Use uma menor.';
    }
    const typed = this.form.controls.password.value.length;
    const missing = PASSWORD_LENGTH - typed;
    const rule = `Use pelo menos ${PASSWORD_LENGTH} caracteres.`;
    if (!typed || missing <= 0) {
      return rule;
    }
    return `${rule} ${missing === 1 ? 'Falta' : 'Faltam'} ${missing}.`;
  }

  submit(): void {
    if (this.loading()) {
      return;
    }
    if (this.form.invalid) {
      this.mistakes.showAll();
      return;
    }
    this.loading.set(true);
    this.errorMessage.set('');

    const { name, email, password } = this.form.getRawValue();
    this.auth.register(name, email, password).subscribe({
      next: () => this.openDashboard(),
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        if (refusedAsTooCommon(error)) {
          // Shown by the field, until the password is changed.
          this.form.controls.password.setErrors({ tooCommon: true });
          this.mistakes.point('password');
          return;
        }
        this.errorMessage.set(
          error.status === 409
            ? 'Esse e-mail já tem cadastro. Entre ou use outro.'
            : error.status === 429
              ? tooManyAttemptsMessage(error)
              : error.status === 0 || error.status >= 500
                ? 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.'
                : 'A conta não foi criada. Confira os dados e tente de novo.',
        );
      },
    });
  }

  private async openDashboard(): Promise<void> {
    const opened = await this.router.navigate(['/']).catch(() => false);
    if (!opened) {
      this.loading.set(false);
      this.errorMessage.set('Conta criada, mas a página não abriu. Recarregue a página e entre.');
    }
  }
}
