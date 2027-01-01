import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink, UrlTree } from '@angular/router';
import { Subscription } from 'rxjs';
import { toAmountText, toNumber, validAmount } from '../../shared/amount';
import { ACCOUNT_TYPE_LABELS, AccountData, AccountService, AccountType } from './account.service';
import { PageHeaderComponent } from '../../shared/page-header.component';

// Goes with the navigation back to the page that asked for a new account.
export interface AccountCreated {
  createdAccountId: string;
}

@Component({
  selector: 'app-account-form-page',
  imports: [
    PageHeaderComponent,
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
  private readonly location = inject(Location);
  private readonly route = inject(ActivatedRoute);
  private request?: Subscription;
  // Changes when the page moves to another account or is closed, so a late save does not act on it.
  private view = 0;
  // Null until the account exists.
  private readonly id = signal<string | null>(null);

  readonly editing = computed(() => this.id() !== null);
  readonly status = signal<'loading' | 'error' | 'notFound' | 'ready'>('ready');
  readonly saving = signal(false);
  readonly errorMessage = signal('');

  readonly form = inject(NonNullableFormBuilder).group({
    // The pattern rejects a name made only of spaces, as the API does.
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    description: ['', Validators.maxLength(255)],
    type: ['' as AccountType | '', Validators.required],
    initialBalance: ['0,00', [Validators.required, validAmount]],
  });

  // Set when another page sent the user here to create an account and wants them back, as the
  // notice of the transaction form does.
  readonly returnTo: UrlTree | null;

  readonly types = Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[];
  readonly typeLabels = ACCOUNT_TYPE_LABELS;

  constructor() {
    const returnTo = this.route.snapshot.queryParamMap.get('returnTo');
    // Anyone can type an address, so only the transaction form is accepted.
    this.returnTo = returnTo?.startsWith('/transactions/') ? this.router.parseUrl(returnTo) : null;
    inject(DestroyRef).onDestroy(() => {
      this.view++;
      // A save keeps running, because it was already sent and may have changed data.
      this.request?.unsubscribe();
    });
    // Subscribes because the router reuses the page when only the id changes.
    this.route.paramMap.subscribe((params) => {
      this.id.set(params.get('id'));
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
    const id = this.id();
    if (id === null) {
      this.status.set('ready');
      return;
    }
    this.status.set('loading');
    this.request = this.accountService.get(id).subscribe({
      next: ({ name, description, type, initialBalance }) => {
        this.form.reset({
          name,
          description: description ?? '',
          type,
          initialBalance: toAmountText(initialBalance),
        });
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
    // The validators guarantee a chosen type and a valid amount.
    const data = {
      name,
      description: description || null,
      type,
      initialBalance: toNumber(initialBalance),
    } as AccountData;
    const view = this.view;
    const id = this.id();
    const request =
      id === null ? this.accountService.create(data) : this.accountService.update(id, data);
    request.subscribe({
      next: (account) => {
        if (view === this.view) {
          // Saving again after a failed navigation must not create a second account.
          this.id.set(account.id);
          // leave() handles a failed navigation itself.
          void this.leave(account.id);
        }
      },
      error: (error: HttpErrorResponse) => {
        if (view === this.view) {
          this.saving.set(false);
          this.errorMessage.set(
            error.status === 0 || error.status >= 500
              ? 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.'
              : 'A conta não foi salva. Confira os dados e tente de novo.',
          );
        }
      },
    });
  }

  // To the page that asked for the account, or else to the list.
  private async leave(accountId: string): Promise<void> {
    const view = this.view;
    const navigation = this.returnTo
      ? // Takes the place of this form in the history, so that "back" does not offer it again.
        this.router.navigateByUrl(this.returnTo, {
          replaceUrl: true,
          info: { createdAccountId: accountId } satisfies AccountCreated,
        })
      : this.router.navigate(['/accounts']);
    const opened = await navigation.catch(() => false);
    if (!opened && view === this.view) {
      // Reloading must reopen the saved account, not an empty form. This has to run after the
      // failed navigation, because the router restores the previous URL when one fails.
      const form = this.router.createUrlTree(['/accounts', accountId, 'edit'], {
        queryParamsHandling: 'preserve',
      });
      this.location.replaceState(this.router.serializeUrl(form));
      this.saving.set(false);
      this.errorMessage.set(
        this.returnTo
          ? 'Conta salva, mas o lançamento não abriu. Recarregue a página e abra Lançamentos.'
          : 'Conta salva, mas a lista não abriu. Recarregue a página e abra Contas.',
      );
    }
  }
}
