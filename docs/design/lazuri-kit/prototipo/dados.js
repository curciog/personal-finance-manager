/* Lápis: dados de exemplo e contas, usados pelo computador e pelo celular. Valores em centavos. Hoje = 15/01/2027. */
(function () {
  const HOJE = '01-15', SALARIO = '02-05', FECHA = '01-13';
  const ICONES = {
    'Moradia': 'M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z',
    'Alimentação': 'M7 4v5.5a2.2 2.2 0 0 0 4.4 0V4M9.2 12v8M17 4c-1.8 1-2.6 3.6-2.6 7H17m0-7v16',
    'Contas da casa': 'M13 3.5 5.5 13.5H11l-.8 7 8-10.5h-5.6z',
    'Saúde': 'M12 19.5S4.5 15 4.5 9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7.5 1.6c0 5.4-7.5 9.9-7.5 9.9z',
    'Educação': 'M4 5.5h5.5A2.5 2.5 0 0 1 12 8v11.5a2 2 0 0 0-2-2H4zM20 5.5h-5.5A2.5 2.5 0 0 0 12 8v11.5a2 2 0 0 1 2-2h6z',
    'Transporte': 'M4.5 16.5v-4.3l1.8-5.2h11.4l1.8 5.2v4.3zM4.5 12.2h15M7.5 16.5v2M16.5 16.5v2',
    'Compras': 'M6 8.5h12l1 11H5zM9 8.5V7a3 3 0 0 1 6 0v1.5',
    'Lazer': 'M4 7.5h16v2.8a1.8 1.8 0 0 0 0 3.4v2.8H4v-2.8a1.8 1.8 0 0 0 0-3.4zM14 7.5v9',
    'Outros': 'M6 12h.01M12 12h.01M18 12h.01',
    'Receita': 'M12 4.5v14M6 12.8l6 5.9 6-5.9',
    'Transferência': 'M4.5 9h14l-3.7-3.7M19.5 15h-14l3.7 3.7',
    'Fatura': 'M3.5 6.5h17v11h-17zM3.5 10.5h17M7 14.5h3',
  };
  const TOM = { 'Moradia': 'moradia', 'Alimentação': 'alimentacao', 'Contas da casa': 'casa', 'Saúde': 'saude', 'Educação': 'educacao', 'Transporte': 'transporte', 'Compras': 'compras', 'Lazer': 'lazer', 'Receita': 'receita' };
  const CONTAS = { itau: 'Itaú', nu: 'Nubank', carteira: 'Carteira', reserva: 'Reserva', cartao: 'Cartão Nubank' };
  const BASE = { itau: 19460, nu: 5915, carteira: 10850, reserva: 1140000 };
  const PLANO = { 'Moradia': 300000, 'Alimentação': 110000, 'Saúde': 56000, 'Compras': 45000, 'Contas da casa': 42000, 'Transporte': 40000, 'Educação': 30000, 'Lazer': 25000 };
  const L = (id, d, n, c, conta, v, extra) => ({ id, d, n, c, conta, v, t: v > 0 ? 'receita' : 'gasto', ok: true, ...extra });
  const LANC = [
    L('a1', '01-02', 'Restaurante', 'Alimentação', 'cartao', -9800),
    L('a2', '01-03', 'Livraria', 'Compras', 'nu', -7600),
    L('a3', '01-04', 'Streaming', 'Lazer', 'cartao', -4490),
    L('a4', '01-05', 'Salário', 'Receita', 'itau', 785000),
    L('a5', '01-05', 'Aluguel', 'Moradia', 'itau', -230000),
    L('a6', '01-06', 'Plano de saúde', 'Saúde', 'itau', -41200),
    L('a7', '01-07', 'Mercado', 'Alimentação', 'cartao', -18920),
    L('a8', '01-08', 'Freelance', 'Receita', 'nu', 120000),
    L('a9', '01-09', 'Curso de inglês', 'Educação', 'itau', -29000),
    L('b1', '01-10', 'Guardado na Reserva', 'Transferência', 'itau', -100000, { t: 'transf', dest: 'reserva' }),
    L('b2', '01-11', 'Combustível', 'Transporte', 'nu', -18000),
    L('b3', '01-12', 'Padaria', 'Alimentação', 'carteira', -2350),
    L('b4', '01-13', 'Mercado', 'Alimentação', 'cartao', -21435),
    L('b5', '01-14', 'Corrida de app', 'Transporte', 'cartao', -2780),
    L('b6', '01-14', 'Farmácia', 'Saúde', 'nu', -4690),
    L('b7', '01-15', 'Almoço', 'Alimentação', 'cartao', -3850),
    L('p1', '01-18', 'Internet', 'Contas da casa', 'nu', -11990, { ok: false, fixo: true }),
    L('p2', '01-20', 'Fatura do cartão', 'Fatura', 'itau', -128470, { ok: false, t: 'fatura', dest: 'cartao' }),
    L('p3', '01-22', 'Academia', 'Saúde', 'nu', -10990, { ok: false, fixo: true }),
    L('p4', '01-22', 'Notebook', 'Compras', 'cartao', -32000, { ok: false, parc: 'parcela 4 de 10' }),
    L('p5', '01-25', 'Energia', 'Contas da casa', 'itau', -18740, { ok: false, fixo: true }),
    L('p6', '01-28', 'Condomínio', 'Moradia', 'itau', -64000, { ok: false, fixo: true }),
    L('f1', '02-04', 'Streaming', 'Lazer', 'cartao', -4490, { ok: false, fixo: true }),
    L('f2', '02-05', 'Salário', 'Receita', 'itau', 785000, { ok: false, fixo: true }),
    L('f3', '02-05', 'Aluguel', 'Moradia', 'itau', -230000, { ok: false, fixo: true }),
  ];
  const FATURA = [
    ['16 dez', 'Mercado', 'Alimentação', 24630], ['19 dez', 'Passagem de ônibus', 'Transporte', 16800],
    ['22 dez', 'Notebook, parcela 3 de 10', 'Compras', 32000], ['23 dez', 'Presentes', 'Compras', 15490],
    ['28 dez', 'Farmácia', 'Saúde', 6340], ['2 jan', 'Restaurante', 'Alimentação', 9800],
    ['4 jan', 'Streaming', 'Lazer', 4490], ['7 jan', 'Mercado', 'Alimentação', 18920],
  ].reverse();

  const num = (c) => (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const reais = (c) => (c < 0 ? '−' : '') + 'R$ ' + num(c);
  const data = (d) => new Date(2027, +d.slice(0, 2) - 1, +d.slice(3));
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const dia = (d) => +d.slice(3) + ' ' + MES[+d.slice(0, 2) - 1];
  const quando = (d) => d === HOJE ? 'Hoje' : d === '01-14' ? 'Ontem' : SEM[data(d).getDay()] + ', ' + dia(d);
  const iso = (n) => { const x = new Date(2027, 0, n); return String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const soma = (xs, f) => xs.reduce((a, x) => a + f(x), 0);
  const pct = (v, t) => Math.max(0, Math.min(100, v / t * 100)).toFixed(2) + '%';
  const tile = (c) => 'tile t-' + (TOM[c] ?? 'neutro');

  /* Tudo o que as telas mostram sai daqui, sempre a partir da lista de lançamentos. */
  function modelo(lanc, oculto, o = {}) {
    const CN = (k) => o.contasNm?.[k] || CONTAS[k], chaves = [...Object.keys(PLANO), ...(o.novas ?? [])]; const ton = (c) => o.tons?.[c] ?? TOM[c] ?? 'neutro', tile = (c) => 'tile t-' + ton(c), ico = (c) => ICONES[o.icones?.[c] ?? c] ?? ICONES.Outros, nm = (c) => o.nomes?.[c] || c;
    const extra = (o.contas ?? []).reduce((a, x) => a + x.saldo, 0), noMes = o.fim === 'mes';
    const m = (c) => oculto ? 'R$ ••••' : reais(c), n = (c) => oculto ? '••••' : num(c);
    const caixa = (x) => x.conta !== 'cartao';
    const feitos = lanc.filter((x) => x.ok), prev = lanc.filter((x) => !x.ok);
    const saldo = (k) => BASE[k] + soma(feitos, (x) => (x.conta === k ? x.v : 0) + (x.dest === k ? -x.v : 0));
    const diaadia = saldo('itau') + saldo('nu') + saldo('carteira') + extra;
    const contas = -soma(prev.filter((x) => caixa(x) && x.v < 0 && x.d < SALARIO), (x) => x.v);
    const aberta = -soma(feitos.filter((x) => !caixa(x) && x.d >= FECHA), (x) => x.v);
    const livre = diaadia - contas - aberta;
    const jan = lanc.filter((x) => x.d < '02');
    const gastos = jan.filter((x) => x.t === 'gasto');
    const gastou = -soma(gastos.filter((x) => x.ok), (x) => x.v), vira = -soma(gastos.filter((x) => !x.ok), (x) => x.v);
    const entrou = soma(jan.filter((x) => x.t === 'receita' && x.ok), (x) => x.v);

    const linha = (x) => ({
      ...x, tile: tile(x.c) + (x.ok ? '' : ' lapis-tile'), icone: ico(x.c), dia: dia(x.d), quando: quando(x.d),
      cat: x.t === 'transf' ? 'Entre contas' : x.t === 'fatura' ? 'Pagamento' : nm(x.c), contaNome: CN(x.conta) + (x.t === 'transf' ? ' para ' + CN(x.dest) : ''),
      valor: (x.v > 0 && !oculto ? '+ ' : '') + n(x.v), corValor: 'valor ' + (x.t === 'receita' ? 'entra' : x.t === 'gasto' ? '' : 'apagado'),
      nota: x.parc ?? (x.fixo ? 'todo mês' : ''), previsto: !x.ok,
    });
    const ordem = (a, b) => b.d.localeCompare(a.d) || (b.ord ?? 0) - (a.ord ?? 0);

    const cats = chaves.map((c) => {
      const g = -soma(gastos.filter((x) => x.c === c && x.ok), (x) => x.v), p = -soma(gastos.filter((x) => x.c === c && !x.ok), (x) => x.v), plano = PLANO[c] ?? 0, resta = plano - g - p;
      const base = Math.max(plano, g + p, 1), sem = !PLANO[c];
      return { c, g, p, nome: nm(c), tile: tile(c), tom: 't-' + ton(c), icone: ico(c), plano: sem ? '–' : n(plano), gasto: n(g), vira: p ? n(p) : '–', resta: sem ? '–' : n(resta), passou: !sem && resta < 0, cabe: sem || resta >= 0, wGasto: pct(g, base), wVira: pct(p, base), total: n(g + p), fatia: pct(g + p, gastou + vira), classeResta: 'num ' + (!sem && resta < 0 ? 'estourou' : ''), texto: sem ? 'Sem plano' : (resta < 0 ? 'Passou ' : 'Restam ') + n(resta) };
    });
    const ranking = [...cats].filter((x) => x.g + x.p > 0).sort((a, b) => b.g + b.p - a.g - a.p);

    /* saldo do dia a dia, do primeiro dia do mês até o próximo salário */
    const serie = [];
    for (let i = 1, s = BASE.itau + BASE.nu + BASE.carteira + extra; i <= 36; i++) { const k = iso(i); s += soma(lanc.filter((x) => x.d === k && caixa(x)), (x) => x.v); serie.push(s); }
    return {
      lanc, m, n, diaadia, livre, gastou, vira, serie, ranking, cats,
      livreTxt: m(livre), livreInt: oculto ? '••••' : num(livre).split(',')[0], livreCent: oculto ? '' : ',' + num(livre).split(',')[1], negativo: livre < 0,
      porDia: m(Math.max(0, Math.floor(livre / (noMes ? 16 : 21)))), tituloLivre: noMes ? 'Livre até o fim do mês' : 'Livre até o salário', ate: noMes ? ', até 31 de janeiro' : ', até 5 de fevereiro', saldoTxt: m(diaadia), contasTxt: n(contas), abertaTxt: n(aberta), entrouTxt: m(entrou), gastouTxt: m(gastou), sobrouTxt: m(entrou - gastou), viraTxt: m(vira), totalMes: m(gastou + vira),
      contasLista: ['itau', 'nu', 'carteira', 'reserva'].map((k) => ({ nome: CN(k), saldo: n(saldo(k)), tipo: { itau: 'Conta corrente', nu: 'Conta digital', carteira: 'Dinheiro', reserva: 'Guardado' }[k], ini: CN(k)[0].toUpperCase(), k })).concat((o.contas ?? []).map((x) => ({ nome: x.nome, saldo: n(x.saldo), tipo: 'Conta nova', ini: x.nome[0].toUpperCase(), k: x.k }))),
      patInt: oculto ? '••••' : num(diaadia + saldo('reserva')).split(',')[0], patCent: oculto ? '' : ',' + num(diaadia + saldo('reserva')).split(',')[1], wEntrou: pct(entrou, Math.max(entrou, gastou, 1)), wGastou: pct(gastou, Math.max(entrou, gastou, 1)), patrimonio: m(diaadia + saldo('reserva')),
      futuros: prev.filter((x) => x.d < '02').sort((a, b) => a.d.localeCompare(b.d)).map(linha), feitos: feitos.sort(ordem).map(linha),
      proximas: prev.filter((x) => caixa(x) && x.d < '02').sort((a, b) => a.d.localeCompare(b.d)).map(linha),
      planoTotal: m(soma(Object.values(PLANO), (x) => x)), restaTotal: m(soma(Object.values(PLANO), (x) => x) - gastou - vira), semPlano: m(905000 - soma(Object.values(PLANO), (x) => x)),
      wMes: pct(gastou, 648000), wMesVira: pct(vira, 648000),
      fatura: FATURA.map(([quando, nome, c, v]) => ({ quando, nome, cat: nm(c), tile: tile(c), icone: ico(c), valor: n(v) })), faturaTxt: m(128470), faturaPaga: !!lanc.find((x) => x.id === 'p2')?.ok, abertaCheia: m(aberta), limiteTxt: m(800000 - aberta - 224000 - (lanc.find((x) => x.id === 'p2')?.ok ? 0 : 128470)),
      meses: [['Ago', 521000], ['Set', 498000], ['Out', 564000], ['Nov', 512000], ['Dez', 687000]].map(([mes, v]) => ({ mes, h: pct(v, 720000), hv: '0%', valor: n(v), classe: 'col' })).concat({ mes: 'Jan', h: pct(gastou, 720000), hv: pct(vira, 720000), valor: n(gastou + vira), classe: 'col atual' }),
      faturas: [['Jan', 128470, 0], ['Fev', aberta, 36490], ['Mar', 0, 36490], ['Abr', 0, 36490], ['Mai', 0, 36490], ['Jun', 0, 36490]].map(([mes, a, b]) => ({ mes, h: pct(a, 135000), hv: pct(b, 135000), valor: n(a + b), classe: 'col' + (mes === 'Jan' ? ' atual' : '') })),
    };
  }

  /* desenho do gráfico: o que aconteceu é traço cheio, o que vem é tracejado a lápis */
  function grafico(serie, W, H, hover, oculto) {
    const top = 34, pe = 30, max = Math.max(...serie, 1) * 1.04, min = Math.min(0, ...serie);
    const x = (i) => +(i / 35 * (W - 16) + 8).toFixed(1), y = (v) => +(top + (max - v) / (max - min) * (H - top - pe)).toFixed(1);
    const pts = (a, b) => serie.slice(a, b + 1).map((v, i) => x(a + i) + ' ' + y(v)).join(' L');
    const ate = 34, h = hover ?? null, chao = H - pe;
    return {
      cheio: 'M' + pts(0, 14), areaCheia: 'M' + x(0) + ' ' + chao + ' L' + pts(0, 14) + ' L' + x(14) + ' ' + chao + 'Z',
      lapis: 'M' + pts(14, ate), areaLapis: 'M' + x(14) + ' ' + chao + ' L' + pts(14, ate) + ' L' + x(ate) + ' ' + chao + 'Z',
      hojeX: x(14), hojeY: y(serie[14]), ponta: 'translate(' + x(ate) + ' ' + y(serie[ate]) + ')', chao,
      salX: x(4), salY: y(serie[4]), sal: 'translate(' + x(4) + ' ' + y(serie[4]) + ')', pico: 'translate(' + x(6.4) + ' ' + (Math.min(y(serie[4]), y(serie[7])) - 12).toFixed(1) + ')', fat: 'translate(' + (x(19) + 8) + ' ' + (y(serie[18]) - 12).toFixed(1) + ')',
      hojeTxtY: +(Math.min(...serie.slice(11, 17).map(y)) - 16).toFixed(1),
      eixos: [[0, '1 jan'], [9, '10'], [19, '20'], [30, '31']].map(([i, t]) => ({ x: x(i), t, y: H - 8 })),
      tem: h !== null, hx: h === null ? 0 : x(h), hy: h === null ? 0 : y(serie[h]), balao: h === null ? '' : 'left: ' + (x(h) / W * 100).toFixed(2) + '%; top: ' + (y(serie[h]) / H * 100).toFixed(2) + '%',
      hDia: h === null ? '' : quando(iso(h + 1)), hVal: h === null ? '' : oculto ? 'R$ ••••' : reais(serie[h]), hTipo: h !== null && h > 14 ? 'previsto' : 'saldo do dia',
    };
  }

  /* "mercado 87,40 ontem no nubank" vira lançamento */
  const DICAS = [[/mercado|padaria|almo[cç]o|jantar|lanche|restaurante|caf[eé]|ifood|feira/i, 'Alimentação'], [/uber|99|corrida|gasolina|combust|[oô]nibus|metr[oô]|estaciona/i, 'Transporte'], [/farm[aá]cia|m[eé]dico|dentista|academia|exame|nata[cç][aã]o|pilates|yoga|terapia/i, 'Saúde'], [/luz|energia|[aá]gua|internet|g[aá]s\b/i, 'Contas da casa'], [/aluguel|condom/i, 'Moradia'], [/curso|livro|escola|faculdade/i, 'Educação'], [/cinema|show|bar\b|streaming|viagem|jogo/i, 'Lazer'], [/roupa|t[eê]nis|presente|loja|camisa/i, 'Compras']];
  function ler(txt) {
    let s = ' ' + txt + ' ', d = HOJE, conta = 'cartao', parc = 0, temConta = false;
    const tira = (re, f) => { const a = s.match(re); if (a) { s = s.replace(a[0], ' '); f(a); } };
    tira(/\s(hoje)\s/i, () => {}); tira(/\s(ontem)\s/i, () => { d = '01-14'; });
    tira(/\s(?:dia\s)?(\d{1,2})\/(\d{1,2})\s/, (a) => { if (+a[2] >= 1 && +a[2] <= 12 && +a[1] >= 1 && +a[1] <= 31) d = a[2].padStart(2, '0') + '-' + a[1].padStart(2, '0'); });
    tira(/\s(\d{1,2})x\s/i, (a) => { parc = Math.max(1, +a[1]); });
    tira(/\s(?:no|na|do|da|pelo|pela)?\s*(ita[uú]|carteira|dinheiro|pix|cart[aã]o|cr[eé]dito|nubank)\s/i, (a) => { temConta = true; conta = /ita/i.test(a[1]) ? 'itau' : /cart[aã]o|cr[eé]/i.test(a[1]) ? 'cartao' : /nubank|pix/i.test(a[1]) ? 'nu' : 'carteira'; });
    let v = null, receita = false;
    tira(/\s(\+)?\s*(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s/i, (a) => { receita = !!a[1]; const t = a[2]; v = Math.round(100 * parseFloat(t.includes(',') || /\.\d{3}/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t)); });
    const nome = s.replace(/\s+/g, ' ').trim().replace(/\s(no|na|em|de|do|da)$/i, '');
    if (/sal[aá]rio|freela|recebi|reembolso/i.test(nome)) receita = true;
    if (receita && !temConta) conta = 'itau';
    const c = receita ? 'Receita' : (DICAS.find(([re]) => re.test(nome)) ?? [0, 'Outros'])[1];
    const porMes = v && parc > 1 ? Math.round(v / parc) : v;
    return { nome: nome ? nome[0].toUpperCase() + nome.slice(1) : '', v, d, c, conta, parc, porMes, receita, pronto: !!(nome && v), dataTxt: quando(d), contaTxt: CONTAS[conta], valorTxt: v ? reais(porMes) + (parc > 1 ? ' por mês, em ' + parc + 'x' : '') : '', tile: tile(c), icone: ICONES[c] ?? ICONES.Outros };
  }
  const lerValor = (t) => { const s = t.trim().replace(/^r\$\s*/i, '').replace(/^[+−-]\s*/, ''); if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$|^\d+\.\d{1,2}$/.test(s)) return null; const v = Math.round(100 * parseFloat(/,|\.\d{3}/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s)); return v || null; };
  const lerData = (t) => { const s = t.trim().toLowerCase(); if (s === 'hoje') return HOJE; if (s === 'ontem') return '01-14'; const a = s.match(/^(\d{1,2})(?:\/(\d{1,2}))?$/); if (!a) return null; const m = +(a[2] ?? 1), x = new Date(2027, m - 1, +a[1]); return m >= 1 && m <= 2 && x.getDate() === +a[1] && x.getMonth() === m - 1 ? String(m).padStart(2, '0') + '-' + a[1].padStart(2, '0') : null; };
  const RECORRENTES = [['Streaming', 4, 'Lazer', 'cartao', -4490], ['Salário', 5, 'Receita', 'itau', 785000], ['Aluguel', 5, 'Moradia', 'itau', -230000], ['Internet', 18, 'Contas da casa', 'nu', -11990], ['Academia', 22, 'Saúde', 'nu', -10990], ['Energia', 25, 'Contas da casa', 'itau', -18740], ['Condomínio', 28, 'Moradia', 'itau', -64000]].map(([n, dia, c, conta, v]) => ({ n, dia, c, conta, v }));
  /* "internet 119,90 todo dia 18 no nubank" vira recorrente */
  const lerRec = (txt) => { let dia = 0; const t = (' ' + txt + ' ').replace(/\s(?:todo\s+)?dia\s+(\d{1,2})(?=\s)/i, (m, d) => { dia = +d >= 1 && +d <= 31 ? +d : 0; return ' '; }).replace(/\stod[oa]s?\s+(?:os\s+)?m[eê]s(?:es)?(?=\s)/i, ' '); const p = ler(t.trim()); return { ...p, dia, pronto: p.pronto && !!dia }; };
  const previsto = (r, id) => r.dia > 15 || r.dia <= 5 ? [{ id, d: (r.dia > 15 ? '01-' : '02-') + String(r.dia).padStart(2, '0'), n: r.n, c: r.c, conta: r.conta, v: r.v, t: r.v > 0 ? 'receita' : 'gasto', ok: false, fixo: true }] : [];
  let n = 0;
  const criar = (p) => ({ id: 'n' + (++n), ord: n, d: p.d, n: p.nome, c: p.c, conta: p.conta, v: p.receita ? p.porMes : -p.porMes, t: p.receita ? 'receita' : 'gasto', ok: p.d <= HOJE, parc: p.parc > 1 ? 'parcela 1 de ' + p.parc : undefined });
  const confirmar = (lanc, id) => lanc.map((x) => x.id === id ? { ...x, ok: true, d: HOJE, ord: ++n } : x);

  window.Lapis = { HOJE, CONTAS, TOM, RECORRENTES, lerValor, lerData, lerRec, previsto, LANC, modelo, grafico, ler, criar, confirmar, reais, num, ICONES, tile };
})();
