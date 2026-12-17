---
name: Cifra Pocket
description: Folha de cifras offline, legível à distância e pronta para tocar.
colors:
  page: "#faf9f5"
  page-dark: "#121412"
  sheet: "#ffffff"
  sheet-dark: "#1b1c1a"
  sheet-hover: "#f4f4f0"
  sheet-hover-dark: "#1f201e"
  text: "#1b1c1a"
  text-dark: "#e3e2df"
  muted: "#414943"
  muted-dark: "#c1c9c1"
  placeholder: "#535d55"
  placeholder-dark: "#aeb8af"
  primary: "#083b25"
  primary-dark: "#a0d2b2"
  on-primary-dark: "#053822"
  primary-soft: "#dde5dc"
  primary-soft-dark: "#414943"
  amber: "#9b4500"
  amber-dark: "#ffb68e"
  on-amber-dark: "#532200"
  error: "#ba1a1a"
  error-dark: "#ffb4ab"
  error-surface: "#ffdad6"
  error-surface-dark: "#492321"
  border: "#c1c9c1"
  border-dark: "#414943"
  control: "#f4f4f0"
  control-dark: "#292a28"
  control-hover: "#e9e8e4"
  control-hover-dark: "#343533"
  control-border-dark: "#59615a"
typography:
  display:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "2rem"
    fontWeight: 400
    lineHeight: 1.125
    letterSpacing: "-0.25px"
  headline:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "1.75rem"
    fontWeight: 400
    lineHeight: 1.025
    letterSpacing: "-0.2px"
  title:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "1.4375rem"
    fontWeight: 400
    lineHeight: 1.1
  body:
    fontFamily: "Instrument Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Instrument Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.9rem"
    fontWeight: 600
    lineHeight: 1.2
  sheet-mono:
    fontFamily: "Spline Sans Mono, Courier New, Courier, monospace"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  badge: "6px"
  inset: "8px"
  control: "10px"
  surface: "12px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.sheet}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  button-neutral:
    backgroundColor: "{colors.control}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  button-back:
    backgroundColor: "{colors.control}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "0px"
    width: "44px"
  search-input:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.text}"
    rounded: "{rounded.surface}"
    padding: "10px 12px 10px 40px"
    width: "100%"
  source-chip:
    backgroundColor: "{colors.control}"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    padding: "6px 10px"
  source-chip-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.sheet}"
  song-card:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.text}"
    rounded: "{rounded.surface}"
    padding: "{spacing.md}"
    width: "100%"
  song-sheet:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.text}"
    typography: "{typography.sheet-mono}"
    rounded: "{rounded.surface}"
    padding: "{spacing.lg}"
  image-capture:
    backgroundColor: "{colors.sheet-hover}"
    textColor: "{colors.text}"
    rounded: "{rounded.surface}"
    padding: "{spacing.lg}"
---

# Design System: Cifra Pocket

## Overview

**Creative North Star: "Folha de Palco"**

Uma folha de cifras legível à distância, com controlos táteis que não competem com a música. O contraste e o alinhamento servem quem toca, mesmo quando o ecrã está num suporte ou a luz é pouca.

O catálogo tem um registo editorial discreto; o leitor deixa a cifra em primeiro plano. Os quatro protótipos orientam a linguagem visual. `styles.css` e `index.html` descrevem a sua aplicação real, sem importar estados de demonstração.

O ícone da Cifra Pocket mostra uma folha com acordes e uma guitarra a sair de um bolso verde-pinho com costuras e uma palheta dourada. A imagem original está em `icons/cifra-pocket.png`; as versões de 180, 192 e 512 px mantêm o enquadramento e são usadas pelo navegador, pela PWA e pelo ecrã principal da Apple.

**Key Characteristics:**
- Legibilidade à distância.
- Controlos táteis e discretos.
- Leitura sem distrações, mesmo offline.

## Colors

O tema escuro abre por defeito; o tema claro mantém os mesmos papéis. Os componentes no YAML descrevem a base clara de `:root`; o tema escuro troca os valores pelas cores `-dark` correspondentes.

- **Verde-pinho / verde-claro:** ação principal, seleção, foco e acordes. O verde suave marca o tom no catálogo e o indicador de transposição a zero. No claro, a tinta sobre verde ou ocre é o branco da folha.
- **Ocre / âmbar:** identifica a origem Drive e assinala uma transposição diferente de zero; não substitui o verde como ação principal.
- **Marfim / carvão:** fundo e cabeçalho; a folha e os cartões distinguem-se pelo tom da superfície e por um contorno fino. Texto secundário para artista, estado offline e títulos de secção da cifra.
- **Vermelho:** mensagens de erro e ação de apagar; o fundo de erro é usado no realce da ação destrutiva.

## Typography

Instrument Serif dá o carácter editorial aos títulos; Instrument Sans serve a interface. O título da app e o do leitor crescem para `2.5rem` e `2.125rem`, respetivamente, a partir de `768px`. As fontes estáticas são servidas localmente e guardadas para uso offline.

