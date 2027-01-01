import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, NavigationExtras, Router, RouterLink } from '@angular/router';
import { forkJoin, of, Subscription, tap } from 'rxjs';
import { toAmountText, toNumber, validPositiveAmount } from '../../shared/amount';
import { currentMonth } from '../../shared/month';
import { injectSmallScreen } from '../../shared/small-screen';
import { today } from '../../shared/today';
import type { AccountCreated } from '../accounts/account-form.page';
import { Account, AccountService } from '../accounts/account.service';
import { Category, CategoryService, CategoryType } from '../categories/category.service';
import { DeleteTransactionDialog } from './delete-transaction.dialog';
import { Transaction, TransactionData, TransactionService } from './transaction.service';
import { PageHeaderComponent } from '../../shared/page-header.component';

// A date input gives yyyy-MM-dd, so text order is date order. Typing only "26" as the year gives
// 0026: the transaction would be outside every month of the dashboard and still change the balance.
function notBefore1900({ value }: AbstractControl<string>): ValidationErrors | null {
  return value && value < '1900-01-01' ? { before1900: true } : null;
}

// What the API can say when it refuses to save, in the words of the app. The API keeps its texts in
// English, which is how they are told apart here.
const API_MESSAGES: Record<string, string> = {
  'Account not found': 'Essa conta não existe mais. Escolha outra.',
  'Category not found': 'Essa categoria não existe mais. Escolha outra.',
  'Transaction not found': 'Esse lançamento foi excluído. Volte para os lançamentos.',
  'Account is inactive': 'Essa conta foi arquivada. Escolha outra.',
  'Category is inactive': 'Essa categoria foi arquivada. Escolha outra.',
  'The data was changed by another request':
    'O lançamento mudou ao mesmo tempo. Recarregue a página e tente de novo.',
};

