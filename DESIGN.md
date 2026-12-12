# Cifras — Folha de Palco

Uma folha de cifras legível à distância, com controlos táteis que não competem com a música. A referência visual é a documentação Folha de Palco e os quatro protótipos fornecidos (catálogo, leitor de telemóvel, leitor de iPad e importação por imagem). O produto continua a ser a PWA descrita em `PRODUCT.md`.

## Sistema visual

| Papel | Claro | Escuro |
|---|---|---|
| Fundo | Marfim `#FAF9F5` | Carvão `#121412` |
| Folha e cartões | `#FFFFFF` | `#1B1C1A` |
| Controlos e superfície elevada | `#F4F4F0` | `#292A28` |
| Ação, seleção e acordes | Verde-pinho `#083B25` | Verde-claro `#A0D2B2` |
| Drive e transposição ativa | Ocre `#9B4500` | Âmbar `#FFB68E` |
| Texto principal / secundário | `#1B1C1A` / `#414943` | `#E3E2DF` / `#C1C9C1` |

Títulos editoriais em Instrument Serif, interface em Instrument Sans e leitor/editor em Spline Sans Mono, com Courier New como fallback. As fontes estáticas, licenciadas sob SIL OFL, são servidas e guardadas offline pela app. O espaçamento segue incrementos de 4 px/8 px, com margens de 16 px no telemóvel e 24 px no iPad. Controlos com pelo menos 44 × 44 px, cantos de 10–12 px e sombras discretas reservadas aos painéis flutuantes. Respeitar a preferência de movimento reduzido.

## Aplicação

- **Catálogo:** título, estado offline, pesquisa e filtros com contagens reais. Cartões com título/artista e um selo de tom apenas quando o ficheiro o declara. As fontes de dados e opções ficam num painel que não desloca a lista.
- **Leitor:** a transposição fica ao polegar no telemóvel e junto dos controlos de leitura no iPad. Alterar o tom acende o indicador em âmbar e mantém os acordes realinhados sobre a letra. A folha não quebra linhas; o scroll horizontal preserva as cifras mais largas. `Mais…` abre sobre a folha, sem a empurrar.
- **Importação e edição:** escolha da imagem num cartão de captura e edição numa superfície separada, com campos lado a lado no iPad. Os campos e ações aparecem depois do OCR ou ao editar. Se o reconhecimento falhar, é possível preencher os campos manualmente. Guardar e copiar ficam no cabeçalho durante a edição.

Os protótipos orientam a interface, mas não fornecem estados de aplicação: a app não inclui os dados de exemplo, navegação inativa, Tailwind/CDN ou novos requisitos de rede.
