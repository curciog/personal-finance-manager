# Entrega do design Lazuri para o desenvolvimento

Design fechado com o Gabriel em 01/01/2027: nome, direção, tema escuro, cores do destaque e ícone. Este texto diz o que muda no app e em que ordem faz sentido construir. **Nada começa sem o ok dele na conversa de desenvolvimento.**

- **Telas clicáveis:** https://claude.ai/artifact/RPmXzUu2iKvusLNba1RbDh (páginas "Telas principais", "Demais telas" e "No escuro"). A página "Testes guardados" é histórico: não construir.
- **Arquivos:** pacote `lazuri-kit.zip`, entregue ao Gabriel na conversa de design. Traz CSS, logo, ícones, pedra, imagens das telas e o código do protótipo.
- **Decisões e motivos:** `claude/design-do-produto.md`.
- **Regras de dinheiro e teclado:** continuam as de `design/lapis-guia.md`, menos o que a seção "O que muda no guia" lista.

Quando o texto e as telas discordarem, valem as telas. Os números delas são exemplo.

## Ordem sugerida

### Parte A: só na tela, com os dados que o app já tem
| Bloco | O que entra | Pronto quando |
|---|---|---|
| 1. Base | Nome Lazuri, logo, ícone e favicon, variáveis de cor nos dois temas, escolha de tema (igual ao aparelho, claro, escuro) | Nenhuma cor solta no código, e nada mais diz "Lápis" |
| 2. Moldura e entrada | Menu lateral, abas do celular, botão Anotar, Entrar, Criar conta, primeira conta, carregando e erro | As telas batem com o protótipo no computador e no celular |
| 3. Resumo | Pedra no topo, Para onde foi, Últimos lançamentos, Gasto por mês, esconder valores | Os totais são iguais aos de hoje |
| 4. Lançamentos | Anotar numa frase, corrigir na linha, Desfazer, falha ao salvar | Dá para anotar e corrigir sem abrir formulário |
| 5. Ajustes | Contas, Categorias com cor e ícone, Perfil com a troca de senha | Tudo o que existe hoje em Ajustes continua funcionando |

Cartão, Orçamento e Recorrentes só entram no menu quando a tela deles existir.

O "Livre até o salário" depende da parte B. Até lá, o Resumo usa a versão **"primeira entrega"**, já desenhada (pranchas `ResumoHoje`, `CelularHoje` e as duas no escuro). Na pedra ficam a soma de todas as contas, o saldo de cada uma, e quanto entrou, gastou e sobrou no mês. "Últimos lançamentos" ocupa o lugar de "Ainda a lápis". No celular, as abas são Resumo, Anotar e Extrato. Tudo isso usa dados que o app já tem. **Falta o Gabriel aprovar essa versão antes do bloco 3.**

### Parte B: pede servidor
| Bloco | O que entra | Etapa do guia |
|---|---|---|
| 6. Base do dinheiro | Transferência, estorno, previsto e confirmado, mês do gasto | 3 |
| 7. Cartão | Tela Cartão, fatura, parcelas, "Já paguei esta fatura" | 4 |
| 8. Recorrentes | Tela Recorrentes, "Ainda a lápis", Paguei e Confirmar, **Livre até o salário** e o gráfico completo | 5 |
| 9. Orçamento | Tela Orçamento | 6 |
| 10. Abertura ao público | Esqueci a senha | 7 |

"Baixar meus dados" e "Excluir minha conta", no Perfil, também pedem servidor e não estão no guia. Decidir com ele quando entram.

Falta o Gabriel dizer se a parte A vem antes ou depois da etapa 12 (produção), que estava para começar.

## O que muda no guia
| Antes | Agora |
|---|---|
| Nome e marca Lápis, símbolo "á" | Lazuri. Ícone "u" com um lado cheio e o outro riscado |
| Lateral e topo rosa | Sem rosa. Fundo neutro e a pedra como única superfície de cor forte |
| Saldos das contas na lateral | Ficam em Ajustes, Contas |
| Abre em Lançamentos | Abre no Resumo |
| Celular com três abas | Resumo, Extrato, Anotar, Cartão e Orçamento. Ajustes abre pela inicial do nome |
| Categoria sem ícone nem cor | Cada categoria tem os dois |
| Tema só segue o sistema | Segue o sistema, com opção de trocar |
| Nenhuma janela | Uma só: Anotar numa frase |
| Linha de 36 px | Linhas mais altas, como nas telas |
| Reenie Beanie nos desenhos | Sai. A letra à mão é desenho em SVG |

## Regras do visual
- **Cheio aconteceu, riscado ainda vem.** Vale para gráfico, barras, ícones e o símbolo do app.
- **Ouro é anotar, azul é navegar.** No escuro, todo botão que anota é ouro, e links e foco são azul-céu. No claro, botões e links ficam no azul #2438A8.
- **A letra à mão só comenta a tela.** Nunca substitui dado, rótulo ou botão. Leitor de tela ignora os enfeites; quando o desenho é a mensagem, ela também existe em texto.
- **A textura de pedra não entra no ícone.** O Gabriel achou genérico.
- **Gasto fica na cor do texto.** Verde é só o que entra, e vermelho é erro ou limite estourado.
- **Escuro é grafite quente**, nunca azul-marinho.

