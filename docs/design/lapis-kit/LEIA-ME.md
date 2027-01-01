# Kit do Lápis

Arquivos de apoio do "Guia de implementação do Lápis".

## css/variaveis.css
Importe no estilo global. Traz as cores do tema claro e do escuro, as fontes e a barra de rolagem.
O tema segue o do sistema. Use `data-tema="claro"` ou `data-tema="escuro"` no `<html>` para testar cada um.
Ponha a classe `capa` na lateral do computador e no topo do celular.

## marca/
- `simbolo-*.svg`: o "á" com borracha, a partir de 48 px. Escolha pelo fundo.
- `simbolo-pequeno.svg`: sem borracha, para o ícone do navegador e tamanhos abaixo de 48 px.
- `nome-pequeno*.svg`: o nome sem borracha, para a lateral. A versão escura é para o tema escuro.
- `nome-grande-*.svg`: com borracha, a partir de 96 px de altura.
- `icone-*.png`: ícones do app para celular.

## desenhos/
Cole o SVG dentro do HTML, e não em uma tag `<img>`. Só assim a letra à mão carrega e a cor acompanha o tema.
Sobre o rosa forte de Entrar e da primeira conta, defina `--desenho: #2438A8` no bloco, também no tema escuro.

## referencia/
Código do protótipo, para consulta. Não é código de produção.
- `financas.js`: todas as regras de dinheiro, com dados fictícios. A data de hoje é fixa em 27/12/2026.
- `planilha.css`, `celular.css`, `entrar.css`, `base.css`: medidas, estados e larguras.

## Fontes
Gabarito (400 a 800), Figtree (400 a 700) e Reenie Beanie, todas do Google Fonts.
