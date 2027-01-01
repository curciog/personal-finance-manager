import { CurrencyPipe, formatDate, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  LOCALE_ID,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogRef } from '@angular/material/dialog';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { IconComponent } from '../../shared/icon.component';
import { shortDay, today } from '../../shared/today';
import { Account, AccountService } from '../accounts/account.service';
import { Category, CategoryService } from '../categories/category.service';
import { readPhrase } from './read-phrase';
import { suggest } from './suggest';
import { Transaction, TransactionService } from './transaction.service';

// What the phrase is read against.
interface Lists {
  accounts: Account[];
  categories: Category[];
  recent: Transaction[];
}

const NO_LISTS: Lists = { accounts: [], categories: [], recent: [] };

// The field of "Anote numa frase", with what was understood and "Anotar". In its window, and on top of
// Lançamentos, where one is written after another.
@Component({
  selector: 'app-phrase-field',
  imports: [
    CurrencyPipe,
    IconComponent,
    MatButtonModule,
    MatSelectModule,
    NgTemplateOutlet,
    RouterLink,
  ],
  templateUrl: './phrase-field.component.html',
  styleUrl: './phrase-field.component.scss',
})
export class PhraseFieldComponent {
  private readonly transactionService = inject(TransactionService);
  private readonly accountService = inject(AccountService);
  private readonly categoryService = inject(CategoryService);
  // None on the page, where the field stays for the next one.
  readonly dialogRef = inject(MatDialogRef, { optional: true });
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(LOCALE_ID);
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
  private loading = false;

  readonly text = signal('');
  readonly lists = signal<Lists | null>(null);
  readonly failed = signal(false);
  readonly saving = signal(false);
  // Chosen by hand, which what is typed afterwards does not change.
  readonly pickedAccount = signal<string | null>(null);
  readonly pickedCategory = signal<string | null>(null);
  // On the page, nothing is said before something is typed.
  readonly quiet = computed(() => !this.dialogRef && !this.text().trim());

  readonly read = computed(() => readPhrase(this.text(), this.lists()?.accounts ?? [], today()));
  private readonly guess = computed(() => {
    const { recent, categories, accounts } = this.lists() ?? NO_LISTS;
    return suggest(this.read(), recent, categories, accounts);
  });
  readonly accountOptions = computed(() =>
    (this.lists()?.accounts ?? []).filter(({ active }) => active),
  );
  readonly categoryOptions = computed(() =>
    (this.lists()?.categories ?? []).filter(
      ({ active, type }) => active && type === this.read().type,
    ),
  );
  readonly accountId = computed(() => {
    const options = this.accountOptions();
    // As on the form, the only account there is needs no choosing.
    const only = options.length === 1 ? options[0].id : null;
    return this.pickedAccount() ?? this.guess().accountId ?? only;
  });
  // A category picked before the phrase changed type does not fit, and waits for it to change back.
  readonly categoryId = computed(() => {
    const picked = this.pickedCategory();
    return this.categoryOptions().some(({ id }) => id === picked)
      ? picked
      : this.guess().categoryId;
  });

  // Empty when there is nothing wrong. The limits are those of the API and of the form.
  readonly descriptionProblem = computed(() => {
    const { length } = this.read().description;
    if (length === 0) {
      return 'Falta a descrição';
    }
    return length > 150 ? 'Descrição com mais de 150 letras' : '';
  });
  readonly dateProblem = computed(() => {
    const { date } = this.read();
    if (date === null) {
      return 'Essa data não existe';
    }
    return date < '1900-01-01' ? 'Use uma data de 1900 em diante' : '';
  });
  // With its year when it is another one, as around the turn of one.
  readonly day = computed(() => {
    const date = this.read().date;
    if (date === null) {
      return '';
    }
    const now = today();
    const short = shortDay(date, now, this.locale);
    return date.slice(0, 4) === now.slice(0, 4) || short === 'Ontem'
      ? short
      : `${short} ${formatDate(date, 'y', this.locale)}`;
  });
  readonly ready = computed(
    () =>
      !this.saving() &&
      this.lists() !== null &&
      !this.descriptionProblem() &&
      this.read().amount !== null &&
      !this.dateProblem() &&
      this.categoryId() !== null &&
      this.accountId() !== null,
  );

  constructor() {
    // The page waits for the field to be used, not to ask for more of who only reads the list.
    if (this.dialogRef) {
      this.load();
    }
  }

  load(): void {
    if (this.loading || this.lists()) {
      return;
    }
    this.loading = true;
    this.failed.set(false);
    forkJoin({
      accounts: this.accountService.list(),
      categories: this.categoryService.list(),
      recent: this.transactionService.list(0, 100),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ accounts, categories, recent }) =>
          this.lists.set({ accounts, categories, recent: recent.items }),
        error: () => {
          this.loading = false;
          this.failed.set(true);
        },
      });
  }

  save(event: Event): void {
    event.preventDefault();
    if (!this.ready()) {
      return;
    }
    const { description, amount, date } = this.read();
    this.saving.set(true);
    // Also after a click on "Anotar", which is about to be disabled.
    this.box().nativeElement.focus();
    // Not cancelled when the window closes, as it was already sent.
    this.transactionService
      .create({
        accountId: this.accountId()!,
        categoryId: this.categoryId()!,
        description,
        amount: amount!,
        transactionDate: date!,
        notes: null,
      })
      .subscribe({
        next: (saved) => {
          this.notify(`Anotado: ${description}.`);
          if (this.dialogRef) {
            this.dialogRef.close();
            return;
          }
          this.saving.set(false);
          this.text.set('');
          this.pickedAccount.set(null);
          this.pickedCategory.set(null);
          // The next one may repeat it.
          this.lists.update((lists) => ({ ...lists!, recent: [saved, ...lists!.recent] }));
        },
        // The phrase stays. Told by name, for when the window was closed meanwhile.
        error: () => {
          this.saving.set(false);
          this.notify(`“${description}” não foi anotado. Tente de novo.`);
        },
      });
  }

  private notify(message: string): void {
    this.snackBar.open(message, 'Fechar', { duration: 5000 });
  }
}
