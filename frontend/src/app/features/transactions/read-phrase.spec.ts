import { Account } from '../accounts/account.service';
import { ReadPhrase, readPhrase } from './read-phrase';

describe('readPhrase', () => {
  const account = (id: string, name: string, active = true): Account => ({
    id,
    name,
    description: null,
    type: 'CHECKING',
    initialBalance: 0,
    currentBalance: 0,
    active,
  });
  const accounts = [
    account('nu', 'Nubank'),
    account('nuc', 'Nubank Cartão'),
    account('itau', 'Itaú'),
    account('wallet', 'Carteira'),
    account('99', 'Conta 99'),
    account('bb', 'Banco do Brasil'),
    account('old', 'Inter', false),
  ];
  // A Friday.
  const read = (text: string, now = '2027-01-01') => readPhrase(text, accounts, now);

  it('reads a whole phrase', () => {
    expect(read('mercado 87,40 ontem no nubank')).toEqual({
      description: 'Mercado',
      amount: 87.4,
      date: '2026-12-31',
      accountId: 'nu',
      type: 'EXPENSE',
    } satisfies ReadPhrase);
  });

  // Every field of each: phrase, description, amount, date, account and type.
  it.each<[string, string, number | null, string | null, string | null, ReadPhrase['type']]>([
    ['', '', null, '2027-01-01', null, 'EXPENSE'],
    ['   ', '', null, '2027-01-01', null, 'EXPENSE'],
    ['no', '', null, '2027-01-01', null, 'EXPENSE'],
    ['25', '', 25, '2027-01-01', null, 'EXPENSE'],
    ['87,40', '', 87.4, '2027-01-01', null, 'EXPENSE'],
    ['R$ 30', '', 30, '2027-01-01', null, 'EXPENSE'],
    ['+1.250', '', 1250, '2027-01-01', null, 'INCOME'],
    ['99', '', 99, '2027-01-01', null, 'EXPENSE'],
    ['mercado', 'Mercado', null, '2027-01-01', null, 'EXPENSE'],
    ['salário', 'Salário', null, '2027-01-01', null, 'INCOME'],
    ['almoço com a equipe', 'Almoço com a equipe', null, '2027-01-01', null, 'EXPENSE'],
    ['dia de feira', 'Dia de feira', null, '2027-01-01', null, 'EXPENSE'],
    ['ontem', '', null, '2026-12-31', null, 'EXPENSE'],
    ['27/12', '', null, '2026-12-27', null, 'EXPENSE'],
    ['no nubank', '', null, '2027-01-01', 'nu', 'EXPENSE'],
    ['gasolina 200 no nubank cartão', 'Gasolina', 200, '2027-01-01', 'nuc', 'EXPENSE'],
    ['NUBANK CARTAO gasolina 200', 'Gasolina', 200, '2027-01-01', 'nuc', 'EXPENSE'],
    ['aluguel 1.250 no banco do brasil dia 5', 'Aluguel', 1250, '2027-01-05', 'bb', 'EXPENSE'],
    ['pelo Banco do Brasil 30 farmácia', 'Farmácia', 30, '2027-01-01', 'bb', 'EXPENSE'],
    ['banco de praça 300', 'Banco de praça', 300, '2027-01-01', null, 'EXPENSE'],
    ['99 corrida 25', '99 corrida', 25, '2027-01-01', null, 'EXPENSE'],
    ['99 corrida 25 ontem no nubank', '99 corrida', 25, '2026-12-31', 'nu', 'EXPENSE'],
    ['corrida 99 R$ 25', 'Corrida 99', 25, '2027-01-01', null, 'EXPENSE'],
    ['25,50 corrida 99', 'Corrida 99', 25.5, '2027-01-01', null, 'EXPENSE'],
    ['99 corrida 25 na conta 99', '99 corrida', 25, '2027-01-01', '99', 'EXPENSE'],
    ['ceia 180 31/12', 'Ceia', 180, '2026-12-31', null, 'EXPENSE'],
    ['ceia 180 dia 31', 'Ceia', 180, '2026-12-31', null, 'EXPENSE'],
    ['ceia 180 25/12/2026', 'Ceia', 180, '2026-12-25', null, 'EXPENSE'],
    ['ipva 900 15/1', 'Ipva', 900, '2027-01-15', null, 'EXPENSE'],
    ['mercado 25 31/04 no nubank', 'Mercado', 25, null, 'nu', 'EXPENSE'],
    ['mercado 25 30/02', 'Mercado', 25, null, null, 'EXPENSE'],
    ['mercado 25 29/02/2027', 'Mercado', 25, null, null, 'EXPENSE'],
    ['mercado 25 32/1', 'Mercado', 25, null, null, 'EXPENSE'],
    ['mercado 25 0/1', 'Mercado', 25, null, null, 'EXPENSE'],
    ['mercado 25 dia 45', 'Mercado', 25, null, null, 'EXPENSE'],
    [
      'recebi 1.250,00 de João ontem pelo Itaú',
      'Recebi de João',
      1250,
      '2026-12-31',
      'itau',
      'INCOME',
    ],
    ['ontem + R$ 300 bico na carteira', 'Bico', 300, '2026-12-31', 'wallet', 'INCOME'],
    ['  2   pães\n5,00  ', '2 pães', 5, '2027-01-01', null, 'EXPENSE'],
    ['MERCADO 87,40 NO NUBANK, HOJE.', 'MERCADO', 87.4, '2027-01-01', 'nu', 'EXPENSE'],
  ])('reads all of "%s"', (text, description, amount, date, accountId, type) => {
    expect(read(text)).toEqual({ description, amount, date, accountId, type });
  });

  it.each<[string, string, string]>([
    ['2026-12-31', 'ceia 180 1/1', '2027-01-01'],
    ['2026-12-31', 'ceia 180 dia 1', '2027-01-01'],
    ['2027-01-01', 'ceia 180 ontem', '2026-12-31'],
    ['2027-01-02', 'ceia 180 30/12', '2026-12-30'],
    // No 29/02 in 2027: the nearest one there is.
    ['2027-01-01', 'ceia 180 29/02', '2028-02-29'],
  ])('on %s dates "%s" %s', (now, text, date) => {
    expect(read(text, now).date).toBe(date);
  });

  it.each<[string, number | null, string]>([
    ['mercado 87,40', 87.4, 'Mercado'],
    ['aluguel 1.250', 1250, 'Aluguel'],
    ['aluguel 1.250,00', 1250, 'Aluguel'],
    ['aluguel 1250,5', 1250.5, 'Aluguel'],
    ['café 12.5', 12.5, 'Café'],
    ['uber R$ 30', 30, 'Uber'],
    ['uber r$30', 30, 'Uber'],
    ['R$ 30 de uber', 30, 'Uber'],
    ['mercado, 87,40.', 87.4, 'Mercado'],
    ['2 pães 5,00', 5, '2 pães'],
    ['5,00 em 2 pães', 5, '2 pães'],
    ['R$ 30 pizza para 4', 30, 'Pizza para 4'],
    ['2 pastéis 15', 15, '2 pastéis'],
    ['3,00 taxa 6,00', 6, '3,00 taxa'],
    ['pão de queijo', null, 'Pão de queijo'],
    ['água 0', null, 'Água 0'],
    ['voo g3 1,2,3', null, 'Voo g3 1,2,3'],
    ['', null, ''],
  ])('reads the value of "%s"', (text, amount, description) => {
    expect(read(text)).toMatchObject({ amount, description });
  });

  it.each<[string, string | null]>([
    ['luz 90', '2027-01-01'],
    ['luz 90 hoje', '2027-01-01'],
    ['luz 90 Ontem', '2026-12-31'],
    ['luz 90 27/12', '2026-12-27'],
    ['luz 90 em 27/12/26', '2026-12-27'],
    ['luz 90 27/12/2025', '2025-12-27'],
    ['luz 90 3/1', '2027-01-03'],
    ['luz 90 dia 27', '2026-12-27'],
    ['luz 90 no dia 5', '2027-01-05'],
    ['luz 90 dia 27/12', '2026-12-27'],
    ['dia 27, luz 90', '2026-12-27'],
    ['luz 90 31/02', null],
    ['luz 90 10/13', null],
    ['luz 90 29/02/27', null],
    ['luz 90 dia 32', null],
    ['luz 90 dia 0', null],
  ])('reads the date of "%s"', (text, date) => {
    expect(read(text)).toMatchObject({ date, amount: 90, description: 'Luz' });
  });

  it.each<[string, string, string]>([
    // The nearest may be ahead or behind.
    ['2026-12-28', '3/1', '2027-01-03'],
    ['2027-03-01', 'ontem', '2027-02-28'],
    // A month without the day is passed over.
    ['2027-04-15', 'dia 31', '2027-03-31'],
    ['2027-02-10', 'dia 30', '2027-01-30'],
    ['2028-03-10', '29/02', '2028-02-29'],
    // As near both ways: the past.
    ['2027-04-16', 'dia 1', '2027-04-01'],
    ['2027-04-16', 'dia 1/5', '2027-05-01'],
  ])('on %s reads "%s" as %s', (now, text, date) => {
    expect(read(text, now).date).toBe(date);
  });

  it.each<[string, string | null, string]>([
    ['pizza 40 no nubank', 'nu', 'Pizza'],
    ['pizza 40 NUBANK', 'nu', 'Pizza'],
    ['pizza 40 pelo itau', 'itau', 'Pizza'],
    ['pizza 40 na carteira', 'wallet', 'Pizza'],
    ['pizza 40 no nubank cartao', 'nuc', 'Pizza'],
    ['carteira de couro 40 no itaú', 'itau', 'Carteira de couro'],
    ['pizza 40 na conta 99', '99', 'Pizza'],
    ['pizza 40 no inter', null, 'Pizza no inter'],
    ['pizza 40 no nubanco', null, 'Pizza no nubanco'],
  ])('reads the account of "%s"', (text, accountId, description) => {
    expect(read(text)).toMatchObject({ accountId, description, amount: 40 });
  });

  it.each<[string, string]>([
    ['+3000 pix', 'Pix'],
    ['pix + 3000', 'Pix'],
    ['pix +R$ 3000', 'Pix'],
    ['pix + R$ 3000', 'Pix'],
    ['Salário 3000', 'Salário'],
    ['recebi 3000 de João', 'Recebi de João'],
    ['reembolso 3000', 'Reembolso'],
  ])('reads "%s" as income', (text, description) => {
    expect(read(text)).toMatchObject({ type: 'INCOME', amount: 3000, description });
  });
});
