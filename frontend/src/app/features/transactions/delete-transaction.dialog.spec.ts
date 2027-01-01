import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { HiddenValues } from '../../core/hidden-values';
import { DeleteTransactionDialog } from './delete-transaction.dialog';
import { Transaction } from './transaction.service';

describe('DeleteTransactionDialog', () => {
  const lunch: Transaction = {
    id: 't1',
    accountId: 'a1',
    categoryId: 'c1',
    type: 'EXPENSE',
    description: 'Lunch',
    amount: 1234.5,
    transactionDate: '2026-12-24',
    notes: null,
  };

  const open = async (
    transaction: Transaction,
  ): Promise<MatDialogRef<DeleteTransactionDialog, boolean>> => {
    const dialog = TestBed.inject(MatDialog).open<DeleteTransactionDialog, Transaction, boolean>(
      DeleteTransactionDialog,
      { data: transaction },
    );
    await TestBed.inject(ApplicationRef).whenStable();
    return dialog;
  };

  const container = (): HTMLElement => document.querySelector('mat-dialog-container')!;
  const texts = (selector: string): string[] =>
    [...container().querySelectorAll(selector)].map((element) => element.textContent!.trim());
  const click = (label: string): void =>
    [...container().querySelectorAll('button')]
      .find((button) => button.textContent!.trim() === label)!
      .click();

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['EXPENSE' as const, 'R$\u00a01.234,50'],
    ['INCOME' as const, '+R$\u00a01.234,50'],
  ])('shows what is going to be deleted, for an %s', async (type, amount) => {
    // Behind UTC, where reading a day as UTC midnight shows the day before.
    vi.stubEnv('TZ', 'America/Sao_Paulo');

    await open({ ...lunch, type });

    expect(texts('dd')).toEqual(['Lunch', '24/12/2026', amount]);
    expect(container().textContent).toContain('Não dá para desfazer.');
    expect(texts('button')).toEqual(['Cancelar', 'Excluir']);
  });

  it('keeps the value hidden for who hid the values', async () => {
    TestBed.inject(HiddenValues).toggle();

    await open(lunch);

    expect(texts('dd')[2]).toContain('valor escondido');
    expect(container().textContent).not.toContain('1.234,50');
    // The choice is kept on the device, for the other tests too.
    TestBed.inject(HiddenValues).toggle();
  });

  it.each([
    ['Excluir', true],
    ['Cancelar', false],
  ])('closes on %s with %s', async (label, result) => {
    const closed = firstValueFrom((await open(lunch)).afterClosed());

    click(label);

    expect(await closed).toBe(result);
  });

  it('does not confirm when closed with Escape', async () => {
    const closed = firstValueFrom((await open(lunch)).afterClosed());

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27 }));

    expect(await closed).toBeUndefined();
  });
});
