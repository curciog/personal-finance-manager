import { plain } from '../../shared/plain';
import { Account } from '../accounts/account.service';
import { Category } from '../categories/category.service';
import { ReadPhrase } from './read-phrase';
import { Transaction } from './transaction.service';

// null is what the person has to choose.
export interface Suggestion {
  categoryId: string | null;
  accountId: string | null;
}

// Words that give away a category, by the icon the default one is saved with, which stays when it is
// renamed. Written as plain() leaves them. Whole words, or "luz" would be found in "Luzia".
const HINTS: [icon: string, words: string][] = [
  ['restaurant', 'mercado|supermercado|padaria|almoco|jantar|lanche|restaurante|cafe|ifood|feira'],
  ['directions_bus', 'uber|99|corrida|gasolina|combust[a-z]*|onibus|metro|estaciona[a-z]*'],
  ['medical_services', 'farmacia|medico|dentista|academia|exame|natacao|pilates|yoga|terapia'],
  ['receipt_long', 'luz|energia|agua|internet|gas'],
  ['home', 'aluguel|condom[a-z]*'],
  ['school', 'curso|livro|escola|faculdade'],
  ['sports_esports', 'cinema|show|bar|streaming|viagem|jogo'],
  ['shopping_bag', 'roupa|tenis|presente|loja|camisa'],
];

const wordsOf = (text: string): string[] => plain(text).match(/[\p{L}\p{N}]+/gu) ?? [];

// The most used first, then the latest used, then as they came. `used` has one id for each use,
// the latest first.
export function byUse<T extends { id: string }>(items: T[], used: string[]): T[] {
  const uses = (id: string) => used.filter((other) => other === id).length;
  const latest = (id: string) => (used.includes(id) ? used.indexOf(id) : used.length);
  return [...items].sort((a, b) => uses(b.id) - uses(a.id) || latest(a.id) - latest(b.id));
}

// `recent` is the first page of the list, newest first: TransactionService.list(0, 100).
export function suggest(
  read: Pick<ReadPhrase, 'description' | 'type' | 'accountId'>,
  recent: Transaction[],
  categories: Category[],
  accounts: Account[],
): Suggestion {
  // Never an archived one, nor a category of the other type.
  const usable = categories.filter(({ active, type }) => active && type === read.type);
  const inUse = new Set(accounts.filter(({ active }) => active).map(({ id }) => id));
  const latest = recent.slice(0, 100);

  const words = wordsOf(read.description);
  const description = words.join(' ');
  const same = latest.find(
    (item) => item.type === read.type && wordsOf(item.description).join(' ') === description,
  );

  const repeated = usable.find(({ id }) => id === same?.categoryId);
  // The longest name first: "Outras receitas" before "Receitas".
  const named = usable
    .map(({ id, name }) => ({ id, name: wordsOf(name).join(' ') }))
    .sort((a, b) => b.name.length - a.name.length)
    .find(({ name }) => name && ` ${description} `.includes(` ${name} `));
  const hinted = HINTS.filter(([, hints]) => {
    const hint = new RegExp(`^(?:${hints})s?$`);
    return words.some((word) => hint.test(word));
  })
    .map(([icon]) => usable.find((category) => category.icon === icon))
    .find(Boolean);

  const used = latest.map(({ accountId }) => accountId).filter((id) => inUse.has(id));
  const mostUsed = byUse(
    [...inUse].map((id) => ({ id })),
    used,
  ).find(({ id }) => used.includes(id))?.id;
  const repeatedAccount = same && inUse.has(same.accountId) ? same.accountId : undefined;

  return {
    categoryId: (repeated ?? named ?? hinted)?.id ?? null,
    // The one written in the phrase is not a guess.
    accountId: read.accountId ?? repeatedAccount ?? mostUsed ?? null,
  };
}