## Cores
| Variável | Uso | Claro | Escuro |
|---|---|---|---|
| `--fundo` | Fundo de tudo | #F4F3EF | #1A1817 |
| `--folha` | Cartões e campos | #FFFFFF | #272422 |
| `--tinta` | Texto e números | #14172B | #F5F0E6 |
| `--tinta-2` | Detalhes | #585C70 | #B3AC9F |
| `--azul` | Link, foco, opção escolhida | #2438A8 | #9CCEFC |
| `--botao` | Botão principal | #2438A8 | #3C55DB |
| `--acao` | Botão que anota (só no escuro) | usa `--botao` | #F3CD6B, texto #1B1A17 |
| `--lapis-logo` | Lápis do logo | #E2AE3E | #F3CD6B |
| `--lapis-pedra` | Desenhos sobre a pedra | #F8DC92 | #F8DC92 |
| `--borracha` | Inicial do nome | #B4D8FA | #9CCEFC |
| `--dado` | Barras do mês | #2438A8 | #5470F1 |
| `--entra` | Só o que entra | #0C7246 | #8CCB9B |
| `--alerta` | Vencimento perto | #8A4B00 | #FF9F5A |
| `--erro` | Erro e limite estourado | #B3261E | #FF5750 |

Sobre a pedra, o lápis do logo é #F3CD6B também no claro. As cores das categorias e as demais variáveis estão em `lazuri.css`.

Contraste medido nos textos e botões principais: de 4,9 (erro no escuro) a 11,4 (Anotar no escuro). O mínimo para texto comum é 4,5.

Fontes: **Gabarito** nos títulos e valores grandes, **Figtree** no resto, as duas servidas pelo próprio app.

## Ícone e logo
- Claro: letra azul sobre papel. Escuro: letra cor de papel sobre grafite. Uma cor só: para aparelhos que pintam os ícones.
- Abaixo de 24 px, a letra fica toda cheia, porque os riscos somem. O `favicon.svg` já é assim e muda com o tema nos navegadores que aceitam isso.
- O nome por extenso continua com o "u" cheio.
- Na tela inicial do celular, a troca automática entre claro e escuro depende de app publicado na loja.

## Criar e mudar nos Ajustes (desenhado em 01/01, falta o ok do Gabriel)
- **Recorrente novo:** no computador, uma frase: "aluguel 2.300 todo dia 5 no itaú". O app mostra o que entendeu antes de criar. Sem nome, valor ou dia, o botão não libera. No celular, a mesma frase de Anotar, com nome, dia, valor, categoria e conta.
- **Mudar recorrente no celular:** tocar na linha abre a frase preenchida, com Pausar no topo. Vale para os próximos; o que já aconteceu não muda.
- **Categoria nova:** nome, cor e ícone. Começa sem plano, e no Orçamento aparece "–" no computador e "Sem plano" no celular, nunca zero.
- **Contas:** no computador, clicar no nome muda o nome. No celular, tocar na conta abre nome, saldo e Arquivar. O cartão abre os dias de fechamento e vencimento.
- **Nome repetido** é recusado em recorrente e categoria, e também em conta no celular, com o motivo escrito.
- **Arquivar** só funciona sem previstos e sem saldo; senão, a tela diz o que falta.

## Comportamentos que não podem se perder
- Corrigir na linha: clicar edita, Enter salva, Tab vai para a próxima, Esc cancela. Valor que o app não entende mantém a célula aberta com o motivo.
- Toda mudança tem Desfazer. A exceção é a troca de senha.
- Se o servidor falhar, a linha fica na lista com "Ainda não foi salvo. Tentar de novo".
- Compra no dia do fechamento já entra na próxima fatura.
- Livre = saldo do dia a dia (sem a Reserva) − contas previstas até o salário − compras na fatura aberta.
- Quem pede menos movimento no aparelho não vê animação.

## O que ainda não foi desenhado
- Setas do teclado entre células e ações em várias linhas.
- Ícone das categorias padrão que não aparecem nas telas. Foram desenhados: Moradia, Alimentação, Contas da casa, Saúde, Educação, Transporte, Compras, Lazer, Receita e Outros.
- "Sobrou" quando o mês gastou mais do que entrou. Até desenhar, usar só o texto "Passou" com o valor, em vermelho, sem a letra à mão.

## A conferir no código
- Se os valores de cor e ícone que a API guarda nas categorias servem para o conjunto novo, e o que fazer com as categorias que já existem.
- Se a busca por texto em Lançamentos já tem suporte no servidor. O guia previa para depois.

