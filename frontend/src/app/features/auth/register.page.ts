import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { tooManyAttemptsMessage } from '../../core/auth/too-many-attempts';
import { BrandComponent } from '../../shared/brand.component';

// The API has other reasons to refuse a password, such as its length.
function refusedAsTooCommon(error: HttpErrorResponse): boolean {
  const violations: { field: string; message: string }[] = error.error?.errors ?? [];
  return violations.some(
    ({ field, message }) => field === 'password' && message === 'is too easy to guess',
  );
}

@Component({
  selector: 'app-register-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    BrandComponent,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './register.page.html',
  styleUrl: './login.page.scss',
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly form = inject(NonNullableFormBuilder).group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });
  readonly loading = signal(false);
  readonly errorMessage = signal('');

  submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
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
          return;
        }
        this.errorMessage.set(
          error.status === 409
            ? 'This email is already registered.'
            : error.status === 429
              ? tooManyAttemptsMessage(error)
              : error.status === 0 || error.status >= 500
                ? 'Could not reach the service. Please try again later.'
                : 'Could not create your account. Check the data and try again.',
        );
      },
    });
  }

  private async openDashboard(): Promise<void> {
    const opened = await this.router.navigate(['/']).catch(() => false);
    if (!opened) {
      this.loading.set(false);
      this.errorMessage.set(
        'Account created, but the page could not be opened. Please reload and sign in.',
      );
    }
  }
}
