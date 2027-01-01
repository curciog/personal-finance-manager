import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MoneyComponent } from '../../shared/money.component';
import { Transaction } from './transaction.service';

// Open it with the transaction as data. It closes with true only on Delete: Cancel gives false, and
// Escape or a click outside give undefined.
@Component({
  selector: 'app-delete-transaction-dialog',
  imports: [CurrencyPipe, DatePipe, MatButtonModule, MatDialogModule, MoneyComponent],
  templateUrl: './delete-transaction.dialog.html',
  styleUrl: './delete-transaction.dialog.scss',
})
export class DeleteTransactionDialog {
  readonly transaction = inject<Transaction>(MAT_DIALOG_DATA);
}
