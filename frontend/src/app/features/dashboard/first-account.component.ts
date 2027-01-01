import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { toNumber, validAmount } from '../../shared/amount';
import { PageHeaderComponent } from '../../shared/page-header.component';
import { injectSmallScreen } from '../../shared/small-screen';
import { StoneComponent } from '../../shared/stone.component';
import {
  ACCOUNT_MESSAGES,
  ACCOUNT_NAME_RULES,
  accountSaveError,
  AccountService,
} from '../accounts/account.service';
import { injectFieldMistakes } from '../auth/field-mistakes';

// Resumo without any account, which would only have zeros: the form of the first one.
@Component({
  selector: 'app-first-account',
  imports: [NgTemplateOutlet, PageHeaderComponent, ReactiveFormsModule, StoneComponent],
  templateUrl: './first-account.component.html',
  // The fields and the button are those of the sign-in screens.
  styleUrls: ['../auth/login.page.scss', './first-account.component.scss'],
})
export class FirstAccountComponent {
  private readonly accounts = inject(AccountService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly user = inject(AuthService).user;
  readonly smallScreen = injectSmallScreen();
  readonly created = output<void>();
  readonly slogan = 'Comece pela conta que você mais usa.';

  readonly welcome = computed(() => {
    const name = this.user()?.name.trim().split(/\s+/)[0];
    return name ? `Boas-vindas, ${name}` : 'Boas-vindas';
  });

  readonly form = inject(NonNullableFormBuilder).group({
    name: ['', ACCOUNT_NAME_RULES],
    // Left empty it is zero, and so it is not required.
    balance: ['', validAmount],
  });
  readonly mistakes = injectFieldMistakes(this.form);
  readonly messages = ACCOUNT_MESSAGES;
  readonly saving = signal(false);
  readonly errorMessage = signal('');

  save(): void {
    if (this.saving()) {
      return;
    }
    if (this.form.invalid) {
      this.mistakes.showAll();
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');

    const { name, balance } = this.form.getRawValue();
    // Not canceled when the page is left, because it was already sent and may have changed data.
    this.accounts
      .create({ name, description: null, type: 'CHECKING', initialBalance: toNumber(balance) })
      .subscribe({
        next: () => {
          if (!this.destroyRef.destroyed) {
            this.created.emit();
          }
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.errorMessage.set(accountSaveError(error));
        },
      });
  }
}