@Component({
  selector: 'app-transaction-form-page',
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
  templateUrl: './transaction-form.page.html',
  styleUrl: './transaction-form.page.scss',
})
export class TransactionFormPage {
  private readonly transactionService = inject(TransactionService);
  private readonly accountService = inject(AccountService);
  private readonly categoryService = inject(CategoryService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  // On a small screen the row of the list has no buttons, so a transaction is deleted here.
  readonly smallScreen = injectSmallScreen();
  private request?: Subscription;
  // Changes when the page moves to another transaction or is closed, so a late save does not act on
  // it.
  private view = 0;
  // The account the user has just created from the notice of this form, on the way back to it.
  private createdAccountId = (
    this.router.currentNavigation()?.extras.info as Partial<AccountCreated> | undefined
  )?.createdAccountId;
  // Null until the transaction exists.
  private readonly id = signal<string | null>(null);
  // As the API has it. Its account and category stay as options even if inactive.
  private readonly stored = signal<Transaction | null>(null);
  private readonly accounts = signal<Account[]>([]);
  private readonly categories = signal<Category[]>([]);

  readonly editing = computed(() => this.id() !== null);
  readonly status = signal<'loading' | 'error' | 'notFound' | 'ready'>('loading');
  readonly saving = signal(false);
  readonly deleting = signal(false);
  // Waiting for an answer, with nothing else to be done with the transaction.
  readonly busy = computed(() => this.saving() || this.deleting());
  readonly errorMessage = signal('');
  // The address of the form carries the month and the search of the list it was opened from. The
  // search is dropped after creating a transaction, which it could hide as if it had not been saved.
  readonly listFilters = signal<'preserve' | ''>('preserve');
  // Where the account form comes back to.
  readonly address = signal('');

  readonly form = inject(NonNullableFormBuilder).group({
    // Only filters the categories. The API takes the type from the category.
    type: ['EXPENSE' as CategoryType],
    accountId: ['', Validators.required],
    categoryId: ['', Validators.required],
    // The pattern rejects a description made only of spaces, as the API does.
    description: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(150)]],
    amount: ['', [Validators.required, validPositiveAmount]],
    transactionDate: ['', [Validators.required, notBefore1900]],
    notes: ['', Validators.maxLength(500)],
  });

  private readonly type = toSignal(this.form.controls.type.valueChanges, {
    initialValue: this.form.controls.type.value,
  });
  readonly noActiveAccount = computed(() => !this.accounts().some((account) => account.active));
  readonly accountOptions = computed(() =>
    this.accounts().filter((account) => account.active || account.id === this.stored()?.accountId),
  );
  readonly categoryOptions = computed(() =>
    this.categories().filter(
      (category) =>
        category.type === this.type() &&
        (category.active || category.id === this.stored()?.categoryId),
    ),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.view++;
      // A save keeps running, because it was already sent and may have changed data.
      this.request?.unsubscribe();
    });
    // Subscribes because the router reuses the page when only the id changes.
    inject(ActivatedRoute).paramMap.subscribe((params) => {
      this.id.set(params.get('id'));
      this.load();
    });
  }

  load(): void {
    // A late response for the previous id must not fill the form.
    this.request?.unsubscribe();
    this.view++;
    this.saving.set(false);
    this.deleting.set(false);
    this.errorMessage.set('');
    this.listFilters.set('preserve');
    this.stored.set(null);
    this.form.reset({ transactionDate: today() });
    this.status.set('loading');

    const id = this.id();
    // Only the transaction request can tell that there is no such transaction. A list failing
    // with the same status is an error that trying again may solve.
    let notFound = false;
    const transaction$ =
      id === null
        ? of(null)
        : this.transactionService.get(id).pipe(
            tap({
              // The API answers 400 for an id that is not even a UUID.
              error: ({ status }: HttpErrorResponse) =>
                (notFound = status === 404 || status === 400),
            }),
          );
    this.request = forkJoin({
      accounts: this.accountService.list(),
      categories: this.categoryService.list(),
      transaction: transaction$,
    }).subscribe({
      next: ({ accounts, categories, transaction }) => {
        this.accounts.set(accounts);
        this.categories.set(categories);
        if (transaction) {
          this.stored.set(transaction);
          const { type, accountId, categoryId, description, transactionDate } = transaction;
          this.form.reset({
            type,
            accountId,
            categoryId,
            description,
            amount: toAmountText(transaction.amount),
            transactionDate,
            notes: transaction.notes ?? '',
          });
        }
        this.chooseAccount(accounts, transaction === null);
        this.address.set(this.router.url);
        this.status.set('ready');
      },
      error: () => this.status.set(notFound ? 'notFound' : 'error'),
    });
  }

  save(): void {
    if (this.form.invalid || this.busy()) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');

    const { accountId, categoryId, description, amount, transactionDate, notes } =
      this.form.getRawValue();
    const data: TransactionData = {
      accountId,
      categoryId,
      description,
      amount: toNumber(amount),
      transactionDate,
      notes: notes || null,
    };
    const view = this.view;
    const id = this.id();
    const request =
      id === null ? this.transactionService.create(data) : this.transactionService.update(id, data);
    request.subscribe({
      next: (transaction) => {
        if (view === this.view) {
          if (id === null) {
            this.listFilters.set('');
          }
          // Saving again after a failed navigation must not create a second transaction.
          this.id.set(transaction.id);
          this.stored.set(transaction);
          // openList() handles a failed navigation itself.
          void this.openList();
        }
      },
      error: (error: HttpErrorResponse) => {
        if (view === this.view) {
          this.saving.set(false);
          this.errorMessage.set(this.messageFor(error));
        }
      },
    });
  }

  // The same confirmation as on the list, showing the transaction as the API has it.
  confirmDelete(): void {
    const transaction = this.stored();
    // The focus takes a moment to reach the dialog, and until then a second Enter clicks
    // the button again.
    if (!transaction || this.busy() || this.dialog.openDialogs.length > 0) {
      return;
    }
    const view = this.view;
    this.dialog
      .open<DeleteTransactionDialog, Transaction, boolean>(DeleteTransactionDialog, {
        data: transaction,
        role: 'alertdialog',
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          this.delete(transaction.id, view);
        }
      });
  }

  private delete(id: string, view: number): void {
    this.deleting.set(true);
    this.errorMessage.set('');
    this.transactionService.delete(id).subscribe({
      next: () => {
        if (view === this.view) {
          void this.openList(true);
        }
      },
      // Told in a notice, as on the list, which is seen even after leaving the form.
      error: ({ status }: HttpErrorResponse) => {
        const gone = status === 404;
        this.snackBar.open(
          gone
            ? 'Esse lançamento já tinha sido excluído.'
            : 'O lançamento não foi excluído. Tente de novo.',
          'Fechar',
          { duration: 5000 },
        );
        if (view !== this.view) {
          return;
        }
        if (gone) {
          void this.openList(true);
        } else {
          this.deleting.set(false);
        }
      },
    });
  }

  // Spares the user a choice already made: the account just created for this transaction, or else,
  // on a new one, the only account it can take.
  private chooseAccount(accounts: Account[], isNew: boolean): void {
    const active = accounts.filter((account) => account.active);
    const created = active.find((account) => account.id === this.createdAccountId);
    const only = isNew && active.length === 1 ? active[0] : undefined;
    const account = created ?? only;
    if (account) {
      this.form.controls.accountId.setValue(account.id);
    }
    this.createdAccountId = undefined;
  }

  optionLabel({ name, active }: Account | Category): string {
    return active ? name : `${name} (arquivada)`;
  }

  private messageFor({ status, error }: HttpErrorResponse): string {
    if (status === 0 || status >= 500) {
      return 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.';
    }
    return (
      API_MESSAGES[error?.detail] ?? 'O lançamento não foi salvo. Confira os dados e tente de novo.'
    );
  }

  // After a deletion, the list as it was. After a save, the month of what was saved, or it would seem
  // lost on the list of another one.
  private listAddress(deleted: boolean): NavigationExtras {
    const queryParamsHandling = this.listFilters();
    if (deleted) {
      return { queryParamsHandling };
    }
    const month = this.stored()!.transactionDate.slice(0, 7);
    return {
      queryParams: {
        ...(queryParamsHandling && this.router.parseUrl(this.router.url).queryParams),
        // The current one is left out, as the list writes it.
        month: month === currentMonth() ? null : month,
      },
    };
  }

  private async openList(deleted = false): Promise<void> {
    const view = this.view;
    const address = this.listAddress(deleted);
    const opened = await this.router
      // The form of a deleted transaction is not left behind, to be found by the back button.
      .navigate(['/transactions'], { ...address, replaceUrl: deleted || undefined })
      .catch(() => false);
    if (!opened && view === this.view) {
      if (deleted) {
        // What the form would say if reloaded, with the way back to the list.
        this.deleting.set(false);
        this.status.set('notFound');
        return;
      }
      // Reloading must reopen the saved transaction, not an empty form. This has to run after the
      // failed navigation, because the router restores the previous URL when one fails.
      const form = this.router.createUrlTree(['/transactions', this.id(), 'edit'], address);
      this.location.replaceState(this.router.serializeUrl(form));
      this.saving.set(false);
      this.errorMessage.set(
        'Lançamento salvo, mas a lista não abriu. Recarregue a página e abra Lançamentos.',
      );
    }
  }
}
