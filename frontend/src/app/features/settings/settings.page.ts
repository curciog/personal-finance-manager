import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormGroupDirective,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth/auth.service';
import { injectSignOut } from '../../core/auth/sign-out';
import { tooManyAttemptsMessage } from '../../core/auth/too-many-attempts';
import { chooseTheme, currentTheme, Theme } from '../../core/theme';
import { injectSmallScreen } from '../../shared/small-screen';
import { IconComponent } from '../../shared/icon.component';
import { PageHeaderComponent } from '../../shared/page-header.component';

type ApiField = 'currentPassword' | 'newPassword';

// What to say for each refusal of the API. The messages of its built-in rules, such as the size,
// come in the language of the browser, so those get the general text of the field.
const FIELD_MESSAGES: Record<ApiField, { general: string; known: Record<string, string> }> = {
  currentPassword: { general: 'A senha atual não confere. Tente de novo.', known: {} },
  newPassword: {
    general: 'Essa senha não foi aceita. Escolha outra.',
    known: {
      'is too easy to guess': 'Essa senha é muito comum. Escolha outra.',
      'must be different from the current password': 'Escolha uma senha diferente da atual.',
      'is too long': 'Essa senha é longa demais. Use uma menor.',
    },
  },
};

const THEMES: { value: Theme; label: string }[] = [
  { value: 'sistema', label: 'Igual ao aparelho' },
  { value: 'claro', label: 'Claro' },
  { value: 'escuro', label: 'Escuro' },
];

function sameAsNewPassword(control: AbstractControl): ValidationErrors | null {
  return control.value === control.parent?.get('newPassword')?.value ? null : { mismatch: true };
}

@Component({
  selector: 'app-settings-page',
  imports: [
    PageHeaderComponent,
    IconComponent,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
})
export class SettingsPage {
  private readonly auth = inject(AuthService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly formDirective = viewChild.required(FormGroupDirective);

  readonly user = this.auth.user;
  readonly themes = THEMES;
  readonly themeAtOpening = currentTheme();
  readonly chooseTheme = chooseTheme;
  readonly smallScreen = injectSmallScreen();
  readonly signOut = injectSignOut();
  readonly saving = signal(false);
  readonly errorMessage = signal('');

  readonly form = inject(NonNullableFormBuilder).group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
    confirmation: ['', [Validators.required, sameAsNewPassword]],
  });

  constructor() {
    this.form.controls.newPassword.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.confirmation.updateValueAndValidity());
  }

  changePassword(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');

    const { currentPassword, newPassword } = this.form.getRawValue();
    this.auth.changePassword(currentPassword, newPassword).subscribe({
      next: () => {
        this.saving.set(false);
        // Also forgets that it was submitted, or the empty fields would be shown as mistakes.
        this.formDirective().resetForm();
        this.snackBar.open('Senha trocada. Os outros aparelhos saíram.', 'Fechar', {
          duration: 5000,
        });
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        if (!this.showOnFields(error)) {
          this.errorMessage.set(
            error.status === 429
              ? tooManyAttemptsMessage(error)
              : error.status === 0 || error.status >= 500
                ? 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.'
                : 'A senha não foi trocada. Tente de novo.',
          );
        }
      },
    });
  }

  // False when the error names no field of this form. Each message stays until its field changes.
  private showOnFields(error: HttpErrorResponse): boolean {
    const violations: { field: string; message: string }[] = error.error?.errors ?? [];
    let shown = false;
    for (const { field, message } of violations) {
      if (field === 'currentPassword' || field === 'newPassword') {
        const { general, known } = FIELD_MESSAGES[field];
        const control = this.form.controls[field];
        control.setErrors({ api: known[message] ?? general });
        control.markAsTouched();
        shown = true;
      }
    }
    return shown;
  }
}
