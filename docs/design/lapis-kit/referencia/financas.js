// Regras e dados fictícios que os protótipos de computador e de celular usam juntos.
// Valores em centavos, datas em AAAA-MM-DD e meses em AAAA-MM.
const Financas = (() => {
  const HOJE = '2026-12-27';
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

  // ---------------------------------------------------------------- datas
  const partes = (data) => data.split('-').map(Number);
  const dois = (n) => String(n).padStart(2, '0');
  const mesDe = (data) => data.slice(0, 7);
  const diasNoMes = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const maiuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

  function somaMes(mes, n) {
    const [ano, m] = partes(mes);
    const total = ano * 12 + (m - 1) + n;
    return `${Math.floor(total / 12)}-${dois((total % 12) + 1)}`;
  }
  // Dia 31 vira o último dia nos meses mais curtos.
  function diaNoMes(mes, dia) {
    const [ano, m] = partes(mes);
    return `${mes}-${dois(Math.min(dia, diasNoMes(ano, m)))}`;
  }
  const mesesEntre = (a, b) => (partes(b)[0] - partes(a)[0]) * 12 + partes(b)[1] - partes(a)[1];
  const somaMeses = (data, n) => diaNoMes(somaMes(mesDe(data), n), partes(data)[2]);
  const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const somaDias = (data, n) => new Date(Date.parse(data) + n * 864e5).toISOString().slice(0, 10);
  const dataCurta = (data) => `${data.slice(8)}/${data.slice(5, 7)}`;
  const dataCompleta = (data) => `${dataCurta(data)}/${data.slice(0, 4)}`;
  const nomeMes = (mes) => MESES[partes(mes)[1] - 1];
  const tituloMes = (mes) => `${maiuscula(nomeMes(mes))} ${partes(mes)[0]}`;
  const mesEAno = (mes) => `${nomeMes(mes)} de ${partes(mes)[0]}`;
  const diaDaSemana = (data) => DIAS[new Date(`${data}T12:00:00Z`).getUTCDay()];
  function quando(data) {
    const dias = diasEntre(HOJE, data);
    if (dias === 0) return 'hoje';
    if (dias === 1) return 'amanhã';
    if (dias === -1) return 'ontem';
    return `em ${dataCurta(data)}`;
  }
  // "Hoje, 27/12", "Ontem, 26/12" ou "Quinta, 24/12".
  function tituloDia(data) {
    const perto = Math.abs(diasEntre(HOJE, data)) <= 1;
    return `${maiuscula(perto ? quando(data) : diaDaSemana(data))}, ${dataCurta(data)}`;
  }
  // O dia diz quando o dinheiro mudou de mão; o mês do gasto, em qual orçamento ele conta. Só fica guardado quando os dois
  // diferem, como o aluguel de janeiro pago em 27/12. Vale também para receita.
  const mesDoGasto = (l) => l.mes ?? mesDe(l.data);
  function contarEm({ mes: _, ...l }, mes) { return mes === mesDe(l.data) ? l : { ...l, mes }; }
  // Aparece no mês em que conta e também no mês em que o dinheiro se mexeu.
  const apareceEm = (l, mes) => mesDoGasto(l) === mes || mesDe(l.data) === mes;
  // Para qual mês dá para levar este lançamento. Só há dúvida perto da virada, ou quando ele já foi trocado.
  function outroMes(l) {
    if (l.parcela || l.previsto || l.tipo === 'transferencia') return null;
    if (l.mes) return mesDe(l.data);
    return partes(l.data)[2] >= 25 ? somaMes(mesDe(l.data), 1) : null;
  }
  // Aceita "27", "27/12", "27/12/26", "hoje" e "ontem". Sem ano, vale a data mais perto do mês da planilha.
  function lerData(texto, mes) {
    const t = texto.trim().toLowerCase();
    if (t === 'hoje') return HOJE;
    if (t === 'ontem') return somaDias(HOJE, -1);
    const achou = t.match(/^(\d{1,2})(?:\/(\d{1,2})(?:\/(\d{2}|\d{4}))?)?$/);
    if (!achou) return null;
    const [ano, m] = partes(mes);
    const dia = Number(achou[1]);
    const mm = achou[2] ? Number(achou[2]) : m;
    const aaaa = achou[3] ? Number(achou[3].padStart(4, '20')) : ano + (mm - m > 6 ? -1 : m - mm > 6 ? 1 : 0);
    if (mm < 1 || mm > 12 || dia < 1 || dia > diasNoMes(aaaa, mm)) return null;
    return `${aaaa}-${dois(mm)}-${dois(dia)}`;
  }

  // ---------------------------------------------------------------- valores
  const numero = (centavos) => (Math.abs(centavos) / 100)
    .toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const reais = (centavos) => `${centavos < 0 ? '−' : ''}R$\u00a0${numero(centavos)}`;
  const comSinal = (centavos) => `${centavos < 0 ? '−' : ''}${numero(centavos)}`;
  // Aceita "87,40", "1.250", "12.5", "+300" (receita) e "1200 10x" (parcelado).
  function lerValor(texto) {
    let t = texto.trim().toLowerCase().replace('r$', '').trim();
    if (!t) return null;
    const receita = t.startsWith('+');
    t = t.replace(/^\+\s*/, '');
    const vezes = t.match(/\s(?:em\s+)?(\d{1,2})\s*x$/);
    if (vezes) t = t.slice(0, vezes.index).trim();
    const comPonto = /^\d+\.\d{1,2}$/.test(t);
    if (!comPonto && !/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(t)) return { erro: true };
    const centavos = Math.round(Number(comPonto ? t : t.replace(/\./g, '').replace(',', '.')) * 100);
    if (!centavos) return { erro: true };
    return { centavos, receita, vezes: vezes ? Number(vezes[1]) : null };
  }
  // Aceita "10", "10x" e "4/10", para quem já chega com a compra em andamento.
  function lerParcelas(texto) {
    const t = texto.trim().toLowerCase();
    if (!t || t === '1' || t === '1x' || t === 'à vista') return { k: 1, n: 1 };
    const achou = t.match(/^(?:(\d{1,2})\s*\/\s*)?(\d{1,2})\s*x?$/);
    if (!achou) return null;
    const k = Number(achou[1] ?? 1);
    const n = Number(achou[2]);
    return n >= 2 && n <= 48 && k >= 1 && k <= n ? { k, n } : null;
  }

  // ---------------------------------------------------------------- contas, cartões e categorias
  const CONTAS = [
    { id: 'itau', nome: 'Itaú', saldoInicial: 214370 },
    { id: 'nubank', nome: 'Nubank', saldoInicial: 48250 },
    { id: 'reserva', nome: 'Reserva', saldoInicial: 1240000 },
    { id: 'carteira', nome: 'Carteira', saldoInicial: 4000 },
  ];
  const CARTOES = [
    { id: 'cartao-nubank', nome: 'Cartão Nubank', fecha: 20, vence: 28, paga: 'itau' },
    { id: 'cartao-inter', nome: 'Cartão Inter', fecha: 2, vence: 10, paga: 'itau' },
  ];
  const CATEGORIAS = {
    gasto: ['Assinaturas', 'Casa', 'Compras', 'Contas da casa', 'Educação', 'Lazer', 'Mercado', 'Moradia',
      'Presentes', 'Restaurantes', 'Roupas', 'Saúde', 'Transporte', 'Viagem'],
    receita: ['Renda extra', 'Rendimentos', 'Salário', 'Outras receitas'],
  };
  // As 13 categorias que o cadastro já cria hoje, em português.
  const CATEGORIAS_PADRAO = {
    gasto: ['Alimentação', 'Compras', 'Contas da casa', 'Educação', 'Lazer', 'Moradia', 'Saúde', 'Transporte', 'Outros'],
    receita: ['Freelance', 'Investimentos', 'Salário', 'Outras receitas'],
  };
  const PERFIL = { nome: 'Marina Alves', email: 'marina@exemplo.com.br' };
  // Em ordem alfabética, com a genérica sempre no fim. Uma arquivada volta a ser usada.
  function comCategoria(categorias, tipo, nome) {
    if (categorias[tipo].includes(nome)) return categorias;
    const arquivadas = (categorias.arquivadas ?? []).filter((c) => c.nome !== nome || c.tipo !== tipo);
    const generica = (c) => /^Outr[ao]s\b/.test(c);
    const lista = [...categorias[tipo], nome].sort((a, b) => generica(a) - generica(b) || a.localeCompare(b, 'pt-BR'));
    return { ...categorias, [tipo]: lista, arquivadas };
  }

  // ---------------------------------------------------------------- fatura
  // A fatura é guardada pelo mês em que fecha: cada mês tem um fechamento só, então elas andam uma a uma, sem repetir nem pular.
  // O vencimento é o primeiro dia combinado depois de fechar. "ciclos" guarda os dias antigos das faturas que já passaram.
  const cicloDe = (cartao, mes) => cartao.ciclos?.filter((c) => c.desde <= mes).at(-1) ?? cartao;
  const fechamento = (cartao, mes) => diaNoMes(mes, cicloDe(cartao, mes).fecha);
  function vencimento(cartao, mes) {
    const { fecha, vence } = cicloDe(cartao, mes);
    return diaNoMes(vence > fecha ? mes : somaMes(mes, 1), vence);
  }
  // A fatura que recebe uma compra feita nesta data. No dia do fechamento, ela já vai para a próxima.
  const faturaDe = (cartao, data) => somaMes(mesDe(data), data >= fechamento(cartao, mesDe(data)) ? 1 : 0);
  // O nome é o do mês em que vence, como no banco. Se a vizinha vence no mesmo mês, o dia desfaz a dúvida.
  function nomeDaFatura(cartao, mes) {
    const vence = vencimento(cartao, mes);
    const igual = [-1, 1].some((n) => mesDe(vencimento(cartao, somaMes(mes, n))) === mesDe(vence));
    return `${nomeMes(mesDe(vence))}${igual ? ` que vence em ${dataCurta(vence)}` : ''}`;
  }
  // Parcela segue a fatura da primeira, uma fatura por vez. Calcular pela data de cada uma põe duas na mesma
  // quando o mês é curto. O desvio guarda a compra que a pessoa mudou de fatura.
  function faturaDoLancamento(cartao, l) {
    const { comeco, k } = l.parcela ?? {};
    const mes = comeco ? somaMes(faturaDe(cartao, comeco.data), k - comeco.k) : faturaDe(cartao, l.data);
    return somaMes(mes, l.desvio ?? 0);
  }
  const somar = (lista) => lista.reduce((soma, l) => soma + (l.tipo === 'estorno' ? -l.valor : l.valor), 0);
  function fatura(lancamentos, cartao, mes) {
    const compras = lancamentos.filter((l) => l.conta === cartao.id && !l.previsto && faturaDoLancamento(cartao, l) === mes);
    const total = somar(compras);
    const pago = somar(lancamentos.filter((l) => l.para === cartao.id && l.fatura === mes && !l.previsto));
    return {
      cartao, mes, compras, total, pago, nome: nomeDaFatura(cartao, mes), titulo: tituloMes(mesDe(vencimento(cartao, mes))),
      resto: total - pago,
      fecha: fechamento(cartao, mes),
      vence: vencimento(cartao, mes),
      fechada: fechamento(cartao, mes) <= HOJE,
      paga: pago > 0 && pago >= total,
      emParte: pago > 0 && pago < total,
    };
  }
  // A que está recebendo compras e todas as anteriores em que ainda falta pagar algo, por mais antigas que sejam.
  function faturasEmAberto(lancamentos, cartao) {
    const atual = faturaDe(cartao, HOJE);
    const meses = lancamentos.filter((l) => l.conta === cartao.id && !l.previsto).map((l) => faturaDoLancamento(cartao, l));
    return [...new Set([...meses, atual])].filter((mes) => mes <= atual).sort((a, b) => a.localeCompare(b))
      .map((mes) => fatura(lancamentos, cartao, mes))
      .filter((f) => f.mes === atual || f.resto > 0);
  }

  // Como está a fatura, em palavras.
  function descreverFatura(f, pagaCom) {
    const atual = f.mes === faturaDe(f.cartao, HOJE);
    const atrasada = f.vence < HOJE;
    const vence = `${atrasada ? 'venceu' : 'vence'} ${quando(f.vence)}`;
    const deve = f.fechada && f.resto > 0;
    const semNada = f.fechada && !f.compras.length;
    return {
      datas: `${f.fechada ? 'Fechou' : 'Fecha'} em ${dataCurta(f.fecha)}, ${atrasada ? 'venceu' : 'vence'} em ${dataCurta(f.vence)}`,
      resumo: f.fechada ? `${f.emParte ? 'Paga em parte' : 'Fechada'}, ${vence}` : `Aberta até ${dataCurta(f.fecha)}`,
      situacao: semNada ? 'Sem compras' : f.paga ? 'Paga' : f.fechada ? maiuscula(vence) : atual ? 'Aberta' : 'Já comprometido',
      valor: f.paga ? f.total : f.resto,
      alerta: !deve ? '' : atrasada ? 'atrasada' : diasEntre(HOJE, f.vence) <= 3 ? 'perto' : '',
      pago: f.emParte ? `É o que falta. Você pagou ${reais(f.pago)} de ${reais(f.total)}.` : f.paga && f.resto < 0 ? `Você pagou ${reais(-f.resto)} a mais que o total.` : '',
      explica: semNada ? 'Nenhuma compra entrou nesta fatura.'
        : f.paga ? 'O pagamento entrou como transferência. O gasto já tinha contado no dia de cada compra.'
          : f.fechada ? `Sai da conta ${pagaCom}. Pagar não conta como gasto de novo.`
            : atual ? 'Ainda recebe as compras feitas até o fechamento.' : 'Só as parcelas que já estão marcadas para esta fatura.',
    };
  }
  // Quem confirma depois do dia só está pondo o registro em dia, então vale a data prevista. Antes do dia, vale hoje.
  const diaDeConfirmar = (data) => (data < HOJE ? data : HOJE);
  // O pagamento é uma transferência da conta para o cartão, inteiro ou em parte. Se ele já estava previsto, só confirma.
  function pagarFatura(lancamentos, f, nova, valor = f.resto) {
    const previsto = lancamentos.find((l) => l.para === f.cartao.id && l.fatura === f.mes && l.previsto);
    if (previsto && valor >= f.resto) return confirmar(lancamentos, previsto.id, nova);
    return [...lancamentos, {
      ...nova, data: diaDeConfirmar(f.vence), desc: `Fatura do ${f.cartao.nome}`, valor, tipo: 'transferencia', categoria: 'Transferência',
      conta: f.cartao.paga, para: f.cartao.id, fatura: f.mes,
    }];
  }
  // O pagamento previsto acompanha o que falta na fatura, e some quando não falta mais nada.
  function acertarFaturas(lancamentos, cartoes) {
    return lancamentos.flatMap((l) => {
      const cartao = l.fatura && l.previsto && cartoes.find((c) => c.id === l.para);
      if (!cartao) return [l];
      const { resto } = fatura(lancamentos, cartao, l.fatura);
      return resto === l.valor ? [l] : resto > 0 ? [{ ...l, valor: resto }] : [];
    });
  }
  // O banco cobra na fatura seguinte o que não foi pago. Uma transferência do cartão para ele mesmo fecha uma e soma na outra.
  function levarRestante(lancamentos, f, nova) {
    const data = diaDeConfirmar(f.vence);
    const desvio = mesesEntre(faturaDe(f.cartao, data), somaMes(f.mes, 1));
    return [...lancamentos, {
      ...nova, data, desc: `Restante de ${f.nome}`, valor: f.resto, tipo: 'transferencia', categoria: 'Transferência',
      conta: f.cartao.id, para: f.cartao.id, fatura: f.mes, desvio,
    }];
  }
  // Muda a compra de fatura sem mudar o mês do gasto. As parcelas seguintes vão junto, como no banco.
  function moverDeFatura(lancamentos, l, passo) {
    return lancamentos.map((x) => (x.id === l.id || (l.parcela && x.parcela?.compra === l.parcela.compra && x.parcela.k > l.parcela.k)
      ? { ...x, desvio: (x.desvio ?? 0) + passo } : x));
  }
  function contarMudanca(l, cartao, depois) {
    const mes = faturaDoLancamento(cartao, depois.find((x) => x.id === l.id));
    const juntas = l.parcela && l.parcela.k < l.parcela.n ? ', e as parcelas seguintes acompanham' : '';
    return `${l.desc} foi para a fatura de ${nomeDaFatura(cartao, mes)}${juntas}. O gasto continua em ${nomeMes(mesDoGasto(l))}.`;
  }
  function problemaDoPagamento(texto, f) {
    const valor = lerValor(texto);
    if (!valor) return 'Escreva quanto você pagou.';
    if (valor.erro) return 'Não entendi o valor. Escreva como 1.250,00.';
    return valor.centavos > f.resto ? `Passa do que falta, que é ${reais(f.resto)}.` : '';
  }
  // Compara com o total do banco e procura a compra que explica a diferença, na fatura vizinha ou nesta.
  function conferir(lancamentos, f, doBanco) {
    const diferenca = doBanco - f.total;
    if (!diferenca) return { diferenca, suspeita: null };
    const onde = diferenca > 0 ? fatura(lancamentos, f.cartao, somaMes(f.mes, 1)) : f;
    const iguais = onde.compras.filter((l) => l.tipo === 'gasto' && l.valor === Math.abs(diferenca)).sort(porData);
    return { diferenca, suspeita: (diferenca > 0 ? iguais.at(-1) : iguais[0]) ?? null, passo: diferenca > 0 ? -1 : 1 };
  }

  // O resultado em palavras, com o que dá para fazer a respeito.
  function contarConferencia(lancamentos, f, doBanco) {
    const { diferenca, suspeita, passo } = conferir(lancamentos, f, doBanco);
    const falta = diferenca > 0;
    const [desta, seguinte] = [f.nome, nomeDaFatura(f.cartao, somaMes(f.mes, 1))];
    const compra = suspeita && `${suspeita.desc}, de ${dataCurta(suspeita.data)}, tem esse valor`;
    if (!diferenca) return { diferenca, resultado: 'Confere com o banco', explica: `O total é ${reais(doBanco)} nos dois.` };
    return {
      diferenca, suspeita, passo,
      resultado: `O banco cobra ${reais(Math.abs(diferenca))} a ${falta ? 'mais' : 'menos'}`,
      explica: suspeita ? `${compra} e ${falta ? `está na fatura de ${seguinte}` : `pode ter ficado para ${seguinte}`}.`
        : falta ? 'Deve ter alguma compra ou juros que ainda não foram anotados.' : 'Veja se alguma compra foi anotada duas vezes ou com o valor errado.',
      textoMover: suspeita ? (falta ? `Trazer para ${desta}` : `Mover para ${seguinte}`) : '',
      textoLancar: falta ? (suspeita ? 'Anotar outra' : 'Anotar o que falta') : '',
    };
  }

  // ---------------------------------------------------------------- totais
  const aconteceu = (l) => !l.previsto && l.data <= HOJE;
  function saldo(lancamentos, conta) {
    return lancamentos.filter(aconteceu).reduce((soma, l) => {
      if (l.tipo === 'transferencia') {
        return soma + (l.para === conta.id ? l.valor : 0) - (l.conta === conta.id ? l.valor : 0);
      }
      if (l.conta !== conta.id) return soma;
      return soma + (l.tipo === 'gasto' ? -l.valor : l.valor);
    }, conta.saldoInicial);
  }
  // Transferência e pagamento de fatura ficam fora. Estorno desconta do gasto.
  function resumo(lancamentos, mes) {
    const r = { entrou: 0, gastou: 0, previstos: 0 };
    lancamentos.filter((l) => mesDoGasto(l) === mes && l.tipo !== 'transferencia').forEach((l) => {
      if (l.tipo === 'receita') { if (aconteceu(l)) r.entrou += l.valor; return; }
      const valor = l.tipo === 'estorno' ? -l.valor : l.valor;
      if (aconteceu(l)) r.gastou += valor; else r.previstos += valor;
    });
    return { ...r, sobrou: r.entrou - r.gastou };
  }

  // O que ainda sai de cada conta, na ordem dos dias, até o fim do mês ou por 15 dias, o que for mais longe. Assim o aluguel
  // que vence antes do salário aparece ainda em dezembro. Compra no cartão só pesa quando a fatura vence.
  function aSair(lancamentos, contas, cartoes) {
    const fim = [diaNoMes(mesDe(HOJE), 31), somaDias(HOJE, 15)].sort((a, b) => a.localeCompare(b)).at(-1);
    const itens = projetar(lancamentos, mesDe(fim)).filter((l) => !l.pausado && !aconteceu(l) && l.data <= fim).flatMap((l) => {
      const sai = { conta: l.conta, valor: -l.valor, data: l.data, nome: l.fatura ? `fatura do ${cartoes.find((c) => c.id === l.para)?.nome}` : l.desc };
      if (l.tipo === 'transferencia') return [sai, { ...sai, conta: l.para, valor: l.valor }];
      return [l.tipo === 'gasto' ? sai : { ...sai, valor: l.valor }];
    });
    // Fatura que vence até lá e ainda não tem o pagamento previsto na lista.
    cartoes.forEach((c) => faturasEmAberto(lancamentos, c).forEach((f) => {
      if (f.resto > 0 && f.vence <= fim && !lancamentos.some((l) => l.para === c.id && l.fatura === f.mes && l.previsto)) itens.push({ conta: c.paga, valor: -f.resto, data: f.vence, nome: `fatura do ${c.nome}` });
    }));
    return contas.map((conta) => {
      const tem = saldo(lancamentos, conta);
      const daConta = itens.filter((i) => i.conta === conta.id).sort((a, b) => a.data.localeCompare(b.data) || a.valor - b.valor);
      const saidas = daConta.filter((i) => i.valor < 0).sort((a, b) => a.valor - b.valor);
      const somaDe = (lista) => lista.reduce((soma, i) => soma + i.valor, 0);
      // O saldo dia a dia. "dia" é o primeiro em que o dinheiro não dá, e "volta", o que cobre o buraco, se algum cobrir.
      const caminho = daConta.reduce((r, i) => {
        const resta = r.resta + i.valor;
        return { resta, menor: Math.min(resta, r.menor), dia: r.dia ?? (resta < 0 ? i.data : null), volta: resta < 0 ? null : r.resta < 0 ? i.data : r.volta };
      }, { resta: tem, menor: tem, dia: tem < 0 ? HOJE : null, volta: null });
      return {
        conta, fim, tem, sai: -somaDe(saidas), entra: somaDe(daConta) - somaDe(saidas), resta: caminho.resta,
        falta: caminho.menor < 0 ? -caminho.menor : 0, dia: caminho.dia < HOJE ? HOJE : caminho.dia, volta: caminho.volta,
        nomes: saidas.map((i) => i.nome),
      };
    }).filter((c) => c.sai).sort((a, b) => b.falta - a.falta || b.sai - a.sai);
  }
  // A resposta para "meu saldo cobre o que vence?", uma frase por conta.
  function contarSaidas(contas, comNomes) {
    return contas.map(({ conta, fim, tem, sai, entra, resta, falta, dia, volta, nomes }) => {
      // Duas faturas do mesmo cartão viram "2 faturas do Cartão Nubank".
      const unicos = [...new Set(nomes)].map((nome) => {
        const vezes = nomes.filter((n) => n === nome).length;
        return vezes === 1 ? nome : nome.startsWith('fatura do ') ? `${vezes} ${nome.replace('fatura', 'faturas')}` : `${vezes} de ${nome}`;
      });
      const lista = unicos.length > 3 ? [...unicos.slice(0, 2), `mais ${unicos.length - 2}`] : unicos;
      const quais = comNomes ? ` (${lista.length > 1 ? `${lista.slice(0, -1).join(', ')} e ${lista.at(-1)}` : lista[0]})` : '';
      const entram = entra ? `, entram ${reais(entra)}` : '';
      const antes = `${conta.nome} tem ${reais(tem)}. Até ${dataCurta(fim)} saem ${reais(sai)}${quais}${entram}`;
      if (!falta) return { texto: `${antes} e restam ${reais(resta)}.`, alerta: '' };
      const comeca = dia === HOJE ? 'hoje' : dataCurta(dia);
      const quando = !volta ? (dia === HOJE ? 'já hoje' : `a partir de ${comeca}`) : volta <= dia ? `em ${comeca}` : `de ${comeca} a ${dataCurta(volta)}`;
      return { texto: `${antes}.`, alerta: `Faltam ${reais(falta)} ${quando}.` };
    });
  }

  // Até duas contas, mais as que não cobrem. As outras viram uma frase só, para a linha continuar discreta.
  function cobertura(lancamentos, contas, cartoes, comNomes) {
    const saindo = aSair(lancamentos, contas, cartoes);
    const mostra = saindo.filter((c, i) => c.falta || i < 2);
    const resto = saindo.length - mostra.length;
    const frases = contarSaidas(mostra, comNomes);
    if (resto) frases.push({ texto: `${resto === 1 ? 'Outra conta também cobre' : `Outras ${resto} contas também cobrem`} o que falta sair.`, alerta: '' });
    return frases.length ? frases : null;
  }

  // ---------------------------------------------------------------- o que se repete
  // Cada recorrente é uma série de lançamentos com sempre um previsto à frente. Ele guarda o valor e o dia que valem daqui para a frente.
  const serieDe = (l) => l.serie ?? `${l.desc}|${l.conta}`;
  const mesmaSerie = (l) => (x) => x.id !== l.id && x.repete && serieDe(x) === serieDe(l);
  const diaDeSempre = (l) => l.dia ?? partes(l.data)[2];
  function recorrentes(lancamentos) {
    const series = new Map();
    lancamentos.filter((l) => l.repete).sort((a, b) => mesDoGasto(a).localeCompare(mesDoGasto(b))).forEach((l) => series.set(serieDe(l), l));
    return [...series].map(([serie, modelo]) => ({ serie, modelo, dia: diaDeSempre(modelo), pausado: Boolean(modelo.pausado) })).sort((a, b) => a.dia - b.dia);
  }
  // Os lançamentos com o que se repete já calculado para um mês futuro. As linhas projetadas só existem na conta e na tela.
  function projetar(lancamentos, mes) {
    const valendo = lancamentos.filter((l) => !l.pausado);
    if (mes <= mesDe(HOJE)) return valendo;
    const projetados = recorrentes(lancamentos).filter(({ modelo, pausado }) => !pausado && mesDoGasto(modelo) < mes).map(({ serie, modelo, dia }) => {
      const { mes: _, ...igual } = modelo;
      return { ...igual, id: `${serie}@${mes}`, data: diaNoMes(mes, dia), previsto: true, projetado: true, nota: '' };
    });
    return [...valendo, ...projetados];
  }
  // Muda o que ainda não aconteceu. O que já foi confirmado fica como está.
  function mudarRecorrente(lancamentos, serie, { valor, dia }) {
    return lancamentos.map((l) => {
      if (!l.repete || !l.previsto || serieDe(l) !== serie) return l;
      if (valor) return { ...l, valor };
      const data = diaNoMes(mesDoGasto(l), dia);
      return data < HOJE && l.data >= HOJE ? { ...l, dia } : { ...l, dia, data };
    });
  }
  function pausar(lancamentos, serie, sim) {
    let { modelo } = recorrentes(lancamentos).find((r) => r.serie === serie);
    let lista = lancamentos;
    while (!modelo.previsto || modelo.data <= HOJE) {
      lista = preverProximo(lista, modelo, { ordem: modelo.ordem });
      modelo = lista.at(-1);
    }
    return lista.map((l) => (l.repete && l.previsto && serieDe(l) === serie && l.data > HOJE ? { ...l, pausado: sim } : l));
  }

  // ---------------------------------------------------------------- orçamento
  // planos guarda só o que a pessoa escreveu, em { mês: { categoria: centavos } }. Um mês sem valor próprio repete o anterior,
  // e null quer dizer que a categoria ficou sem plano dali em diante.
  function planejado(planos, mes, categoria) {
    const de = Object.keys(planos).filter((m) => m <= mes && categoria in planos[m]).sort((a, b) => a.localeCompare(b)).at(-1);
    return de ? planos[de][categoria] : null;
  }
  const proximoPlano = (planos, mes, categoria) => Object.keys(planos).filter((m) => m > mes && categoria in planos[m]).sort((a, b) => a.localeCompare(b))[0];
  // Do mês atual em diante, o valor vale até o próximo que a pessoa escreveu. Em um mês que já passou, muda só ele.
  // "soNele" faz o mesmo com um mês atual ou futuro, para IPVA, férias e o que não se repete.
  function planejar(planos, mes, categoria, valor, soNele = mes < mesDe(HOJE)) {
    const seguinte = somaMes(mes, 1);
    const novos = { ...planos, [mes]: { ...planos[mes], [categoria]: valor } };
    if (!soNele || categoria in (planos[seguinte] ?? {})) return novos;
    return { ...novos, [seguinte]: { ...planos[seguinte], [categoria]: planejado(planos, seguinte, categoria) } };
  }
  function contarPlano(planos, mes, categoria, valor) {
    const proximo = proximoPlano(planos, mes, categoria);
    const ultimo = proximo && somaMes(proximo, -1);
    if (mes < mesDe(HOJE) || ultimo === mes) {
      const depois = planejado(planos, somaMes(mes, 1), categoria);
      const volta = mes < mesDe(HOJE) ? '' : ` Em ${nomeMes(somaMes(mes, 1))}, ${depois === null ? 'sem plano' : reais(depois)}.`;
      return `${categoria}: ${valor === null ? 'sem plano' : reais(valor)} só em ${nomeMes(mes)}.${volta}`;
    }
    const vale = ultimo ? `de ${nomeMes(mes)} a ${nomeMes(ultimo)}` : `de ${nomeMes(mes)} em diante`;
    return valor === null ? `${categoria} fica sem plano ${vale}.` : `${categoria}: ${reais(valor)} por mês, ${vale}.`;
  }
  // Em branco ou zero tira o plano da categoria.
  function lerPlano(texto) {
    const t = texto.replace(/r\$/i, '').trim();
    if (/^0*([.,]0*)?$/.test(t)) return { valor: null };
    const lido = lerValor(t);
    return lido.erro || lido.receita || lido.vezes ? { erro: 'Não entendi o valor. Escreva como 1.250,00.' } : { valor: lido.centavos };
  }
  // O gasto médio nos últimos meses já encerrados, até três. É só sugestão: nada entra no plano sem a pessoa aceitar.
  function costume(lancamentos, mes, categoria) {
    const atual = mesDe(HOJE);
    const limite = mes < atual ? mes : atual;
    const meses = [-3, -2, -1].map((n) => somaMes(limite, n)).filter((m) => lancamentos.some((l) => mesDoGasto(l) === m && l.tipo !== 'transferencia'));
    const daCategoria = lancamentos.filter((l) => l.categoria === categoria);
    const valor = Math.round(meses.reduce((soma, m) => soma + resumo(daCategoria, m).gastou, 0) / (meses.length || 1));
    if (valor <= 0) return null;
    return { valor, texto: `${meses.length === 1 ? `Em ${nomeMes(meses[0])} foram` : `A média de ${nomeMes(meses[0])} a ${nomeMes(meses.at(-1))} é`} ${reais(valor)}.` };
  }
  // Cada valor conta em uma coluna só: gasto é o que já aconteceu; comprometido, o previsto e o que tem data futura, como as parcelas.
  function orcamento(todos, planos, categorias, mes) {
    const lancamentos = projetar(todos, mes);
    const doMes = lancamentos.filter((l) => mesDoGasto(l) === mes && ['gasto', 'estorno'].includes(l.tipo));
    const planejadas = Object.values(planos).flatMap(Object.keys).filter((c) => planejado(planos, mes, c) !== null);
    const nomes = [...new Set([...categorias, ...planejadas, ...doMes.map((l) => l.categoria)])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const linhas = nomes.map((categoria) => {
      const daCategoria = doMes.filter((l) => l.categoria === categoria);
      const { gastou: gasto, previstos: comprometido } = resumo(daCategoria, mes);
      const plano = planejado(planos, mes, categoria);
      return { categoria, planejado: plano, gasto, comprometido, disponivel: plano === null ? null : plano - gasto - comprometido, quantos: daCategoria.length };
    });
    const juntar = (lista) => {
      const t = { planejado: 0, gasto: 0, comprometido: 0 };
      lista.forEach((o) => Object.keys(t).forEach((coluna) => { t[coluna] += o[coluna] ?? 0; }));
      return { ...t, disponivel: t.planejado - t.gasto - t.comprometido };
    };
    const grupo = (lista) => ({ linhas: lista, soma: juntar(lista) });
    const receita = lancamentos.filter((l) => mesDoGasto(l) === mes && l.tipo === 'receita').reduce((soma, l) => soma + l.valor, 0);
    const total = juntar(linhas);
    return {
      comPlano: grupo(linhas.filter((o) => o.planejado !== null)),
      semPlano: grupo(linhas.filter((o) => o.planejado === null && o.quantos)),
      outras: grupo(linhas.filter((o) => o.planejado === null && !o.quantos)),
      total, receita, livre: receita - total.planejado,
    };
  }

  // ---------------------------------------------------------------- lançar
  const semAcento = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const porData = (a, b) => b.data.localeCompare(a.data) || b.ordem - a.ordem;
  // Último lançamento cuja descrição começa pelo que foi digitado.
  function sugerir(lancamentos, texto, tipo) {
    const t = semAcento(texto.trimStart());
    if (t.length < 2) return null;
    return lancamentos
      .filter((l) => !l.previsto && !l.fatura && l.data <= HOJE && semAcento(l.desc).startsWith(t)
        && (tipo ? l.tipo === tipo : l.tipo !== 'estorno'))
      .sort(porData)[0] ?? null;
  }
  // Descrições que mais se repetem, para escolher com um toque. Com texto, só as que começam por ele.
  function frequentes(lancamentos, tipo, texto, quantas) {
    const t = semAcento(texto.trim());
    const grupos = new Map();
    lancamentos
      .filter((l) => l.tipo === tipo && aconteceu(l) && !l.fatura && (t ? semAcento(l.desc).startsWith(t) : !l.parcela && !l.repete))
      .sort(porData)
      .forEach((l) => {
        const grupo = grupos.get(l.desc) ?? { ultimo: l, vezes: 0 };
        grupos.set(l.desc, { ...grupo, vezes: grupo.vezes + 1 });
      });
    return [...grupos.values()].sort((a, b) => b.vezes - a.vezes).slice(0, quantas).map((g) => g.ultimo);
  }
  // Uma linha por parcela, da atual até a última. O centavo que sobra da divisão fica na primeira.
  function parcelar(base, { k, n }, valor, porParcela) {
    if (n === 1) return [{ ...base, valor }];
    const total = porParcela ? valor * n : valor;
    const cada = Math.floor(total / n);
    return Array.from({ length: n - k + 1 }, (_, i) => ({
      ...base,
      id: `${base.id}-${k + i}`,
      data: somaMeses(base.data, i),
      valor: cada + (k + i === 1 ? total - cada * n : 0),
      parcela: { k: k + i, n, total, compra: base.id, comeco: { k, data: base.data } },
    }));
  }

  // A conta usada por último naquele tipo de lançamento. Compra parcelada quase sempre é no cartão.
  function contaDeCostume(lancamentos, contas, cartoes, tipo, soCartao = false) {
    const ultimo = lancamentos
      .filter((l) => l.tipo === tipo && aconteceu(l) && (!soCartao || cartoes.some((c) => c.id === l.conta)))
      .sort(porData)[0];
    const primeira = (soCartao || !contas.length ? cartoes : contas)[0];
    return [...contas, ...cartoes].find((c) => c.id === ultimo?.conta)?.nome ?? primeira?.nome ?? '';
  }
  // O que foi digitado, já entendido. "1200 10x" no valor vale o mesmo que 10 no campo de parcelas.
  function lerLancamento(novo, mes) {
    const valor = lerValor(novo.valor);
    const parcelas = lerParcelas(valor?.vezes ? `${valor.vezes}` : novo.parcelas);
    return { valor, parcelas, porParcela: novo.porParcela ?? Boolean(parcelas && parcelas.k > 1), data: lerData(novo.data, mes) };
  }
  // Um texto para cada campo com problema. A tela leva a pessoa ao primeiro deles.
  function problemas(novo, { valor, parcelas, data }, conta, para) {
    const transferencia = novo.tipo === 'transferencia';
    return Object.fromEntries([
      ['desc', !novo.desc.trim() && 'Escreva o que foi.'],
      ['valor', !valor ? 'Falta o valor.' : valor.erro && 'Não entendi o valor. Escreva como 1.250,00.'],
      ['data', !data && 'Essa data não existe. Escreva dia e mês, como 27/12.'],
      ['categoria', !transferencia && !novo.categoria && 'Falta escolher a categoria.'],
      ['conta', !conta && (transferencia ? 'Falta dizer de onde sai o dinheiro.' : 'Falta a conta ou o cartão.')],
      ['para', transferencia && (!para || para === conta) && 'Escolha para onde o dinheiro vai, em uma conta diferente.'],
      ['parcelas', !parcelas && 'Escreva 10 para dividir em 10x, ou 4/10 se a compra já está na quarta parcela.'],
    ].filter(([, texto]) => texto));
  }
  const primeiraVez = (novo) => `Primeira vez de ${novo.desc.trim()}. Escolha a categoria, e na próxima ela já vem preenchida.`;
  function montar(novo, { valor, parcelas, porParcela, data }, { id, ordem, conta, para }) {
    const transferencia = novo.tipo === 'transferencia';
    return parcelar({
      id, ordem, data, desc: novo.desc.trim(), tipo: novo.tipo, conta,
      categoria: transferencia ? 'Transferência' : novo.categoria, ...(transferencia ? { para } : {}),
    }, parcelas, valor.centavos, porParcela);
  }
  // O que vai acontecer com o lançamento, dito antes de salvar.
  function efeito(novo, { valor, parcelas, porParcela, data }, cartao) {
    if (novo.tipo === 'transferencia') {
      return { texto: novo.conta && novo.para ? `De ${novo.conta} para ${novo.para}. Não conta como gasto nem como receita.`
        : 'Dinheiro que muda de lugar, como Pix entre as suas contas. Não conta como gasto.' };
    }
    if (parcelas?.n > 1 && valor && !valor.erro && data) {
      const linhas = parcelar({ id: '', data }, parcelas, valor.centavos, porParcela);
      const cada = reais(linhas.at(-1).valor);
      const ate = mesEAno(mesDe(linhas.at(-1).data));
      const antes = parcelas.k - 1;
      const primeira = cartao ? ` A primeira vence em ${dataCurta(vencimento(cartao, faturaDe(cartao, data)))}.` : '';
      return {
        texto: antes ? `${cada} por mês, da ${parcelas.k}/${parcelas.n} até ${ate}. ${antes === 1 ? 'A anterior não é criada' : `As ${antes} anteriores não são criadas`}.`
          : `${parcelas.n}x de ${cada}, até ${ate}. Cada mês recebe só a sua parcela.${primeira}`,
        trocar: porParcela ? 'Digitei o valor total' : 'Digitei o valor da parcela',
      };
    }
    if (novo.tipo === 'receita') return { texto: novo.conta ? `Entra na conta ${novo.conta} como receita.` : 'Escolha em qual conta o dinheiro entrou.' };
    if (!cartao || !data) return null;
    const mes = somaMes(faturaDe(cartao, data), novo.desvio ?? 0);
    const qual = `a fatura que ${fechamento(cartao, mes) <= HOJE ? 'já fechou e ' : ''}vence em ${dataCurta(vencimento(cartao, mes))}`;
    return { texto: novo.tipo === 'estorno' ? `Diminui ${qual}.` : `Entra n${qual}.` };
  }

  // A frase que confirma o que acabou de ser salvo.
  function contarLancado([primeira, ...outras], mes) {
    const cada = reais((outras.at(-1) ?? primeira).valor);
    const onde = mesDe(primeira.data) === mes ? '' : ` em ${mesEAno(mesDe(primeira.data))}`;
    return `Anotado${onde}: ${primeira.desc}, ${outras.length ? `${outras.length + 1} parcelas de ${cada}` : cada}.`;
  }

  // ---------------------------------------------------------------- corrigir
  // Categoria, descrição e conta valem para a compra inteira; valor, só para a parcela.
  // A data da primeira é a data da compra e leva as outras junto; a das seguintes muda só aquela.
  function corrigir(lancamentos, ids, mudanca) {
    const mudaData = (l) => 'data' in mudanca && l.data !== mudanca.data;
    const alvos = lancamentos.filter((l) => l.parcela && ids.includes(l.id));
    const daCompra = 'valor' in mudanca || 'data' in mudanca ? [] : alvos.map((l) => l.parcela.compra);
    const recomeca = alvos.filter((l) => l.parcela.k === l.parcela.comeco.k && mudaData(l)).map((l) => l.parcela.compra);
    const presa = (l) => l.tipo === 'transferencia' && ('categoria' in mudanca || 'conta' in mudanca);
    return lancamentos.map((l) => {
      const p = l.parcela;
      if (presa(l) || !(ids.includes(l.id) || daCompra.includes(p?.compra) || recomeca.includes(p?.compra))) return l;
      const nova = ids.includes(l.id) || daCompra.includes(p?.compra) ? { ...l, ...mudanca } : { ...l };
      if (recomeca.includes(p?.compra)) {
        nova.data = somaMeses(mudanca.data, p.k - p.comeco.k);
        nova.parcela = { ...p, comeco: { ...p.comeco, data: mudanca.data } };
      }
      const outraFatura = nova.conta !== l.conta || (nova.data !== l.data && (!p || recomeca.includes(p.compra)));
      return outraFatura && l.desvio ? { ...nova, desvio: 0 } : nova;
    });
  }
  // Confirmar o que se repete já deixa o mês seguinte previsto, no dia de sempre. Confirmar antes da hora não muda o mês em que o gasto conta.
  function confirmar(lancamentos, id, { ordem, ...nova }) {
    const l = lancamentos.find((x) => x.id === id);
    const feito = { ...l, previsto: false, data: diaDeConfirmar(l.data), ordem, ...(l.repete ? { dia: diaDeSempre(l) } : {}) };
    const lista = lancamentos.map((x) => (x.id !== id ? x : l.tipo === 'transferencia' ? feito : contarEm(feito, mesDoGasto(l))));
    return l.repete ? preverProximo(lista, l, { ...nova, ordem }) : lista;
  }
  function contarConfirmado(antes, depois, id) {
    const l = antes.find((x) => x.id === id);
    const criado = depois.length > antes.length ? depois.at(-1) : null;
    const dia = l.data < HOJE ? `na data prevista, ${dataCurta(l.data)}` : 'com a data de hoje';
    const conta = mesDoGasto(depois.find((x) => x.id === id));
    const onde = l.tipo !== 'transferencia' && conta !== mesDe(diaDeConfirmar(l.data)) ? ` Conta no orçamento de ${nomeMes(conta)}.` : '';
    return `${l.desc}, ${reais(l.valor)}, confirmado ${dia}.${onde}${criado ? ` O próximo já está previsto para ${dataCurta(criado.data)}.` : ''}`;
  }
  // Excluir uma parcela leva junto as seguintes da mesma compra.
  function excluir(lancamentos, ids) {
    const parcelas = lancamentos.filter((l) => l.parcela && ids.includes(l.id)).map((l) => l.parcela);
    const lista = lancamentos.filter((l) => !ids.includes(l.id)
      && !parcelas.some((p) => p.compra === l.parcela?.compra && l.parcela.k > p.k));
    // Tirar um previsto que se repete pula só aquele mês. O seguinte continua à frente.
    return lancamentos.filter((l) => ids.includes(l.id) && l.repete && l.previsto).sort((a, b) => b.data.localeCompare(a.data))
      .reduce((resto, l) => preverProximo(resto, l, { ordem: l.ordem }), lista);
  }

  function contarExcluido(antes, depois, ids) {
    const [um] = antes.filter((l) => ids.includes(l.id));
    if (ids.length > 1) return `${ids.length} lançamentos excluídos.`;
    if (um.repete && um.previsto) return `${um.desc} não entra em ${nomeMes(mesDoGasto(um))}. Nos outros meses continua.`;
    return antes.length - depois.length > 1 ? `${um.desc} excluída da parcela ${um.parcela.k} em diante.` : `${um.desc} excluído.`;
  }
  // O dia fica guardado: quem repete no dia 31 passa por 28/02 e volta para 31/03.
  function preverProximo(lancamentos, l, nova) {
    const mes = somaMes(mesDoGasto(l), 1);
    if (lancamentos.filter(mesmaSerie(l)).some((x) => mesDoGasto(x) >= mes)) return lancamentos;
    const dia = diaDeSempre(l);
    const { mes: _, ...igual } = l;
    return [...lancamentos, { ...igual, nota: '', id: `${serieDe(l)}-${mes}`, ...nova, data: diaNoMes(mes, dia), dia, repete: true, previsto: true }];
  }
  // Ligar a repetição já deixa o próximo mês previsto. Desligar tira o que ainda não foi confirmado.
  function repetir(lancamentos, l, ligar, nova) {
    if (ligar) {
      const serie = l.serie ?? l.id;
      return preverProximo(lancamentos.map((x) => (x.id === l.id ? { ...x, repete: true, serie } : x)), { ...l, serie }, nova);
    }
    const daSerie = mesmaSerie(l);
    return lancamentos.filter((x) => !(daSerie(x) && x.previsto && x.data > l.data)).map((x) => (x.id === l.id || daSerie(x) ? { ...x, repete: false } : x));
  }

  // ---------------------------------------------------------------- ajustes
  // Tudo o que se corrige em Ajustes passa por aqui. A chave diz o quê, qual campo e de quem: "cartao:fecha:cartao-nubank".
  // Volta o erro ou o que muda, com a frase que conta o efeito.
  const lerChave = (chave) => { const [tipo, campo, ...id] = chave.split(':'); return { tipo, campo, id: id.join(':') }; };
  const lerDia = (texto) => (/^\d{1,2}$/.test(texto.trim()) && Number(texto) >= 1 && Number(texto) <= 31 ? Number(texto) : null);
  // Aceita zero e saldo negativo, como o de quem usa o cheque especial.
  function lerSaldo(texto) {
    const t = texto.replace(/r\$/i, '').trim();
    const menos = /^[-−]/.test(t);
    const valor = t.replace(/^[-−]\s*/, '');
    if (/^0*([.,]0*)?$/.test(valor)) return { centavos: 0 };
    const lido = lerValor(valor);
    return lido.erro || lido.receita || lido.vezes ? { erro: true } : { centavos: menos ? -lido.centavos : lido.centavos };
  }
  const nomeRepetido = (nomes, nome, atual) => nomes.some((n) => n !== atual && semAcento(n) === semAcento(nome));
  // Os dias novos valem da fatura aberta em diante. Se o novo fechamento já passou neste mês, a aberta fecha no dia antigo
  // e só as seguintes mudam, porque uma fatura não pode fechar no passado.
  function trocarCiclo(cartao, dias) {
    const desde = faturaDe(cartao, HOJE);
    const { fecha, vence } = { ...cartao, ...dias };
    const antes = (cartao.ciclos ?? [{ desde: '0000-00', fecha: cartao.fecha, vence: cartao.vence }]).filter((c) => c.desde < desde);
    const cabe = diaNoMes(desde, fecha) > HOJE;
    const ciclos = [...antes, { desde, fecha: cabe ? fecha : cicloDe(cartao, desde).fecha, vence }, ...(cabe ? [] : [{ desde: somaMes(desde, 1), fecha, vence }])];
    return { ...cartao, fecha, vence, ciclos };
  }
  function contarCiclo(cartao) {
    const aberta = faturaDe(cartao, HOJE);
    const datas = (mes) => `fecha em ${dataCurta(fechamento(cartao, mes))} e vence em ${dataCurta(vencimento(cartao, mes))}`;
    const muda = cicloDe(cartao, somaMes(aberta, 1)) !== cicloDe(cartao, aberta);
    return `A fatura aberta ${datas(aberta)}.${muda ? ` A seguinte ${datas(somaMes(aberta, 1))}.` : ''}`;
  }
  // O que os dias digitados vão mudar, antes de salvar. Vazio enquanto não der para calcular.
  function preverCiclo(cartao, textos) {
    const dias = { fecha: lerDia(textos.fecha ?? `${cartao.fecha}`), vence: lerDia(textos.vence ?? `${cartao.vence}`) };
    if (!dias.fecha || !dias.vence || dias.fecha === dias.vence) return '';
    return contarCiclo(dias.fecha === cartao.fecha && dias.vence === cartao.vence ? cartao : trocarCiclo(cartao, dias));
  }
  function ajustar(estado, chave, digitado) {
    const { contas, cartoes, categorias, planos, lancamentos, perfil } = estado;
    const { tipo, campo, id } = lerChave(chave);
    const texto = digitado.trim();
    if (tipo === 'nova') {
      if (!texto) return { igual: true };
      if (nomeRepetido(categorias[campo], texto)) return { erro: 'Já existe uma categoria com esse nome.' };
      const volta = (categorias.arquivadas ?? []).find((c) => c.tipo === campo && semAcento(c.nome) === semAcento(texto));
      return { muda: { categorias: comCategoria(categorias, campo, volta?.nome ?? texto) }, texto: volta ? `${volta.nome} voltou para a lista.` : `${texto} criada.` };
    }
    if (tipo === 'categoria') {
      if (texto === id) return { igual: true };
      if (!texto) return { erro: 'A categoria precisa de um nome.' };
      if (nomeRepetido([...categorias[campo], ...(categorias.arquivadas ?? []).filter((c) => c.tipo === campo).map((c) => c.nome)], texto, id)) return { erro: 'Já existe uma categoria com esse nome.' };
      const doTipo = (l) => l.categoria === id && (l.tipo === 'receita') === (campo === 'receita');
      const trocarPlano = (plano) => Object.fromEntries(Object.entries(plano).map(([c, v]) => [c === id ? texto : c, v]));
      return {
        muda: {
          categorias: comCategoria({ ...categorias, [campo]: categorias[campo].filter((c) => c !== id) }, campo, texto),
          lancamentos: lancamentos.map((l) => (doTipo(l) ? { ...l, categoria: texto } : l)),
          ...(campo === 'gasto' ? { planos: Object.fromEntries(Object.entries(planos).map(([mes, plano]) => [mes, trocarPlano(plano)])) } : {}),
        },
        texto: `${id} agora se chama ${texto}, também nos lançamentos e no orçamento.`,
      };
    }
    if (tipo === 'recorrente') {
      const { modelo, dia: atual } = recorrentes(lancamentos).find((r) => r.serie === id);
      if (campo === 'valor') {
        const valor = lerValor(texto);
        if (!valor || valor.erro || valor.receita || valor.vezes) return { erro: 'Não entendi o valor. Escreva como 1.250,00.' };
        if (valor.centavos === modelo.valor) return { igual: true };
        return { muda: { lancamentos: mudarRecorrente(lancamentos, id, { valor: valor.centavos }) }, texto: `${modelo.desc} passa a ${reais(valor.centavos)} nos próximos. O que você já confirmou não muda.` };
      }
      const dia = lerDia(texto);
      if (!dia) return { erro: 'Escreva um dia de 1 a 31.' };
      if (dia === atual) return { igual: true };
      return { muda: { lancamentos: mudarRecorrente(lancamentos, id, { dia }) }, texto: `${modelo.desc} passa para o dia ${dia}.${dia > 28 ? ' Em mês mais curto, vale o último dia.' : ''}` };
    }
    if (tipo === 'perfil') {
      if (texto === perfil[campo]) return { igual: true };
      if (!texto) return { erro: 'Escreva o seu nome.' };
      return { muda: { perfil: { ...perfil, nome: texto } }, texto: 'Nome salvo.' };
    }
    const lista = tipo === 'conta' ? contas : cartoes;
    const item = lista.find((c) => c.id === id);
    const trocar = (novo) => ({ [tipo === 'conta' ? 'contas' : 'cartoes']: lista.map((c) => (c.id === id ? novo : c)) });
    if (campo === 'nome') {
      if (texto === item.nome) return { igual: true };
      if (!texto) return { erro: tipo === 'conta' ? 'A conta precisa de um nome.' : 'O cartão precisa de um nome.' };
      if (nomeRepetido([...contas, ...cartoes].map((c) => c.nome), texto, item.nome)) return { erro: 'Já existe uma conta ou cartão com esse nome.' };
      const daFatura = (l) => l.para === id && l.fatura && l.desc === `Fatura do ${item.nome}`;
      return { muda: { ...trocar({ ...item, nome: texto }), ...(tipo === 'cartao' ? { lancamentos: lancamentos.map((l) => (daFatura(l) ? { ...l, desc: `Fatura do ${texto}` } : l)) } : {}) }, texto: `${item.nome} agora se chama ${texto}.` };
    }
    if (campo === 'saldo') {
      const lido = lerSaldo(texto);
      if (lido.erro) return { erro: 'Não entendi o saldo. Escreva como 1.250,00.' };
      const diferenca = lido.centavos - saldo(lancamentos, item);
      if (!diferenca) return { igual: true };
      return { muda: trocar({ ...item, saldoInicial: item.saldoInicial + diferenca }), texto: `Saldo de ${item.nome} acertado para ${reais(lido.centavos)}. Não entra como gasto nem como receita.` };
    }
    if (campo === 'paga') {
      if (texto === item.paga) return { igual: true };
      return {
        muda: { ...trocar({ ...item, paga: texto }), lancamentos: lancamentos.map((l) => (l.para === id && l.fatura && l.previsto ? { ...l, conta: texto } : l)) },
        texto: `As próximas faturas do ${item.nome} saem da conta ${contas.find((c) => c.id === texto).nome}.`,
      };
    }
    const dia = lerDia(texto);
    if (!dia) return { erro: 'Escreva um dia de 1 a 31.' };
    if (dia === item[campo]) return { igual: true };
    if (dia === item[campo === 'fecha' ? 'vence' : 'fecha']) return { erro: 'O fechamento e o vencimento precisam ser em dias diferentes.' };
    const novo = trocarCiclo(item, { [campo]: dia });
    const desde = faturaDe(item, HOJE);
    return {
      muda: { ...trocar(novo), lancamentos: lancamentos.map((l) => (l.para === id && l.previsto && l.fatura >= desde ? { ...l, data: vencimento(novo, l.fatura) } : l)) },
      texto: `${item.nome} salvo. ${contarCiclo(novo)}`,
    };
  }
  // Arquivar tira das listas e guarda o histórico. Conta e cartão só saem quando não falta nada neles.
  function arquivar(estado, chave, sim) {
    const { contas, cartoes, categorias, planos, lancamentos } = estado;
    const { tipo, campo, id } = lerChave(chave);
    if (tipo === 'categoria') {
      if (!sim) return { muda: { categorias: comCategoria(categorias, campo, id) }, texto: `${id} voltou para a lista.` };
      const seguinte = somaMes(mesDe(HOJE), 1);
      const doMes = campo === 'gasto' && planejado(planos, seguinte, id) !== null;
      const semDepois = Object.fromEntries(Object.entries(planos).map(([mes, plano]) => [mes, mes > seguinte ? Object.fromEntries(Object.entries(plano).filter(([c]) => c !== id)) : plano]));
      return {
        muda: {
          categorias: { ...categorias, [campo]: categorias[campo].filter((c) => c !== id), arquivadas: [...(categorias.arquivadas ?? []), { tipo: campo, nome: id }] },
          ...(doMes ? { planos: planejar(semDepois, seguinte, id, null) } : {}),
        },
        texto: `${id} arquivada. Os lançamentos continuam com ela${doMes ? `, e o plano para em ${nomeMes(seguinte)}` : ''}.`,
      };
    }
    const conta = tipo === 'conta';
    const lista = conta ? contas : cartoes;
    const item = lista.find((c) => c.id === id);
    const [a, artigo] = conta ? ['a', 'A conta'] : ['o', 'O cartão'];
    const muda = { [conta ? 'contas' : 'cartoes']: lista.map((c) => (c.id === id ? { ...c, arquivada: sim } : c)) };
    if (!sim) return { muda, texto: `${item.nome} voltou para a lista.` };
    const paga = conta && cartoes.find((c) => !c.arquivada && c.paga === id);
    const pendentes = lancamentos.filter((l) => !aconteceu(l) && !l.pausado && (l.conta === id || l.para === id));
    const aberta = !conta && faturasEmAberto(lancamentos, item).find((f) => f.resto > 0);
    if (conta && contas.filter((c) => !c.arquivada).length === 1) return { erro: 'É a sua única conta. Adicione outra antes de arquivar esta.' };
    if (paga) return { erro: `${paga.nome} é pago com esta conta. Troque em “Pago com” antes de arquivar.` };
    if (aberta) return { erro: `Ainda há ${reais(aberta.resto)} em aberto na fatura de ${nomeMes(aberta.mes)}. Pague antes de arquivar.` };
    if (pendentes.length) return { erro: `${artigo} ainda tem ${pendentes.length === 1 ? 'um lançamento previsto' : `${pendentes.length} lançamentos previstos`}, como ${pendentes[0].desc}. Confirme, pause ou mude de conta antes de arquivar.` };
    const tem = conta ? saldo(lancamentos, item) : 0;
    return { muda, texto: `${item.nome} arquivad${a}.${tem ? ` Os ${reais(tem)} dela saem da soma das contas.` : ' Os lançamentos continuam guardados.'}` };
  }
  function pausarAjuste({ lancamentos }, serie, sim) {
    const { modelo } = recorrentes(lancamentos).find((r) => r.serie === serie);
    const depois = pausar(lancamentos, serie, sim);
    const proximo = depois.filter((l) => l.repete && l.previsto && serieDe(l) === serie && l.data >= HOJE).sort((a, b) => a.data.localeCompare(b.data))[0];
    return { muda: { lancamentos: depois }, texto: sim ? `${modelo.desc} pausado. Não aparece nos próximos meses até você retomar.` : `${modelo.desc} voltou. O próximo é em ${dataCurta(proximo.data)}.` };
  }
  // O conteúdo de cada parte de Ajustes, igual no computador e no celular. Cada tela decide como mostrar.
  function listarAjustes(estado, parte) {
    const { contas, cartoes, categorias, lancamentos, perfil } = estado;
    const nomeDe = (id) => [...contas, ...cartoes].find((c) => c.id === id)?.nome ?? '';
    const campo = (chave, rotulo, valor, mais = {}) => ({ chave, rotulo, valor, texto: valor, ...mais });
    const dia = { teclado: 'numeric', numero: true };
    const grupo = (nome, linhas, mais = {}) => (linhas.length || mais.nova ? [{ nome, linhas, ...mais }] : []);
    if (parte === 'categorias') {
      const quantos = (tipo, nome) => lancamentos.filter((l) => l.categoria === nome && !l.previsto && (l.tipo === 'receita') === (tipo === 'receita')).length;
      const linha = (tipo, nome, arquivada) => ({
        chave: `categoria:${tipo}:${nome}`, nome, arquivada, detalhe: `${quantos(tipo, nome) || 'Nenhum'} ${quantos(tipo, nome) > 1 ? 'lançamentos' : 'lançamento'}`,
        campos: [arquivada ? { fixo: nome } : campo(`categoria:${tipo}:${nome}`, 'Nome', nome), { fixo: quantos(tipo, nome) ? `${quantos(tipo, nome)}` : '–', numero: true }], acao: arquivada ? 'Voltar a usar' : 'Arquivar',
      });
      return [{
        titulo: 'Categorias', colunas: [{ nome: 'Categoria' }, { nome: 'Lançamentos', numero: true, largura: 132 }],
        grupos: [
          ...grupo('Gastos', categorias.gasto.map((c) => linha('gasto', c)), { nova: { chave: 'nova:gasto:', dica: 'Nova categoria de gasto' } }),
          ...grupo('Receitas', categorias.receita.map((c) => linha('receita', c)), { nova: { chave: 'nova:receita:', dica: 'Nova categoria de receita' } }),
          ...grupo('Arquivadas', (categorias.arquivadas ?? []).map((c) => linha(c.tipo, c.nome, true))),
        ],
      }];
    }
    if (parte === 'recorrentes') {
      const todos = recorrentes(lancamentos);
      const linha = ({ serie, modelo, dia: d, pausado }) => {
        const proximo = lancamentos.filter((l) => l.repete && l.previsto && serieDe(l) === serie).sort((a, b) => a.data.localeCompare(b.data))[0];
        const quando = pausado || !proximo ? '–' : dataCurta(proximo.data);
        return {
          chave: `recorrente:${serie}`, serie, nome: modelo.desc, pausado, lado: numero(modelo.valor), detalhe: `${pausado ? 'Pausado' : `Todo dia ${d}`}, ${nomeDe(modelo.conta)}`,
          campos: [{ fixo: modelo.desc }, campo(`recorrente:valor:${serie}`, 'Valor', numero(modelo.valor), { teclado: 'decimal', numero: true, dinheiro: true }), campo(`recorrente:dia:${serie}`, 'Dia', `${d}`, dia), { fixo: nomeDe(modelo.conta) }, { fixo: quando, numero: true }],
          acao: pausado ? 'Retomar' : 'Pausar',
        };
      };
      const soma = (lista) => numero(lista.reduce((total, r) => total + r.modelo.valor, 0));
      const doTipo = (receita) => todos.filter((r) => !r.pausado && (r.modelo.tipo === 'receita') === receita);
      return [{
        titulo: 'Recorrentes', colunas: [{ nome: 'O que se repete' }, { nome: 'Valor', numero: true, largura: 120 }, { nome: 'Dia', numero: true, largura: 72 }, { nome: 'Conta ou cartão', largura: 160 }, { nome: 'Próximo', numero: true, largura: 88 }],
        grupos: [
          ...grupo('Gastos', doTipo(false).map(linha), { soma: soma(doTipo(false)) }),
          ...grupo('Receitas', doTipo(true).map(linha), { soma: soma(doTipo(true)) }),
          ...grupo('Pausados', todos.filter((r) => r.pausado).map(linha)),
        ],
        nota: todos.length ? 'Para incluir outro, marque “Repetir todo mês” em um lançamento.' : '',
        vazio: todos.length ? '' : 'Nada se repete ainda. Marque “Repetir todo mês” em um lançamento, como aluguel ou assinatura, e ele aparece aqui.',
      }];
    }
    if (parte === 'contas') {
      const separar = (lista, linha) => [...grupo('', lista.filter((c) => !c.arquivada).map((c) => linha(c))), ...grupo('Arquivadas', lista.filter((c) => c.arquivada).map((c) => linha(c)))];
      const acao = (c) => (c.arquivada ? 'Voltar a usar' : 'Arquivar');
      const ou = (c, editavel) => (c.arquivada ? { fixo: editavel.mostra ?? editavel.valor, numero: editavel.numero } : editavel);
      const conta = (c) => {
        const tem = saldo(lancamentos, c);
        return { chave: `conta:nome:${c.id}`, nome: c.nome, arquivada: c.arquivada, lado: reais(tem), detalhe: '', acao: acao(c), campos: [ou(c, campo(`conta:nome:${c.id}`, 'Nome', c.nome)), ou(c, campo(`conta:saldo:${c.id}`, 'Saldo hoje', comSinal(tem), { teclado: 'decimal', numero: true, dinheiro: true }))] };
      };
      const ativas = contas.filter((c) => !c.arquivada);
      const cartao = (c) => ({
        chave: `cartao:nome:${c.id}`, nome: c.nome, arquivada: c.arquivada, detalhe: `Fecha no dia ${c.fecha}, vence no dia ${c.vence}`, acao: acao(c),
        campos: [ou(c, campo(`cartao:nome:${c.id}`, 'Nome', c.nome)), ou(c, campo(`cartao:fecha:${c.id}`, 'Fecha no dia', `${c.fecha}`, dia)), ou(c, campo(`cartao:vence:${c.id}`, 'Vence no dia', `${c.vence}`, dia)),
          ou(c, campo(`cartao:paga:${c.id}`, 'Pago com', c.paga, { mostra: nomeDe(c.paga), opcoes: ativas.map((x) => ({ id: x.id, nome: x.nome })) }))],
      });
      return [
        { titulo: 'Contas', colunas: [{ nome: 'Conta' }, { nome: 'Saldo hoje', numero: true, largura: 132 }], grupos: separar(contas, conta), adicionar: 'conta', textoAdicionar: 'Adicionar conta', vazio: contas.length ? '' : 'Nenhuma conta ainda. Comece pelo banco que você mais usa.' },
        { titulo: 'Cartões', colunas: [{ nome: 'Cartão' }, { nome: 'Fecha no dia', numero: true, largura: 108 }, { nome: 'Vence no dia', numero: true, largura: 108 }, { nome: 'Pago com', largura: 152 }], grupos: separar(cartoes, cartao), adicionar: 'cartao', textoAdicionar: 'Adicionar cartão', nota: cartoes.length ? 'Os dias novos valem da fatura aberta em diante. As que já fecharam não mudam.' : '', vazio: cartoes.length ? '' : 'Nenhum cartão ainda. Com os dias de fechamento e vencimento, o app sabe em qual fatura cada compra entra.' },
      ];
    }
    return [{
      titulo: 'Perfil', colunas: [{ nome: 'Dado', largura: 132 }, { nome: 'Valor' }],
      grupos: [{ nome: '', linhas: [
        { chave: 'perfil:nome:', nome: 'Nome', detalhe: perfil.nome, campos: [{ fixo: 'Nome' }, campo('perfil:nome:', 'Nome', perfil.nome)] },
        { chave: 'email', nome: 'E-mail', detalhe: `${perfil.email}, usado para entrar`, campos: [{ fixo: 'E-mail' }, { fixo: `${perfil.email}, usado para entrar` }] },
        { chave: 'senha', nome: 'Senha', detalhe: 'Use pelo menos 8 caracteres', campos: [{ fixo: 'Senha' }, { fixo: '••••••••' }], acao: 'Trocar' },
      ] }],
    }];
  }
  function problemaDaSenha({ atual, nova }) {
    if (!atual) return { campo: 'atual', texto: 'Escreva a senha que você usa hoje.' };
    if (nova.length < 8) return { campo: 'nova', texto: 'A nova senha precisa de pelo menos 8 caracteres.' };
    return nova === atual ? { campo: 'nova', texto: 'Escolha uma senha diferente da atual.' } : null;
  }

  // ---------------------------------------------------------------- dados fictícios
  const RECORRENTES = [
    ['Aluguel', 230000, 5, 'Moradia', 'itau'],
    ['Condomínio', 61240, 8, 'Moradia', 'itau'],
    ['Netflix', 4490, 12, 'Assinaturas', 'cartao-nubank'],
    ['Spotify', 2390, 18, 'Assinaturas', 'cartao-nubank'],
    ['Plano do celular', 5990, 20, 'Contas da casa', 'cartao-nubank'],
    ['Academia', 11990, 28, 'Saúde', 'cartao-nubank'],
    ['Internet', 10990, 30, 'Contas da casa', 'itau'],
  ];
  const PARCELADAS = [
    ['2026-11-11', 'Geladeira Brastemp', 389000, '2/10', 'Casa', 'cartao-nubank'],
    ['2026-11-18', 'Notebook', 425880, '6/12', 'Compras', 'cartao-nubank'],
    ['2026-11-09', 'Passagem Recife', 128700, '1/6', 'Viagem', 'cartao-nubank'],
    ['2026-12-22', 'Celular', 120000, '1/10', 'Compras', 'cartao-nubank'],
  ];
  const AVULSOS = [
    ['2026-11-07', 'Mercado Extra', 29840, 'Mercado', 'cartao-nubank'],
    ['2026-11-10', 'Energia', 17920, 'Contas da casa', 'itau'],
    ['2026-11-12', 'Posto Shell', 20500, 'Transporte', 'cartao-nubank'],
    ['2026-11-14', 'Feira', 5800, 'Mercado', 'carteira'],
    ['2026-11-18', 'Padaria Real', 1960, 'Restaurantes', 'carteira'],
    ['2026-11-21', 'Mercado Extra', 34127, 'Mercado', 'cartao-nubank'],
    ['2026-11-23', 'iFood', 6480, 'Restaurantes', 'cartao-inter'],
    ['2026-11-25', 'Drogasil', 4890, 'Saúde', 'cartao-nubank'],
    ['2026-11-27', 'Tênis de corrida', 32990, 'Roupas', 'cartao-inter'],
    ['2026-11-28', 'Uber', 2730, 'Transporte', 'cartao-nubank'],
    ['2026-11-29', 'Cinema', 5600, 'Lazer', 'cartao-inter'],
    ['2026-12-01', 'Mercado Extra', 31248, 'Mercado', 'cartao-nubank'],
    ['2026-12-02', 'Padaria Real', 1850, 'Restaurantes', 'carteira'],
    ['2026-12-03', 'Uber', 2390, 'Transporte', 'cartao-nubank'],
    ['2026-12-04', 'iFood', 5890, 'Restaurantes', 'cartao-inter'],
    ['2026-12-06', 'Feira', 6400, 'Mercado', 'carteira'],
    ['2026-12-07', 'Drogasil', 6475, 'Saúde', 'cartao-nubank'],
    ['2026-12-08', 'Posto Shell', 21000, 'Transporte', 'cartao-nubank'],
    ['2026-12-09', 'Padaria Real', 2230, 'Restaurantes', 'carteira'],
    ['2026-12-10', 'Energia', 18735, 'Contas da casa', 'itau'],
    ['2026-12-11', 'Bar do Zé', 9600, 'Restaurantes', 'cartao-inter'],
    ['2026-12-12', 'Mercado Extra', 18790, 'Mercado', 'cartao-nubank'],
    ['2026-12-13', 'Livraria', 12980, 'Presentes', 'cartao-nubank'],
    ['2026-12-14', 'Renner', 21980, 'Roupas', 'cartao-inter'],
    ['2026-12-14', 'Uber', 1940, 'Transporte', 'cartao-nubank'],
    ['2026-12-16', 'Padaria Real', 1580, 'Restaurantes', 'carteira'],
    ['2026-12-17', 'Almoço no quilo', 3870, 'Restaurantes', 'nubank'],
    ['2026-12-19', 'Atacadão', 42876, 'Mercado', 'cartao-nubank'],
    ['2026-12-19', 'Cinema', 6200, 'Lazer', 'cartao-inter'],
    ['2026-12-20', 'iFood', 7240, 'Restaurantes', 'cartao-inter'],
    ['2026-12-21', 'Presente da mãe', 18990, 'Presentes', 'cartao-nubank'],
    ['2026-12-22', 'Posto Shell', 19500, 'Transporte', 'cartao-nubank'],
    ['2026-12-23', 'Mercado Extra', 35612, 'Mercado', 'cartao-nubank'],
    ['2026-12-24', 'Uber', 4130, 'Transporte', 'cartao-nubank'],
    ['2026-12-26', 'Drogasil', 3120, 'Saúde', 'cartao-nubank'],
    ['2026-12-26', 'Padaria Real', 2740, 'Restaurantes', 'carteira'],
    ['2026-12-27', 'Feira', 5200, 'Mercado', 'carteira'],
  ];
  // Quanto a pessoa planejou em novembro. Os meses seguintes repetem.
  const PLANOS = {
    '2026-11': {
      Assinaturas: 7000, Casa: 40000, Compras: 48000, 'Contas da casa': 38000, Lazer: 20000, Mercado: 160000,
      Moradia: 300000, Restaurantes: 30000, 'Saúde': 30000, Transporte: 50000, Viagem: 22000,
    },
  };
  const OUTROS = [
    ['2026-11-05', 'Saque', 20000, 'transferencia', 'itau', 'carteira'],
    ['2026-11-09', 'Salário', 785000, 'receita', 'itau', 'Salário'],
    ['2026-11-10', 'Guardar na reserva', 80000, 'transferencia', 'itau', 'reserva'],
    ['2026-11-30', '13º salário, 1ª parcela', 510000, 'receita', 'itau', 'Salário'],
    ['2026-12-05', 'Saque', 20000, 'transferencia', 'itau', 'carteira'],
    ['2026-12-07', 'Salário', 785000, 'receita', 'itau', 'Salário'],
    ['2026-12-08', 'Guardar na reserva', 100000, 'transferencia', 'itau', 'reserva'],
    ['2026-12-15', 'Site da padaria', 120000, 'receita', 'nubank', 'Renda extra'],
    ['2026-12-18', '13º salário, 2ª parcela', 287035, 'receita', 'itau', 'Salário'],
    ['2026-12-21', 'Guardar o 13º', 600000, 'transferencia', 'itau', 'reserva'],
    ['2026-12-22', 'Renner', 8990, 'estorno', 'cartao-inter', 'Roupas'],
  ];

  function dadosDeExemplo() {
    let ordem = 0;
    const linha = (dados) => ({ id: `l${++ordem}`, ordem, tipo: 'gasto', ...dados });
    const lista = [];
    AVULSOS.forEach(([data, desc, valor, categoria, conta]) => lista.push(linha({ data, desc, valor, categoria, conta })));
    OUTROS.forEach(([data, desc, valor, tipo, conta, destino]) => lista.push(linha({
      data, desc, valor, tipo, conta,
      ...(tipo === 'transferencia' ? { para: destino, categoria: 'Transferência' } : { categoria: destino }),
      ...(desc === 'Salário' ? { repete: true, serie: 'salario', dia: 7 } : {}),
    })));
    PARCELADAS.forEach(([data, desc, total, parcelas, categoria, conta]) =>
      lista.push(...parcelar(linha({ data, desc, categoria, conta }), lerParcelas(parcelas), total)));
    ['2026-11', '2026-12', '2027-01'].forEach((mes) =>
      RECORRENTES.forEach(([desc, valor, dia, categoria, conta], i) => {
        const data = diaNoMes(mes, dia);
        lista.push(linha({ data, desc, valor, categoria, conta, repete: true, serie: `r${i}`, dia, previsto: data > HOJE }));
      }));
    // O salário de dezembro se repete, então o de janeiro já aparece como previsto.
    lista.push(linha({ data: '2027-01-07', desc: 'Salário', valor: 785000, tipo: 'receita', conta: 'itau', categoria: 'Salário', repete: true, serie: 'salario', dia: 7, previsto: true }));
    // O pagamento de cada fatura é uma transferência com o total que as compras somam.
    [['cartao-nubank', '2026-11'], ['cartao-inter', '2026-12'], ['cartao-nubank', '2026-12']].forEach(([id, mes]) => {
      const cartao = CARTOES.find((c) => c.id === id);
      const { total, vence } = fatura(lista, cartao, mes);
      lista.push(linha({
        data: vence, desc: `Fatura do ${cartao.nome}`, valor: total, tipo: 'transferencia', categoria: 'Transferência',
        conta: cartao.paga, para: id, fatura: mes, previsto: vence > HOJE,
      }));
    });
    return lista;
  }
  // A mesma pessoa, se já tivesse pago hoje o aluguel de janeiro.
  function comAluguelAdiantado() {
    const dados = dadosDeExemplo();
    return confirmar(dados, dados.find((l) => l.desc === 'Aluguel' && l.previsto).id, { id: 'a1', ordem: 9002 });
  }
  // A mesma pessoa, se em novembro tivesse pago só R$ 500,00 do Cartão Nubank.
  const comFaturaAtrasada = () => dadosDeExemplo().map((l) => (l.fatura === '2026-11' ? { ...l, valor: 50000 } : l));

  // A mesma pessoa, com o Itaú cobrindo dezembro mas não o aluguel, que vence antes do salário.
  const CONTAS_COM_POUCO = CONTAS.map((c) => (c.id === 'itau' ? { ...c, saldoInicial: c.saldoInicial - 500000 } : c));
  // A mesma pessoa, depois de arquivar uma categoria e pausar a academia.
  function comAjustes() {
    const lancamentos = dadosDeExemplo();
    const serie = recorrentes(lancamentos).find((r) => r.modelo.desc === 'Academia').serie;
    return { lancamentos: pausar(lancamentos, serie, true) };
  }

  return {
    CONTAS_COM_POUCO, comAjustes, PERFIL, aSair, contarSaidas, cobertura, recorrentes, projetar, serieDe, pausar, ajustar, arquivar, pausarAjuste, listarAjustes, lerSaldo, lerDia, problemaDaSenha, preverCiclo, nomeDaFatura,
    HOJE, CONTAS, CARTOES, CATEGORIAS, CATEGORIAS_PADRAO, comCategoria,
    mesDe, somaMes, somaMeses, somaDias, diaNoMes, diasEntre, dataCurta, dataCompleta, nomeMes, tituloMes, mesEAno, diaDaSemana, quando, tituloDia, maiuscula, lerData,
    numero, reais, comSinal, lerValor, lerParcelas,
    faturaDe, faturaDoLancamento, vencimento, fechamento, fatura, faturasEmAberto, descreverFatura, pagarFatura,
    acertarFaturas, levarRestante, moverDeFatura, contarMudanca, problemaDoPagamento, conferir, contarConferencia, diaDeConfirmar,
    aconteceu, saldo, resumo, semAcento, porData, sugerir, frequentes, parcelar,
    contaDeCostume, lerLancamento, problemas, primeiraVez, montar, efeito, contarLancado, corrigir, confirmar, contarConfirmado, excluir, contarExcluido, repetir, dadosDeExemplo, comFaturaAtrasada, comAluguelAdiantado,
    mesDoGasto, contarEm, apareceEm, outroMes, diaDeSempre, PLANOS, planejado, planejar, contarPlano, lerPlano, costume, orcamento,
  };
})();
