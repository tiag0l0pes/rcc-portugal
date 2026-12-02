(function () {
  'use strict';

  /* —— Constantes —— */
  var STORAGE_CIFRAS = 'cifras_data_v1';
  var STORAGE_SYNC_AT = 'cifras_sync_at_v1';
  var STORAGE_THEME = 'cifras_theme_v1';
  var STORAGE_TRANSPOSE = 'cifras_transpose_v1';
  var STORAGE_FONT = 'cifras_font_v1';
  var STORAGE_COLUMNS = 'cifras_columns_v1';
  var CIFRAS_URL = './cifras.json';
  var FONT_MIN = 12;
  var FONT_MAX = 32;
  var FONT_STEP = 2;
  var FONT_DEFAULT = 16;

  var NOTES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var NOTES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  var NOTE_TO_INDEX = {
    'C': 0, 'B#': 0,
    'C#': 1, 'Db': 1,
    'D': 2,
    'D#': 3, 'Eb': 3,
    'E': 4, 'Fb': 4,
    'F': 5, 'E#': 5,
    'F#': 6, 'Gb': 6,
    'G': 7,
    'G#': 8, 'Ab': 8,
    'A': 9,
    'A#': 10, 'Bb': 10,
    'B': 11, 'Cb': 11
  };

  /* Preferir bemóis quando o deslocamento global sugere tons "bemóis"
     (ex.: Bb, Eb, Ab, Db, Gb). Heurística: se o utilizador desceu tons,
     preferir bemóis; se subiu, sustenidos. */
  function preferFlats(semitones) {
    return semitones < 0;
  }

  /* Token de acorde: raiz (+ #/b) + sufixo + baixo opcional /raiz */
  var CHORD_TOKEN_RE = /^([A-G](?:#|b)?)((?:maj|min|m|dim|aug|sus|add|maj7|m7|sus2|sus4|dim7|aug7|[0-9]|[+°ø]|[b#])*)(?:\/([A-G](?:#|b)?))?$/;

  /* —— Estado —— */
  var state = {
    cifras: [],
    syncAt: null,
    theme: 'dark',
    view: 'list',
    currentId: null,
    transpose: 0,
    fontSize: FONT_DEFAULT,
    twoColumns: false,
    searchQuery: '',
    transposeMap: {}
  };

  /* —— DOM —— */
  var el = {};

  function cacheDom() {
    el.appTitle = document.getElementById('app-title');
    el.btnTheme = document.getElementById('btn-theme');
    el.btnSync = document.getElementById('btn-sync');
    el.syncStatus = document.getElementById('sync-status');
    el.listToolbar = document.getElementById('list-toolbar');
    el.songToolbar = document.getElementById('song-toolbar');
    el.searchInput = document.getElementById('search-input');
    el.btnBack = document.getElementById('btn-back');
    el.songTitleBar = document.getElementById('song-title');
    el.btnDownFull = document.getElementById('btn-down-full');
    el.btnDownHalf = document.getElementById('btn-down-half');
    el.btnUpHalf = document.getElementById('btn-up-half');
    el.btnUpFull = document.getElementById('btn-up-full');
    el.btnReset = document.getElementById('btn-reset');
    el.transposeIndicator = document.getElementById('transpose-indicator');
    el.btnFontDown = document.getElementById('btn-font-down');
    el.btnFontUp = document.getElementById('btn-font-up');
    el.btnColumns = document.getElementById('btn-columns');
    el.appMain = document.getElementById('app-main');
    el.viewList = document.getElementById('view-list');
    el.viewSong = document.getElementById('view-song');
    el.songList = document.getElementById('song-list');
    el.emptyList = document.getElementById('empty-list');
    el.songMeta = document.getElementById('song-meta');
    el.songBodyWrap = document.getElementById('song-body-wrap');
    el.songBody = document.getElementById('song-body');
    el.songBodyCol2 = document.getElementById('song-body-col2');
  }

  function updateSongLayoutClass() {
    if (!el.appMain) {
      return;
    }
    if (state.view === 'song' && state.twoColumns) {
      el.appMain.classList.add('is-song-two-columns');
    } else {
      el.appMain.classList.remove('is-song-two-columns');
    }
  }

  /* —— localStorage seguro —— */
  function storageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function storageRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      /* ignore */
    }
  }

  /* —— Tema —— */
  function applyTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', state.theme === 'dark' ? '#1a1a1a' : '#f5f5f0');
    }
    storageSet(STORAGE_THEME, state.theme);
  }

  function toggleTheme() {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  }

  /* —— Formatação de data —— */
  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatDateTime(isoOrMs) {
    var d = new Date(isoOrMs);
    if (isNaN(d.getTime())) {
      return '—';
    }
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function updateSyncStatus() {
    var count = state.cifras.length;
    if (state.syncAt) {
      el.syncStatus.textContent = 'Guardadas ' + count + ' cifras offline em ' + formatDateTime(state.syncAt);
    } else if (count > 0) {
      el.syncStatus.textContent = count + ' cifras em memória (ainda sem sincronização registada)';
    } else {
      el.syncStatus.textContent = 'Sem cifras offline. Carrega "Sincronizar Offline".';
    }
  }

  /* —— Persistência de cifras —— */
  function saveCifrasToStorage(cifras, syncAt) {
    storageSet(STORAGE_CIFRAS, JSON.stringify(cifras));
    storageSet(STORAGE_SYNC_AT, syncAt);
  }

  function loadCifrasFromStorage() {
    var raw = storageGet(STORAGE_CIFRAS);
    var syncAt = storageGet(STORAGE_SYNC_AT);
    if (!raw) {
      return { cifras: [], syncAt: null };
    }
    try {
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return { cifras: [], syncAt: null };
      }
      return { cifras: parsed, syncAt: syncAt || null };
    } catch (e) {
      return { cifras: [], syncAt: null };
    }
  }

  /* —— Transposição persistente por música —— */
  function loadTransposeMap() {
    var raw = storageGet(STORAGE_TRANSPOSE);
    if (!raw) {
      return {};
    }
    try {
      var obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') {
        return obj;
      }
    } catch (e) {
      /* ignore */
    }
    return {};
  }

  function saveTransposeMap() {
    storageSet(STORAGE_TRANSPOSE, JSON.stringify(state.transposeMap));
  }

  function getSavedTranspose(id) {
    if (Object.prototype.hasOwnProperty.call(state.transposeMap, id)) {
      var n = Number(state.transposeMap[id]);
      return isNaN(n) ? 0 : n;
    }
    return 0;
  }

  function setSavedTranspose(id, semitones) {
    if (semitones === 0) {
      delete state.transposeMap[id];
    } else {
      state.transposeMap[id] = semitones;
    }
    saveTransposeMap();
  }

  /* —— Motor de transposição —— */
  function normalizeNoteIndex(note) {
    if (!note) {
      return null;
    }
    if (Object.prototype.hasOwnProperty.call(NOTE_TO_INDEX, note)) {
      return NOTE_TO_INDEX[note];
    }
    return null;
  }

  function noteFromIndex(index, useFlats) {
    var i = ((index % 12) + 12) % 12;
    return useFlats ? NOTES_FLAT[i] : NOTES_SHARP[i];
  }

  function transposeNote(note, semitones, useFlats) {
    var idx = normalizeNoteIndex(note);
    if (idx === null) {
      return note;
    }
    return noteFromIndex(idx + semitones, useFlats);
  }

  function transposeChordToken(token, semitones, useFlats) {
    var m = CHORD_TOKEN_RE.exec(token);
    if (!m) {
      return token;
    }
    var root = transposeNote(m[1], semitones, useFlats);
    var suffix = m[2] || '';
    var bass = m[3] ? '/' + transposeNote(m[3], semitones, useFlats) : '';
    return root + suffix + bass;
  }

  /**
   * Heurística: uma linha é de acordes se, após remover tokens de acorde
   * válidos e espaços, sobrar pouco ou nenhum texto "de letra".
   * Evita transpor "A", "E", "Do", "Sol" no meio da letra.
   */
  function isChordLine(line) {
    if (!line || !line.trim()) {
      return false;
    }
    /* Linhas só com espaços e pontuação residual não contam */
    var trimmed = line.trim();
    if (/^[-=_*]{3,}$/.test(trimmed)) {
      return false;
    }

    var tokens = trimmed.split(/\s+/);
    if (tokens.length === 0) {
      return false;
    }

    var chordCount = 0;
    var nonChordCount = 0;
    var i;
    for (i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      /* Ignorar marcadores comuns de estrutura */
      if (/^\[.*\]$/.test(t) || /^(Intro|Verse|Chorus|Ponte|Solo|Outro|Bridge|Refr[aã]o|Estrofe):?$/i.test(t)) {
        continue;
      }
      if (CHORD_TOKEN_RE.test(t)) {
        chordCount += 1;
      } else {
        nonChordCount += 1;
      }
    }

    if (chordCount === 0) {
      return false;
    }
    /* Maioria dos tokens tem de ser acordes; permite 1 marcador residual */
    return nonChordCount === 0 || (chordCount >= 1 && nonChordCount <= 1 && chordCount >= nonChordCount);
  }

  /**
   * Transpõe uma linha de acordes preservando espaços (alinhamento monoespaçado).
   * Percorre a linha carácter a carácter e substitui tokens de acorde in-place
   * ajustando espaços à direita quando o comprimento muda.
   */
  function transposeChordLine(line, semitones, useFlats) {
    if (semitones === 0) {
      return line;
    }

    var result = '';
    var i = 0;
    var len = line.length;

    while (i < len) {
      var ch = line.charAt(i);
      if (ch === ' ' || ch === '\t') {
        result += ch;
        i += 1;
        continue;
      }

      /* Extrair token contínuo (sem espaços) */
      var start = i;
      while (i < len && line.charAt(i) !== ' ' && line.charAt(i) !== '\t') {
        i += 1;
      }
      var token = line.substring(start, i);
      var transposed = transposeChordToken(token, semitones, useFlats);

      if (transposed.length === token.length) {
        result += transposed;
      } else if (transposed.length < token.length) {
        /* Preencher com espaços à direita para manter colunas */
        result += transposed;
        var pad = token.length - transposed.length;
        var p;
        for (p = 0; p < pad; p++) {
          result += ' ';
        }
      } else {
        /* Acorde ficou mais longo: escrever e consumir espaços seguintes se existirem */
        result += transposed;
        var extra = transposed.length - token.length;
        while (extra > 0 && i < len && (line.charAt(i) === ' ' || line.charAt(i) === '\t')) {
          i += 1;
          extra -= 1;
        }
      }
    }

    return result;
  }

  function transposeSongContent(content, semitones) {
    if (!content) {
      return '';
    }
    if (semitones === 0) {
      return content;
    }
    var useFlats = preferFlats(semitones);
    var lines = content.split('\n');
    var out = [];
    var i;
    for (i = 0; i < lines.length; i++) {
      if (isChordLine(lines[i])) {
        out.push(transposeChordLine(lines[i], semitones, useFlats));
      } else {
        out.push(lines[i]);
      }
    }
    return out.join('\n');
  }

  /* —— Fonte —— */
  function applyFontSize(size) {
    var s = Number(size);
    if (isNaN(s)) {
      s = FONT_DEFAULT;
    }
    if (s < FONT_MIN) {
      s = FONT_MIN;
    }
    if (s > FONT_MAX) {
      s = FONT_MAX;
    }
    state.fontSize = s;
    document.documentElement.style.setProperty('--font-song', s + 'px');
    storageSet(STORAGE_FONT, String(s));
  }

  /* —— Duas colunas —— */
  function applyTwoColumns(enabled) {
    state.twoColumns = !!enabled;
    if (el.songBodyWrap) {
      if (state.twoColumns) {
        el.songBodyWrap.classList.add('is-two-columns');
      } else {
        el.songBodyWrap.classList.remove('is-two-columns');
      }
    }
    if (el.btnColumns) {
      el.btnColumns.setAttribute('aria-pressed', state.twoColumns ? 'true' : 'false');
      if (state.twoColumns) {
        el.btnColumns.classList.add('is-active');
      } else {
        el.btnColumns.classList.remove('is-active');
      }
    }
    updateSongLayoutClass();
    storageSet(STORAGE_COLUMNS, state.twoColumns ? '1' : '0');
  }

  function toggleTwoColumns() {
    applyTwoColumns(!state.twoColumns);
    if (state.view === 'song' && state.currentId) {
      renderSongBody();
    }
  }

  /**
   * Parte as linhas perto do meio, preferindo uma linha em branco
   * (ou início de secção) e evitando cortar entre acordes e letra.
   */
  function findColumnSplitIndex(lines) {
    var total = lines.length;
    if (total < 4) {
      return total;
    }

    var mid = Math.floor(total / 2);
    var blankBonus = Math.max(6, Math.floor(total / 5));
    var sectionBonus = Math.max(3, Math.floor(total / 10));
    var best = -1;
    var bestScore = Infinity;
    var i;

    for (i = 1; i < total; i++) {
      var prev = lines[i - 1];
      var curr = lines[i];
      var prevTrim = prev.replace(/^\s+|\s+$/g, '');
      var currTrim = curr.replace(/^\s+|\s+$/g, '');
      var isBlankBoundary = prevTrim === '';
      var isSectionStart = /^\[.+\]$/.test(currTrim);
      var splitsChordLyric = isChordLine(prev) && currTrim !== '';

      if (splitsChordLyric) {
        continue;
      }

      var score = Math.abs(i - mid);
      if (isBlankBoundary) {
        score -= blankBonus;
      }
      if (isSectionStart) {
        score -= sectionBonus;
      }

      if (best === -1 || score < bestScore) {
        best = i;
        bestScore = score;
      }
    }

    if (best === -1) {
      return mid;
    }
    return best;
  }

  function linesToChordHtml(lines) {
    var html = [];
    var i;
    for (i = 0; i < lines.length; i++) {
      var line = lines[i];
      var escaped = escapeHtml(line);
      if (isChordLine(line)) {
        html.push('<span class="chord-line">' + escaped + '</span>');
      } else {
        html.push(escaped);
      }
    }
    return html.join('\n');
  }

  /* —— Render lista —— */
  function normalizeSearch(s) {
    return String(s || '').toLowerCase().replace(/^\s+|\s+$/g, '');
  }

  function filteredCifras() {
    var q = normalizeSearch(state.searchQuery);
    if (!q) {
      return state.cifras.slice();
    }
    var result = [];
    var i;
    for (i = 0; i < state.cifras.length; i++) {
      var c = state.cifras[i];
      var title = normalizeSearch(c.title);
      var artist = normalizeSearch(c.artist);
      if (title.indexOf(q) !== -1 || artist.indexOf(q) !== -1) {
        result.push(c);
      }
    }
    return result;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderList() {
    var items = filteredCifras();
    el.songList.innerHTML = '';

    if (items.length === 0) {
      el.emptyList.hidden = false;
      return;
    }
    el.emptyList.hidden = true;

    var i;
    for (i = 0; i < items.length; i++) {
      (function (cifra) {
        var li = document.createElement('li');
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'song-list-item';
        btn.setAttribute('data-id', cifra.id);
        btn.innerHTML =
          '<span class="song-list-title">' + escapeHtml(cifra.title || cifra.id) + '</span>' +
          '<span class="song-list-artist">' + escapeHtml(cifra.artist || '—') + '</span>';
        btn.addEventListener('click', function () {
          openSong(cifra.id);
        });
        li.appendChild(btn);
        el.songList.appendChild(li);
      })(items[i]);
    }
  }

  /* —— Render cifra —— */
  function findCifraById(id) {
    var i;
    for (i = 0; i < state.cifras.length; i++) {
      if (state.cifras[i].id === id) {
        return state.cifras[i];
      }
    }
    return null;
  }

  function formatTransposeLabel(n) {
    if (n === 0) {
      return '0';
    }
    return (n > 0 ? '+' : '') + String(n);
  }

  function updateTransposeIndicator() {
    el.transposeIndicator.textContent = formatTransposeLabel(state.transpose);
  }

  function renderSongBody() {
    var cifra = findCifraById(state.currentId);
    if (!cifra) {
      el.songBody.textContent = '';
      el.songBodyCol2.textContent = '';
      el.songBodyCol2.hidden = true;
      return;
    }
    var content = transposeSongContent(cifra.content || '', state.transpose);
    var lines = content.split('\n');

    if (state.twoColumns) {
      var splitAt = findColumnSplitIndex(lines);
      var left = lines.slice(0, splitAt);
      var right = lines.slice(splitAt);
      /* Remover linha em branco inicial da coluna direita (já separa visualmente) */
      if (right.length > 0 && right[0].replace(/^\s+|\s+$/g, '') === '') {
        right = right.slice(1);
      }
      el.songBody.innerHTML = linesToChordHtml(left);
      el.songBodyCol2.innerHTML = linesToChordHtml(right);
      el.songBodyCol2.hidden = false;
    } else {
      el.songBody.innerHTML = linesToChordHtml(lines);
      el.songBodyCol2.textContent = '';
      el.songBodyCol2.hidden = true;
    }
  }

  function openSong(id) {
    var cifra = findCifraById(id);
    if (!cifra) {
      return;
    }
    state.view = 'song';
    state.currentId = id;
    state.transpose = getSavedTranspose(id);

    el.listToolbar.hidden = true;
    el.songToolbar.hidden = false;
    el.viewList.hidden = true;
    el.viewSong.hidden = false;

    el.songTitleBar.textContent = cifra.title || id;
    el.songMeta.innerHTML =
      '<h2 class="song-meta-title">' + escapeHtml(cifra.title || id) + '</h2>' +
      '<p class="song-meta-artist">' + escapeHtml(cifra.artist || '') + '</p>';

    updateTransposeIndicator();
    updateSongLayoutClass();
    renderSongBody();
    window.scrollTo(0, 0);
  }

  function showList() {
    state.view = 'list';
    state.currentId = null;
    el.listToolbar.hidden = false;
    el.songToolbar.hidden = true;
    el.viewList.hidden = false;
    el.viewSong.hidden = true;
    updateSongLayoutClass();
    renderList();
  }

  function changeTranspose(delta) {
    if (!state.currentId) {
      return;
    }
    state.transpose = state.transpose + delta;
    /* Normalizar para intervalo -11..+11 visualmente útil, mas permitir qualquer */
    if (state.transpose > 11) {
      state.transpose = state.transpose - 12;
    } else if (state.transpose < -11) {
      state.transpose = state.transpose + 12;
    }
    setSavedTranspose(state.currentId, state.transpose);
    updateTransposeIndicator();
    renderSongBody();
  }

  function resetTranspose() {
    if (!state.currentId) {
      return;
    }
    state.transpose = 0;
    setSavedTranspose(state.currentId, 0);
    updateTransposeIndicator();
    renderSongBody();
  }

  /* —— Sincronização —— */
  function applyCifrasData(cifras, syncAt) {
    state.cifras = Array.isArray(cifras) ? cifras : [];
    state.syncAt = syncAt || null;
    /* Ordenar por artista, depois título */
    state.cifras.sort(function (a, b) {
      var aa = (a.artist || '').toLowerCase();
      var bb = (b.artist || '').toLowerCase();
      if (aa < bb) {
        return -1;
      }
      if (aa > bb) {
        return 1;
      }
      var ta = (a.title || '').toLowerCase();
      var tb = (b.title || '').toLowerCase();
      if (ta < tb) {
        return -1;
      }
      if (ta > tb) {
        return 1;
      }
      return 0;
    });
    updateSyncStatus();
    if (state.view === 'list') {
      renderList();
    } else if (state.currentId) {
      if (!findCifraById(state.currentId)) {
        showList();
      } else {
        renderSongBody();
      }
    }
  }

  function syncOffline() {
    el.btnSync.classList.add('is-busy');
    el.btnSync.textContent = 'A sincronizar…';
    el.syncStatus.textContent = 'A obter cifras atualizadas…';

    var url = CIFRAS_URL + '?t=' + String(Date.now());
    var syncAt = new Date().toISOString();

    return fetch(url, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) {
          throw new Error('HTTP ' + res.status);
        }
        return res.json();
      })
      .then(function (data) {
        var cifras = Array.isArray(data) ? data : (data && data.cifras ? data.cifras : []);
        saveCifrasToStorage(cifras, syncAt);
        applyCifrasData(cifras, syncAt);
        el.btnSync.classList.remove('is-busy');
        el.btnSync.textContent = 'Sincronizar Offline';
      })
      .catch(function (err) {
        el.btnSync.classList.remove('is-busy');
        el.btnSync.textContent = 'Sincronizar Offline';
        /* Manter dados locais se existirem */
        if (state.cifras.length > 0) {
          el.syncStatus.textContent = 'Falha na rede. A usar ' + state.cifras.length +
            ' cifras offline' + (state.syncAt ? ' (de ' + formatDateTime(state.syncAt) + ')' : '') + '.';
        } else {
          el.syncStatus.textContent = 'Não foi possível sincronizar. Verifica a ligação.';
        }
        console.warn('Sync failed:', err);
      });
  }

  /* —— Service Worker —— */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      return;
    }
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function (err) {
        console.warn('SW registration failed:', err);
      });
    });
  }

  /* —— Eventos —— */
  function bindEvents() {
    el.btnTheme.addEventListener('click', toggleTheme);
    el.btnSync.addEventListener('click', function () {
      syncOffline();
    });
    el.btnBack.addEventListener('click', showList);
    el.btnDownFull.addEventListener('click', function () {
      changeTranspose(-2);
    });
    el.btnDownHalf.addEventListener('click', function () {
      changeTranspose(-1);
    });
    el.btnUpHalf.addEventListener('click', function () {
      changeTranspose(1);
    });
    el.btnUpFull.addEventListener('click', function () {
      changeTranspose(2);
    });
    el.btnReset.addEventListener('click', resetTranspose);
    el.btnFontDown.addEventListener('click', function () {
      applyFontSize(state.fontSize - FONT_STEP);
    });
    el.btnFontUp.addEventListener('click', function () {
      applyFontSize(state.fontSize + FONT_STEP);
    });
    el.btnColumns.addEventListener('click', toggleTwoColumns);

    var searchTimer = null;
    el.searchInput.addEventListener('input', function () {
      var value = el.searchInput.value;
      if (searchTimer) {
        clearTimeout(searchTimer);
      }
      searchTimer = setTimeout(function () {
        state.searchQuery = value;
        renderList();
      }, 120);
    });
  }

  /* —— Boot —— */
  function init() {
    cacheDom();

    var savedTheme = storageGet(STORAGE_THEME);
    applyTheme(savedTheme === 'light' ? 'light' : 'dark');

    var savedFont = storageGet(STORAGE_FONT);
    applyFontSize(savedFont ? Number(savedFont) : FONT_DEFAULT);

    applyTwoColumns(storageGet(STORAGE_COLUMNS) === '1');

    state.transposeMap = loadTransposeMap();

    var local = loadCifrasFromStorage();
    applyCifrasData(local.cifras, local.syncAt);
    showList();
    bindEvents();
    registerServiceWorker();

    /* Tentar sync automático na abertura (não bloqueia UI) */
    syncOffline();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
