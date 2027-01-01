import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { appUrl } from '../../core/auth/return-url';
import { tooManyAttemptsMessage } from '../../core/auth/too-many-attempts';
import { EmailFieldComponent } from './email-field.component';
import { injectFieldMistakes } from './field-mistakes';
import { SignInLayout } from './sign-in.layout';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, RouterLink, SignInLayout, EmailFieldComponent],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  readonly mistakes = injectFieldMistakes(this.form);
  readonly loading = signal(false);
  readonly passwordShown = signal(false);
  readonly errorMessage = signal('');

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

    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: () => this.openAskedPage(),
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMessage.set(
          error.status === 401
            ? 'E-mail ou senha não conferem. Tente de novo.'
            : error.status === 429
              ? tooManyAttemptsMessage(error)
              : 'Algo deu errado. Tente de novo.',
        );
      },
    });
  }

  // The page the person was on the way to, or else the dashboard.
  private async openAskedPage(): Promise<void> {
    const asked = appUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
    const opened = await this.router.navigateByUrl(asked).catch(() => false);
    if (!opened) {
      this.loading.set(false);
      this.errorMessage.set('Você entrou, mas a página não abriu. Recarregue a página.');
    }
  }
}
