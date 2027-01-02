import { CurrencyPipe, formatDate, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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
import { AuthService } from '../../core/auth/auth.service';
import { IconComponent } from '../../shared/icon.component';
import { shortDay, today } from '../../shared/today';
import { HiddenValues } from '../../core/hidden-values';
import { EntryService, Lists } from './entry.service';
import { readPhrase } from './read-phrase';
import { saveFailure } from './save-failure';
import { suggest } from './suggest';
import { TransactionData, TransactionService } from './transaction.service';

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
  private readonly entries = inject(EntryService);
  // None on the page, where the field stays for the next one.
  readonly dialogRef = inject(MatDialogRef, { optional: true });
  private readonly snackBar = inject(MatSnackBar);
  private readonly values = inject(HiddenValues);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(LOCALE_ID);
  private readonly user = inject(AuthService).user;
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
  private loading = false;
  private gone = false;

  readonly text = signal('');
  readonly lists = signal<Lists | null>(null);
  readonly failed = signal(false);
  readonly saving = signal(false);
  // Why the phrase in the field was not saved.
  readonly failure = signal('');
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
    this.destroyRef.onDestroy(() => (this.gone = true));
    // The page waits for the field to be used, not to ask for more of who only reads the list.
    if (this.dialogRef) {
      const draft = this.transactionService.draft();
      if (draft && draft.userId === this.user()?.id) {
        this.text.set(draft.text ?? '');
      }
      this.transactionService.draft.set(null);
      this.load();
    }
  }

  load(): void {
    if (this.loading || this.lists()) {
      return;
    }
    this.loading = true;
    this.failed.set(false);
    this.entries
      .lists()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lists) => this.lists.set(lists),
        error: () => {
          this.loading = false;
          this.failed.set(true);
        },
      });
  }

  addAccount(): void {
    this.transactionService.draft.set({ userId: this.user()?.id, text: this.text() });
    this.dialogRef?.close();
  }

  write(text: string): void {
    this.text.set(text);
    this.failure.set('');
  }

  save(event: Event): void {
    event.preventDefault();
    // Also what keeps a second Enter from writing it twice.
    if (!this.ready()) {
      return;
    }
    const phrase = this.text().trim();
    const { description, amount, date, type } = this.read();
    const data: TransactionData = {
      accountId: this.accountId()!,
      categoryId: this.categoryId()!,
      description,
      amount: amount!,
      transactionDate: date!,
      notes: null,
    };
    this.failure.set('');
    this.setSaving(true);
    // Also after a click on "Anotar", which is about to be disabled.
    this.box().nativeElement.focus();
    // Not cancelled when the window closes, as it was already sent.
    this.transactionService.create(data).subscribe({
      next: (saved) => {
        this.transactionService.written.set(saved.id);
        // Not to be repeated by the next guess, once undone.
        this.entries.announce(saved.id, data, type, () =>
          this.lists.update(
            (lists) =>
              lists && { ...lists, recent: lists.recent.filter(({ id }) => id !== saved.id) },
          ),
        );
        if (this.dialogRef) {
          this.dialogRef.close();
          return;
        }
        this.setSaving(false);
        this.text.set('');
        this.pickedAccount.set(null);
        this.pickedCategory.set(null);
        // The next one may repeat it.
        this.lists.update((lists) => ({ ...lists!, recent: [saved, ...lists!.recent] }));
      },
      error: (error: HttpErrorResponse) => {
        const reason = saveFailure(error);
        this.setSaving(false);
        this.failure.set(reason);
        // Left meanwhile, by the menu or the back button: the phrase goes in the notice, which stays.
        if (this.gone) {
          const said = this.values.redact(phrase);
          this.snackBar.open(`“${said}” não foi anotado. ${reason}`, 'Fechar');
        }
      },
    });
  }

  // The window does not close while it saves, not to lose the phrase of a save that fails.
  private setSaving(saving: boolean): void {
    this.saving.set(saving);
    if (this.dialogRef) {
      this.dialogRef.disableClose = saving;
    }
  }
}
