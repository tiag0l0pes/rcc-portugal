# AGENTS.md — PWA de Cifras Offline (iPad mini 3 / iOS 12)

## Objetivo
Aplicação web estática (PWA) alojada em GitHub Pages para consultar cifras de guitarra/viola a partir do próprio repositório GitHub, guardar localmente para acesso 100% offline e transpor tons (semitons +/-).

## Compatibilidade Obrigatória (Safari iOS 12.5.x)
- **Target JavaScript:** ES2017/ES2018 estrito. **PROIBIDO** usar optional chaining (`?.`), nullish coalescing (`??`), logical assignment (`||=`, `&&=`), `Array.prototype.flatMap`, `Object.fromEntries`, `String.prototype.replaceAll`, regex lookbehind, ou top-level `await`.
- **Sem frameworks pesados ou build complexo:** Usar HTML5, CSS3 e Vanilla JavaScript (ES5/ES2017) sem necessidade de bundler, para evitar problemas de transpilação e facilitar o cache estático.
- **CSS:** Evitar `gap` em flexbox (não suportado no Safari iOS 12; usar `margin` entre elementos) e evitar `aspect-ratio` ou `clamp()`.
- **Caminhos relativos obrigatórios:** O site corre numa subpasta do GitHub Pages (`https://<user>.github.io/<repo>/`). Usar sempre caminhos relativos (`./manifest.json`, `./sw.js`, `./cifras.json`, `./icons/...`), **nunca** caminhos absolutos começados por `/`.

## Arquitetura Offline (iOS 12)
- **Service Worker (`./sw.js`):** Cache-first para o app shell (`index.html`, `styles.css`, `app.js`, `manifest.json`, ícones) e network-first com fallback para cache em `cifras.json`. Incrementar versão de cache facilmente.
- **Persistência dupla:** Além do Service Worker, guardar sempre o conteúdo de `cifras.json` e a data da última sincronização em `localStorage` (com fallback seguro em `try/catch`), pois o iOS 12 pode limpar caches do Service Worker se houver falta de espaço.
- **Controlo explícito:** Incluir botão visível **"Sincronizar / Guardar Offline"** que força a leitura atualizada de `./cifras.json?t=<timestamp>`, grava no `localStorage` e atualiza o estado visual (ex.: "Guardadas X cifras offline em DD/MM/AAAA HH:MM").
- **Cifras locais (OCR):** Entradas extraídas de imagem ficam em `localStorage` (`cifras_local_v1`), separadas do catálogo do repo, e sobrevivem ao sync. Motor OCR: Tesseract.js vendido em `./vendor/tesseract/` (carregamento on-demand). Exportar/copiar `.txt` para depois adicionar a `cifras/` no repositório.
- **Google Drive (terceira fonte):** Ler/escrever `.txt` numa pasta configurável, ao lado do repo e das cifras locais.
  - Auth: **Google Identity Services Token Client** (popup) → `access_token` no browser, **sem** `client_secret` e sem troca de authorization code (o cliente Web do Google exige secret nesse fluxo). Scope: `https://www.googleapis.com/auth/drive`.
  - Módulo `./drive.js` + Client ID default em `./drive-config.js`. UI: **Ligar Drive** (GIS + picker de pastas) e ⚙ para o Client ID.
  - Cache offline: `cifras_drive_v1` + `cifras_drive_sync_at_v1`. Sem `refresh_token`: ao expirar, o utilizador volta a clicar **Ligar Drive**.
  - Google Cloud: activar Drive API; OAuth client **Web**; **Authorized JavaScript origins** = origin do GitHub Pages (ex. `https://<user>.github.io`). Em consent **Testing**, email em Test users.
  - Nota: GIS pode não funcionar em Safari iOS 12 muito antigo; Chrome/Edge/Safari recentes OK.

## Regras de Domínio (Cifras e Transposição)
- **Formato dos ficheiros:** Ficheiros `.txt` dentro da pasta `./cifras/`.
  - Primeira linha opcional de metadados ou nome do ficheiro no formato `Artista - Titulo.txt`.
  - Acordes posicionados na linha imediatamente acima da letra correspondente.
- **Alinhamento:** Renderizar a cifra com `Spline Sans Mono` local, seguida de `'Courier New', Courier, monospace` como fallback, e `white-space: pre` (com scroll horizontal se necessário) para nunca desalinhar os acordes da letra. Ver `DESIGN.md`.
- **Motor de transposição:**
  - Suportar notação internacional (`C, D, E, F, G, A, B`) e portuguesa (`Do/Dó, Re/Ré, Mi, Fa/Fá, Sol, La/Lá, Si`), sustenidos (`#`) e bemóis (`b`), acordes menores (`m`, ex.: `Mim`, `Sim`), sétimas (`7`, `maj7`, `m7`), suspensos/aumentados/diminutos (`sus2`, `sus4`, `dim`, `aug`, `add9`, `6`, `9`, etc.), baixos invertidos (ex.: `C/G`, `Re/La`, `Bb/D`) e acordes entre parênteses (ex.: `(Sim) (Mim)La7`). A transposição preserva o idioma da raiz original (PT continua PT, EN continua EN).
  - Identificar apenas linhas que sejam efetivamente linhas de acordes (evitar alterar palavras da letra como "A", "E", "Do", "Sol" no meio do texto).
  - Controlos de transposição ao alcance: `−1` / `−½`, botão central com o tom atual e `+½` / `+1`. O botão central abre os 12 destinos, preserva a notação e o modo da cifra e assinala o tom `Original` dentro da grelha. Sem tom declarado, mostra o deslocamento e abre a ação `Voltar a 0`. A barra fica fixa em baixo no telemóvel e junta-se aos controlos de leitura (`A−` / `A+` e `Colunas`) no cabeçalho do iPad.

## Automação GitHub Actions
- Workflow em `.github/workflows/deploy.yml` acionado em `push` para `main` (especialmente alterações em `cifras/**` ou ficheiros da app).
- Gera automaticamente `cifras.json` a partir de todos os `.txt` na pasta `cifras/` (usando Node.js ou Python nativo do runner, sem dependências externas) e publica o site no **GitHub Pages** via `actions/deploy-pages`.