**The Cifra Alinhada Rule.** A cifra e o editor usam Spline Sans Mono, com Courier New como alternativa, sem ligaduras nem quebra de linha; os acordes distinguem-se pelo verde e pelo peso 700.

## Layout

Ritmo de 4/8 px, margens laterais de 16 px, e largura máxima de 900 px. A partir de `1024px`, o máximo sobe para 960 px; em leitura a duas colunas, cabeçalho e conteúdo podem atingir 1100 px.

- Até `639px`, a transposição fica fixa no rodapé, com espaço reservado no conteúdo e respeito pela área segura. A partir de `640px`, partilha o cabeçalho com os restantes controlos de leitura.
- A partir de `768px`, as margens laterais e o espaço interior da folha e do editor passam para 24 px; os campos Artista e Título ficam lado a lado. As linhas da cifra que excedem a largura têm deslocamento horizontal.

## Elevation & Depth

Cartões e folhas são planos em repouso. As sombras exteriores ficam nos painéis flutuantes de Fontes, Mais opções e Escolher tom e no seletor modal de pastas do Drive. Os painéis não modais abrem sem deslocar a lista ou a folha. Os botões mudam de cor em `120ms ease-out`; a transição é desativada com a preferência por movimento reduzido.

## Shapes

Cantos de 10 px nos botões e campos de edição, de 12 px na pesquisa, cartões e folha. Os filtros e o indicador de transposição são cápsulas. A linha tracejada é própria do cartão de captura; nas restantes superfícies, o contorno é contínuo. Os botões principais do catálogo e do leitor têm área tátil de pelo menos 44 × 44 px; a pesquisa tem 48 px de altura mínima.

## Components

- **Botões e navegação:** preenchimento verde para ações como Sincronizar Offline ou Guardar localmente; botões neutros para ações de apoio. Voltar usa um botão quadrado com seta e nome acessível. O foco tem contorno visível.
- **Cabeçalho do catálogo:** dois botões só com ícones, com nomes acessíveis: `+` para adicionar uma cifra, imediatamente à esquerda do botão Fontes.
- **Pesquisa e filtros:** lupa embutida e rótulo acessível. Os atalhos de tags vêm logo abaixo da pesquisa, antes do seletor secundário «Origem».
- **Tags:** atalhos numa única linha, ordenados por utilização, com as contagens da pesquisa e origem atuais. «Mais tags» abre uma lista pesquisável. A tag ativa vem primeiro, tem fundo verde e usa `aria-pressed`; mantém-se visível mesmo a zero e não substitui o segundo atalho quando há espaço. O `×` limpa apenas a tag; se isso recuperar resultados, o estado vazio propõe «Limpar tag». Cápsulas discretas nos cartões e na cifra. «Editar tags» fica em Mais opções e abre um modal com remoção individual, sugestões de tags existentes e colagem de várias tags por vírgulas.
- **Cartão de cifra:** título editorial, artista quando disponível e seta. Mostra o tom só se estiver declarado; nos restantes casos, mostra o ícone de nota. Drive e Locais distinguem-se pelo selo de origem.
- **Leitor:** folha sem quebra de linha, a uma ou duas colunas. «Acordes» alterna uma barra acima da folha que começa fechada em cada cifra. A barra mostra os acordes distintos da cifra no tom atual, por ordem de aparição. Os diagramas usam a afinação padrão, mostram as casas e distinguem cordas soltas das que não se tocam.
- **Ecrã inteiro:** o botão junto ao título troca as barras do leitor por uma faixa curta com o título e «Sair». A superfície da folha ocupa a largura disponível sem alterar o tom, o tamanho de letra ou as colunas. Entrar e sair preserva a passagem em leitura; `Escape` também fecha. O modo é da aplicação e funciona sem a API de ecrã inteiro do navegador.
- **Seletor de tom:** o botão central mostra o tom atual, com fundo âmbar quando há transposição. A grelha abre acima do rodapé no telefone ou abaixo da barra no iPad. O destino escolhido aplica-se imediatamente e fecha o painel. As etiquetas «Original» e «Atual» distinguem os estados; o tom original selecionado conserva «Original» e o preenchimento do estado ativo. Sem tom declarado, o botão mostra os semitons e o painel oferece «Voltar a 0». Os ajustes de meio tom e de um tom ficam na barra.
- **Criação, captura e edição:** cartões tracejados para imagens (escolher ou fotografar) e PDFs, seguidos de «Criar manualmente» com contorno contínuo. A criação manual abre o editor vazio com artista, título e cifra obrigatórios. A pré-visualização da imagem e o editor ficam em superfícies separadas. A extração de PDF indica a página em processamento; o editor continua disponível se a extração falhar. Copiar e guardar ficam no cabeçalho; na criação, «Guardar no Drive» é uma opção adicional quando existe uma ligação e uma pasta selecionada.

## Do's and Don'ts

### Do:
- Dar prioridade à pesquisa no catálogo e à cifra no leitor.
- Manter visíveis o foco e os rótulos de estado, sem depender apenas da cor.

### Don't:
- Quebrar linhas ou alterar os espaços entre acordes e letra.
- Copiar dados, navegação de demonstração ou dependências de CDN dos protótipos.
