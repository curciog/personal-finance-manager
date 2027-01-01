import { Account } from '../accounts/account.service';
import { Category, CategoryType } from '../categories/category.service';
import { suggest } from './suggest';
import { Transaction } from './transaction.service';

describe('suggest', () => {
  const category = (
    id: string,
    name: string,
    icon = 'category',
    type: CategoryType = 'EXPENSE',
    active = true,
  ): Category => ({ id, name, icon, type, active, color: '#000000', isDefault: false });
  const categories = [
    // Renamed by the person: the icon stays.
    category('food', 'Comida', 'restaurant'),
    category('ride', 'Transporte', 'directions_bus'),
    category('home', 'Contas da casa', 'receipt_long'),
    category('house', 'Casa'),
    category('pet', 'Pet'),
    category('fun', 'Lazer', 'sports_esports', 'EXPENSE', false),
    category('pay', 'Salário', 'payments', 'INCOME'),
  ];
  const account = (id: string, active = true): Account => ({
    id,
    name: id,
    description: null,
    type: 'CHECKING',
    initialBalance: 0,
    currentBalance: 0,
    active,
  });
  const accounts = [account('nu'), account('itau'), account('old', false)];

  const past = (
    description: string,
    categoryId: string,
    accountId = 'nu',
    type: CategoryType = 'EXPENSE',
  ): Transaction => ({
    id: description,
    description,
    categoryId,
    accountId,
    type,
    amount: 1,
    transactionDate: '2026-12-24',
    notes: null,
  });

  const guess = (
    description: string,
    recent: Transaction[] = [],
    type: CategoryType = 'EXPENSE',
    accountId: string | null = null,
  ) => suggest({ description, type, accountId }, recent, categories, accounts);

  it.each<[string, string | null]>([
    ['Mercado do mês', 'food'],
    ['Supermercado', 'food'],
    ['Café', 'food'],
    ['2 lanches', 'food'],
    ['Combustível', 'ride'],
    ['Uber', 'ride'],
    ['99 corrida', 'ride'],
    ['Conta de luz', 'home'],
    ['Presente da Luzia', null],
    ['Gastei à toa', null],
    ['Transporte escolar', 'ride'],
    ['Contas da casa', 'home'],
    ['Vacina do pet', 'pet'],
    ['Petisco', null],
    // Archived, by name and by hint.
    ['Lazer', null],
    ['Cinema', null],
    // Of the other type.
    ['Salário', null],
    ['', null],
  ])('suggests for "%s" the category %s', (description, categoryId) => {
    expect(guess(description).categoryId).toBe(categoryId);
  });

  it('repeats the latest one with the same description, whatever the words say', () => {
    const recent = [past('Café do Zé', 'pet', 'itau'), past('cafe do ze', 'ride', 'nu')];

    expect(guess('Cafe do ze', recent)).toEqual({ categoryId: 'pet', accountId: 'itau' });
  });

  it('goes on to the name and the hints when what it would repeat is archived', () => {
    const recent = [past('Mercado', 'fun', 'old'), past('Outro', 'pet', 'itau')];

    expect(guess('Mercado', recent)).toEqual({ categoryId: 'food', accountId: 'itau' });
  });

  it('does not repeat one of the other type', () => {
    const recent = [past('Pix', 'pet', 'itau'), past('Pix', 'pay', 'nu', 'INCOME')];

    expect(guess('Pix', recent, 'INCOME')).toEqual({ categoryId: 'pay', accountId: 'nu' });
  });

  it('takes the account most used, and the latest used on a tie', () => {
    const recent = [past('a', 'pet', 'itau'), past('b', 'pet', 'nu'), past('c', 'pet', 'nu')];

    expect(guess('x', recent).accountId).toBe('nu');
    expect(guess('x', recent.slice(0, 2)).accountId).toBe('itau');
  });

  it('keeps the account written in the phrase', () => {
    const recent = [past('Uber', 'ride', 'nu')];

    expect(guess('Uber', recent, 'EXPENSE', 'itau').accountId).toBe('itau');
  });

  it('looks no further than the 100 latest', () => {
    const recent = [...Array(100).fill(past('a', 'pet', 'old')), past('Uber', 'pet', 'nu')];

    expect(guess('Uber', recent)).toEqual({ categoryId: 'ride', accountId: null });
  });
});
