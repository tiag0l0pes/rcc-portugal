(function () {
  'use strict';

  /* —— Constantes —— */
  var STORAGE_CIFRAS = 'cifras_data_v1';
  var STORAGE_LOCAL_CIFRAS = 'cifras_local_v1';
  var STORAGE_DRIVE_CIFRAS = 'cifras_drive_v1';
  var STORAGE_SYNC_AT = 'cifras_sync_at_v1';
  var STORAGE_DRIVE_SYNC_AT = 'cifras_drive_sync_at_v1';
  var STORAGE_THEME = 'cifras_theme_v1';
  var LEGACY_TRANSPOSE = 'cifras_transpose_v1';
  var readingKeys = window.CifrasReadingKeys;
  var STORAGE_FONT = 'cifras_font_v1';
  var STORAGE_COLUMNS = 'cifras_columns_v1';
  var STORAGE_TAGS = 'cifra-pocket-tags.json';
  var STORAGE_TAG_DEVICE = 'cifras_tag_device_v1';
  var tags = window.CifrasTags;
  var songKey = window.CifrasSongKey;
  var CIFRAS_URL = './cifras.json';
  var TESSERACT_SCRIPT = './vendor/tesseract/tesseract.min.js';
  var OCR_LANG = 'por';
  var OCR_MAX_SIDE = 1600;
  var FONT_MIN = 12;
  var FONT_MAX = 32;
  var FONT_STEP = 2;
  var FONT_DEFAULT = 16;

  var NOTES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var NOTES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  var PT_NOTES_SHARP = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
  var PT_NOTES_FLAT = ['Do', 'Reb', 'Re', 'Mib', 'Mi', 'Fa', 'Solb', 'Sol', 'Lab', 'La', 'Sib', 'Si'];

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

  var CHORD_SUFFIX_PIECE_RE = /^(maj|min|dim|aug|sus|add|omit|no|alt|Maj|[mM0-9+°ºøΔb#♭♯-])/;

  function charEqualsIgnoreCase(ch, target) {
    if (!ch) {
      return false;
    }
    return ch.toLowerCase() === target.toLowerCase();
  }

  function isAccentA(ch) {
    return ch === 'á' || ch === 'Á' || ch === 'à' || ch === 'À';
  }

  function isAccentE(ch) {
    return ch === 'é' || ch === 'É';
  }

  function isAccentO(ch) {
    return ch === 'ó' || ch === 'Ó';
  }

  function isUppercaseLetter(ch) {
    if (!ch) {
      return false;
    }
    /* Maiúscula se toLowerCase() diferir (inclui Á É Ó, etc.) */
    return ch !== ch.toLowerCase();
  }

  /**
   * Raiz portuguesa (Do/Dó, Re/Ré, Mi, Fa/Fá, Sol, La/Lá, Si).
   * Exige maiúscula inicial (como EN) para não apanhar "sol"/"la" na letra.
   * "Fat" é aceite como alias OCR/escrito de Fa#.
   */
  function matchPtRoot(str) {
    if (!str) {
      return null;
    }
    var c0 = str.charAt(0);
    if (!isUppercaseLetter(c0)) {
      return null;
    }
    if (str.length >= 3 && str.substring(0, 3).toLowerCase() === 'fat') {
      return { index: 6, length: 3 };
    }
    var c1 = str.charAt(1);
    if (str.length >= 3 && str.substring(0, 3).toLowerCase() === 'sol') {
      return { index: 7, length: 3 };
    }
    if (charEqualsIgnoreCase(c0, 'd') && (charEqualsIgnoreCase(c1, 'o') || isAccentO(c1))) {
      return { index: 0, length: 2 };
    }
    if (charEqualsIgnoreCase(c0, 'r') && (charEqualsIgnoreCase(c1, 'e') || isAccentE(c1))) {
      return { index: 2, length: 2 };
    }
    if (charEqualsIgnoreCase(c0, 'm') && charEqualsIgnoreCase(c1, 'i')) {
      return { index: 4, length: 2 };
    }
    if (charEqualsIgnoreCase(c0, 'f') && (charEqualsIgnoreCase(c1, 'a') || isAccentA(c1))) {
      return { index: 5, length: 2 };
    }
    if (charEqualsIgnoreCase(c0, 'l') && (charEqualsIgnoreCase(c1, 'a') || isAccentA(c1))) {
      return { index: 9, length: 2 };
    }
    if (charEqualsIgnoreCase(c0, 's') && charEqualsIgnoreCase(c1, 'i')) {
      return { index: 11, length: 2 };
    }
    return null;
  }

  /**
   * Nota (EN ou PT) no início de str: { index, length, lang } ou null.
   * PT tem prioridade em raízes multi-letra (ex.: "Do" ≠ "D" + "o").
   */
  function parseNote(str) {
    if (!str) {
      return null;
    }

    var pt = matchPtRoot(str);
    if (pt) {
      var ptPos = pt.length;
      var ptIndex = pt.index;
      /* Fat já incorpora o # (Fa#) — não consumir acidente extra */
      if (str.substring(0, 3).toLowerCase() !== 'fat') {
        if (/[#♯]/.test(str.charAt(ptPos))) {
          ptIndex = (ptIndex + 1) % 12;
          ptPos += 1;
        } else if (/[b♭]/.test(str.charAt(ptPos))) {
          ptIndex = (ptIndex + 11) % 12;
          ptPos += 1;
        }
      }
      return { index: ptIndex, length: ptPos, lang: 'pt' };
    }

    var enChar = str.charAt(0);
    if (enChar < 'A' || enChar > 'G') {
      return null;
    }
    var enName = enChar;
    var enPos = 1;
    if (/[#b♯♭]/.test(str.charAt(1))) {
      enName += str.charAt(1).replace('♯', '#').replace('♭', 'b');
      enPos = 2;
    }
    if (!Object.prototype.hasOwnProperty.call(NOTE_TO_INDEX, enName)) {
      return null;
    }
    return { index: NOTE_TO_INDEX[enName], length: enPos, lang: 'en' };
  }

  function parseChordSuffix(str) {
    var suffix = '';
    var rest = str;
    var m;
    while (rest) {
      m = /^((?:6\/9|7\/(?:13|11|9|4)))/.exec(rest);
      if (!m && rest.charAt(0) === '(') {
        var group = /^(\([^()]+\))/.exec(rest);
        if (group && group[1].slice(1, -1).split(',').every(function (modifier) {
          var parsed = parseChordSuffix(modifier);
          return parsed.suffix && !parsed.rest;
        })) {
          m = group;
        }
      }
      m = m || CHORD_SUFFIX_PIECE_RE.exec(rest);
      if (!m) {
        break;
      }
      suffix += m[1];
      rest = rest.substring(m[1].length);
    }
    return { suffix: suffix, rest: rest };
  }

  /**
   * Acorde completo EN/PT: raiz (+ #/b) + sufixo + baixo opcional /raiz.
   * Exemplos: Am, C#m7, Re, Mim, La7, Sib/Re, Fa#m, (sem parênteses aqui).
   */
  function parseChord(str) {
    if (!str) {
      return null;
    }
    var root = parseNote(str);
    if (!root) {
      return null;
    }
    var afterRoot = str.substring(root.length);
    var suf = parseChordSuffix(afterRoot);
    var rest = suf.rest;
    var bass = null;

    if (rest.charAt(0) === '/') {
      var bassNote = parseNote(rest.substring(1));
      if (!bassNote || bassNote.length !== rest.length - 1) {
        return null;
      }
      bass = bassNote;
      rest = '';
    }

    if (rest.length > 0) {
      return null;
    }

    return {
      rootIndex: root.index,
      lang: root.lang,
      suffix: suf.suffix,
      bass: bass
    };
  }

  function isChordTokenText(str) {
    return !!parseChord(str);
  }

  function closingParen(text, start) {
    var depth = 1;
    for (var i = start + 1; i < text.length; i++) {
      if (text.charAt(i) === '(') depth += 1;
      if (text.charAt(i) === ')') depth -= 1;
      if (!depth) return i;
    }
    return -1;
  }

  /**
   * Percorre um token que pode ter acordes entre parênteses colados,
   * ex.: "(Sim)", "(Mim)La7", "Re7".
   */
  function forEachChordSegment(token, fn) {
    if (parseChord(token)) {
      fn(token, false);
      return;
    }
    var i = 0;
    var len = token.length;
    while (i < len) {
      if (token.charAt(i) === '(') {
        var close = closingParen(token, i);
        if (close === -1) {
          fn(token.substring(i), false);
          return;
        }
        fn(token.substring(i + 1, close), true);
        i = close + 1;
      } else {
        var next = token.indexOf('(', i);
        while (next !== -1) {
          var end = closingParen(token, next);
          if (end === -1 || !parseChord(token.slice(i, end + 1))) break;
          next = token.indexOf('(', end + 1);
        }
        var until = next === -1 ? len : next;
        fn(token.slice(i, until), false);
        i = until;
      }
    }
  }

  function classifyChordToken(token) {
    var chordCount = 0;
    var nonChordCount = 0;
    var saw = false;
    forEachChordSegment(token, function (seg) {
      if (!seg) {
        return;
      }
      saw = true;
      if (isChordTokenText(seg)) {
        chordCount += 1;
      } else {
        nonChordCount += 1;
      }
    });
    if (!saw && token) {
      nonChordCount = 1;
    }
    return { chordCount: chordCount, nonChordCount: nonChordCount };
  }

  /* —— Estado —— */
  var state = {
    repoCifras: [],
    driveCifras: [],
    localCifras: [],
    cifras: [],
    syncAt: null,
    driveSyncAt: null,
    repoMemoryOnly: false,
    repoStorageFailed: false,
    theme: 'dark',
    view: 'list',
    currentId: null,
    transpose: 0,
    songFullscreen: false,
    fontSize: FONT_DEFAULT,
    twoColumns: false,
    searchQuery: '',
    sourceFilter: 'all',
    tagFilter: '',
    tagFilterLabel: '',
    importBusy: false,
    driveBusy: false,
    folderPickerStack: [],
    importMode: 'add',
    editingId: null
  };

  var tesseractLoadPromise = null;
  var activeOcrWorker = null;
  var activePdfImport = null;
  var importSession = 0;
  var driveImportRevision = 0;
  var tagStore;
  var visibleTags = Object.create(null);
  var tagDraft = null;
  var tagSyncPromise = null;
  var tagSyncQueued = false;
  var tagFacets = [];
  var readingKeyStore;
  var legacyTransposes;
  var readingKeySyncTimer;
  var readingKeySyncPromise;
  var readingKeySyncQueued = false;
  var guitarShapes = [];
  var guitarShapeIndex = 0;
  var guitarOriginalChord = '';
  var guitarReadingAnchor = null;
  var fullscreenReading = null;
  var songKeyMenuLabel = '';

  /* —— DOM —— */
  var el = {};

  function cacheDom() {
    el.appHeader = document.getElementById('app-header');
    el.appTitle = document.getElementById('app-title');
    el.btnTheme = document.getElementById('btn-theme');
    el.btnSources = document.getElementById('btn-sources');
    el.btnSourcesClose = document.getElementById('btn-sources-close');
    el.sourcesPanel = document.getElementById('sources-panel');
    el.btnSync = document.getElementById('btn-sync');
    el.syncStatus = document.getElementById('sync-status');
    el.listToolbar = document.getElementById('list-toolbar');
    el.songToolbar = document.getElementById('song-toolbar');
    el.importToolbar = document.getElementById('import-toolbar');
    el.searchInput = document.getElementById('search-input');
    el.sourceFilters = document.getElementById('source-filters');
    el.sourceFilter = document.getElementById('source-filter');
    el.tagFilterRow = document.getElementById('tag-filter-row');
    el.tagShortcuts = document.getElementById('tag-shortcuts');
    el.btnMoreTags = document.getElementById('btn-more-tags');
    el.btnClearTagFilter = document.getElementById('btn-clear-tag-filter');
    el.tagPicker = document.getElementById('tag-picker');
    el.tagPickerSearch = document.getElementById('tag-picker-search');
    el.tagPickerResults = document.getElementById('tag-picker-results');
    el.tagPickerEmpty = document.getElementById('tag-picker-empty');
    el.songTags = document.getElementById('song-tags');
    el.btnEditTags = document.getElementById('btn-edit-tags');
    el.tagModal = document.getElementById('tag-modal');
    el.tagForm = document.getElementById('tag-form');
    el.tagSongTitle = document.getElementById('tag-song-title');
    el.tagInput = document.getElementById('tag-input');
    el.btnAddTag = document.getElementById('btn-add-tag');
    el.tagPreview = document.getElementById('tag-preview');
    el.tagSuggestions = document.getElementById('tag-suggestions');
    el.tagSuggestionsWrap = document.getElementById('tag-suggestions-wrap');
    el.tagEmptyHint = document.getElementById('tag-empty-hint');
    el.tagFormStatus = document.getElementById('tag-form-status');
    el.btnTagClose = document.getElementById('btn-tag-close');
    el.btnTagCancel = document.getElementById('btn-tag-cancel');
    el.tagsSyncStatus = document.getElementById('tags-sync-status');
    el.readingKeyStatus = document.getElementById('reading-key-status');
    el.btnImport = document.getElementById('btn-import');
    el.btnBack = document.getElementById('btn-back');
    el.songTitleBar = document.getElementById('song-title');
    el.songArtist = document.getElementById('song-artist');
    el.btnSongFullscreen = document.getElementById('btn-song-fullscreen');
    el.btnExitSongFullscreen = document.getElementById('btn-exit-song-fullscreen');
    el.songFullscreenBar = document.getElementById('song-fullscreen-bar');
    el.songFullscreenTitle = document.getElementById('song-fullscreen-title');
    el.songSource = document.getElementById('song-source');
    el.btnDownFull = document.getElementById('btn-down-full');
    el.btnDownHalf = document.getElementById('btn-down-half');
    el.btnUpHalf = document.getElementById('btn-up-half');
    el.btnUpFull = document.getElementById('btn-up-full');
    el.btnReset = document.getElementById('btn-reset');
    el.btnSongKey = document.getElementById('btn-song-key');
    el.songKeyPanel = document.getElementById('song-key-panel');
    el.songKeyTitle = document.getElementById('song-key-title');
    el.songKeyChoices = document.getElementById('song-key-choices');
    el.songKeyUnknown = document.getElementById('song-key-unknown');
    el.transposeIndicator = document.getElementById('transpose-indicator');
    el.transposeStatus = document.getElementById('transpose-status');
    el.btnFontDown = document.getElementById('btn-font-down');
    el.btnFontUp = document.getElementById('btn-font-up');
    el.btnColumns = document.getElementById('btn-columns');
    el.appMain = document.getElementById('app-main');
    el.viewList = document.getElementById('view-list');
    el.viewSong = document.getElementById('view-song');
    el.viewImport = document.getElementById('view-import');
    el.songList = document.getElementById('song-list');
    el.emptyList = document.getElementById('empty-list');
    el.emptyListMessage = document.getElementById('empty-list-message');
    el.btnEmptyAction = document.getElementById('btn-empty-action');
    el.songMoreWrap = document.getElementById('song-more-wrap');
    el.btnSongMore = document.getElementById('btn-song-more');
    el.songMorePanel = document.getElementById('song-more-panel');
    el.songLocalActions = document.getElementById('song-local-actions');
    el.btnEditLocal = document.getElementById('btn-edit-local');
    el.btnExportTxt = document.getElementById('btn-export-txt');
    el.btnDownloadTxt = document.getElementById('btn-download-txt');
    el.btnUploadDrive = document.getElementById('btn-upload-drive');
    el.btnDeleteLocal = document.getElementById('btn-delete-local');
    el.songDriveActions = document.getElementById('song-drive-actions');
    el.btnEditDrive = document.getElementById('btn-edit-drive');
    el.btnDriveReupload = document.getElementById('btn-drive-reupload');
    el.songBodyWrap = document.getElementById('song-body-wrap');
    el.btnGuitar = document.getElementById('btn-guitar');
    el.guitarPanel = document.getElementById('guitar-panel');
    el.guitarChoices = document.getElementById('guitar-choices');
    el.guitarScrollHint = document.getElementById('guitar-scroll-hint');
    el.guitarStatus = document.getElementById('guitar-status');
    el.guitarDiagram = document.getElementById('guitar-diagram');
    el.guitarDiagramTitle = document.getElementById('guitar-diagram-title');
    el.guitarDiagramDrawing = document.getElementById('guitar-diagram-drawing');
    el.guitarPosition = document.getElementById('guitar-position');
    el.btnGuitarNext = document.getElementById('btn-guitar-next');
    el.songBody = document.getElementById('song-body');
    el.songBodyCol2 = document.getElementById('song-body-col2');
    el.btnImportBack = document.getElementById('btn-import-back');
    el.importToolbarTitle = document.getElementById('import-toolbar-title');
    el.importForm = document.getElementById('import-form');
    el.importPickRow = document.getElementById('import-pick-row');
    el.importManualOption = document.getElementById('import-manual-option');
    el.btnCreateCifra = document.getElementById('btn-create-cifra');
    el.importManualHint = document.getElementById('import-manual-hint');
    el.btnPickImage = document.getElementById('btn-pick-image');
    el.importFile = document.getElementById('import-file');
    el.importPdfOption = document.getElementById('import-pdf-option');
    el.btnPickPdf = document.getElementById('btn-pick-pdf');
    el.importPdfFile = document.getElementById('import-pdf-file');
    el.importPreviewWrap = document.getElementById('import-preview-wrap');
    el.importPreview = document.getElementById('import-preview');
    el.importStatus = document.getElementById('import-status');
    el.importFields = document.getElementById('import-fields');
    el.importSaveActions = document.getElementById('import-save-actions');
    el.importArtist = document.getElementById('import-artist');
    el.importTitle = document.getElementById('import-title');
    el.importContent = document.getElementById('import-content');
    el.btnImportCancel = document.getElementById('btn-import-cancel');
    el.btnImportCopy = document.getElementById('btn-import-copy');
    el.btnImportSave = document.getElementById('btn-import-save');
    el.btnImportSaveDrive = document.getElementById('btn-import-save-drive');
    el.driveBar = document.getElementById('drive-bar');
    el.btnDriveMain = document.getElementById('btn-drive-main');
    el.btnDriveGear = document.getElementById('btn-drive-gear');
    el.driveSettings = document.getElementById('drive-settings');
    el.btnDriveAdvanced = document.getElementById('btn-drive-advanced');
    el.driveAdvanced = document.getElementById('drive-advanced');
    el.driveClientId = document.getElementById('drive-client-id');
    el.driveRedirectHint = document.getElementById('drive-redirect-hint');
    el.btnDriveSaveConfig = document.getElementById('btn-drive-save-config');
    el.btnDriveDisconnect = document.getElementById('btn-drive-disconnect');
    el.btnDriveSync = document.getElementById('btn-drive-sync');
    el.driveStatus = document.getElementById('drive-status');
    el.driveFolderModal = document.getElementById('drive-folder-modal');
    el.driveFolderPath = document.getElementById('drive-folder-path');
    el.driveFolderList = document.getElementById('drive-folder-list');
    el.driveFolderEmpty = document.getElementById('drive-folder-empty');
    el.btnDriveFolderClose = document.getElementById('btn-drive-folder-close');
    el.btnDriveFolderUp = document.getElementById('btn-drive-folder-up');
    el.btnDriveFolderUse = document.getElementById('btn-drive-folder-use');
  }

  function setAppMode(mode) {
    document.body.setAttribute('data-mode', mode);
    setSongFullscreen(false, false);
    closeSongKeyPanel(false);
    el.transposeStatus.textContent = '';
    if (mode !== 'list') {
      closeSourcesPanel();
      closeTagPicker();
    }
  }

  function closeSourcesPanel() {
    if (el.sourcesPanel) {
      el.sourcesPanel.hidden = true;
    }
    if (el.btnSources) {
      el.btnSources.setAttribute('aria-expanded', 'false');
    }
  }

  function openSourcesPanel() {
    el.sourcesPanel.hidden = false;
    el.btnSources.setAttribute('aria-expanded', 'true');
    el.btnSourcesClose.focus();
  }

  function dismissSourcesPanel() {
    closeSourcesPanel();
    el.btnSources.focus();
  }

  function toggleSourcesPanel() {
    if (el.sourcesPanel.hidden) {
      openSourcesPanel();
    } else {
      dismissSourcesPanel();
    }
  }

  function updateSongLayoutClass() {
    var twoCol = state.view === 'song' && state.twoColumns;
    if (el.appMain) {
      if (twoCol) {
        el.appMain.classList.add('is-song-two-columns');
      } else {
        el.appMain.classList.remove('is-song-two-columns');
      }
    }
    if (twoCol) {
      document.body.classList.add('is-song-two-columns');
    } else {
      document.body.classList.remove('is-song-two-columns');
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
  function updateThemeButtonLabel() {
    if (!el.btnTheme) {
      return;
    }
    var nextIsLight = state.theme === 'dark';
    var label = nextIsLight ? 'Tema claro' : 'Tema escuro';
    el.btnTheme.textContent = label;
    el.btnTheme.setAttribute('title', 'Mudar para ' + (nextIsLight ? 'tema claro' : 'tema escuro'));
    el.btnTheme.setAttribute('aria-label', 'Mudar para ' + (nextIsLight ? 'tema claro' : 'tema escuro'));
  }

  function applyTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', state.theme === 'dark' ? '#121412' : '#faf9f5');
    }
    storageSet(STORAGE_THEME, state.theme);
    updateThemeButtonLabel();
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
    var repoCount = state.repoMemoryOnly ? 0 : state.repoCifras.length;
    var driveCount = state.driveCifras.length;
    var localCount = state.localCifras.length;
    var parts = [];
    if (repoCount > 0) {
      parts.push(repoCount + ' do catálogo');
    }
    if (driveCount > 0) {
      parts.push(driveCount + ' do Drive');
    }
    if (localCount > 0) {
      parts.push(localCount + (localCount === 1 ? ' local' : ' locais'));
    }
    var joined = parts.join(' + ');
    var syncAt = [state.syncAt, state.driveSyncAt].filter(Boolean).sort().pop();
    var summary = joined ? joined + ' offline' + (syncAt ? ' · ' + formatDateTime(syncAt) : '')
      : 'Sem cifras guardadas offline.';
    if (state.repoStorageFailed) {
      setSyncStatus('Não foi possível guardar o catálogo atualizado. ' + summary, 'error');
    } else {
      setSyncStatus(summary, joined ? 'ready' : 'empty');
    }
  }

  function setSyncStatus(text, status) {
    el.syncStatus.textContent = text;
    el.syncStatus.setAttribute('data-status', status);
  }

  /* —— Persistência de cifras (repo) —— */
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

  /* —— Persistência de cifras locais (import OCR) —— */
  function loadLocalCifras() {
    var raw = storageGet(STORAGE_LOCAL_CIFRAS);
    if (!raw) {
      return [];
    }
    try {
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed;
    } catch (e) {
      return [];
    }
  }

  function saveLocalCifras(list) {
    state.localCifras = Array.isArray(list) ? list : [];
    storageSet(STORAGE_LOCAL_CIFRAS, JSON.stringify(state.localCifras));
  }

  function sortCifrasInPlace(list) {
    list.sort(function (a, b) {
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
  }

  function mergeCifras(repo, drive, local) {
    var result = [];
    var i;
    if (Array.isArray(repo)) {
      for (i = 0; i < repo.length; i++) {
        result.push(repo[i]);
      }
    }
    if (Array.isArray(drive)) {
      for (i = 0; i < drive.length; i++) {
        result.push(drive[i]);
      }
    }
    if (Array.isArray(local)) {
      for (i = 0; i < local.length; i++) {
        result.push(local[i]);
      }
    }
    sortCifrasInPlace(result);
    return result;
  }

  function refreshMergedCifras() {
    state.cifras = mergeCifras(state.repoCifras, state.driveCifras, state.localCifras);
    migrateSavedTransposes();
    updateSyncStatus();
  }

  function loadDriveCifrasFromStorage() {
    var raw = storageGet(STORAGE_DRIVE_CIFRAS);
    var syncAt = storageGet(STORAGE_DRIVE_SYNC_AT);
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

  function persistDriveCifras(cifras, syncAt) {
    if (!storageSet(STORAGE_DRIVE_CIFRAS, JSON.stringify(cifras))) {
      return false;
    }
    if (syncAt && storageSet(STORAGE_DRIVE_SYNC_AT, syncAt)) {
      applyDriveCifras(cifras, syncAt);
    } else {
      applyDriveCifras(cifras, state.driveSyncAt);
    }
    return true;
  }

  function applyDriveCifras(cifras, syncAt) {
    state.driveCifras = Array.isArray(cifras) ? cifras : [];
    state.driveSyncAt = syncAt || null;
    refreshMergedCifras();
  }

  function driveApi() {
    return window.CifrasDrive || null;
  }

  function setDriveStatus(msg, isError) {
    if (!el.driveStatus) {
      return;
    }
    el.driveStatus.textContent = msg || '';
    if (isError) {
      el.driveStatus.className = 'drive-status is-error';
    } else {
      el.driveStatus.className = 'drive-status';
    }
  }

  function fillDriveConfigFields() {
    var api = driveApi();
    if (!api || !el.driveClientId) {
      return;
    }
    el.driveClientId.value = api.getClientId() || '';
    if (el.driveRedirectHint) {
      var origin = api.getAppOrigin ? api.getAppOrigin() : window.location.origin;
      el.driveRedirectHint.textContent =
        'Se o login falhar, no Google Cloud (cliente OAuth Web) adiciona este origin: ' + origin + '.';
    }
  }

  function setDriveAdvancedOpen(open) {
    if (!el.driveAdvanced || !el.btnDriveAdvanced) {
      return;
    }
    el.driveAdvanced.hidden = !open;
    el.btnDriveAdvanced.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function setDriveSettingsOpen(open) {
    if (!el.driveSettings || !el.btnDriveGear) {
      return;
    }
    el.driveSettings.hidden = !open;
    el.btnDriveGear.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open) {
      setDriveAdvancedOpen(false);
    }
  }

  function refreshDriveConnectionUi() {
    var api = driveApi();
    refreshImportDriveOption();
    fillDriveConfigFields();
    if (!api) {
      setDriveStatus('Módulo Drive não carregou.', true);
      if (el.btnDriveMain) {
        el.btnDriveMain.disabled = true;
      }
      if (el.btnDriveSync) {
        el.btnDriveSync.hidden = true;
      }
      if (el.btnDriveDisconnect) {
        el.btnDriveDisconnect.hidden = true;
      }
      return;
    }
    var connected = api.isConnected();
    var folderId = api.getFolderId();
    var folderName = api.getFolderName();
    if (el.btnDriveDisconnect) {
      el.btnDriveDisconnect.hidden = !connected;
    }
    if (el.btnDriveSync) {
      el.btnDriveSync.hidden = !(connected && folderId);
    }
    if (el.btnDriveMain) {
      el.btnDriveMain.disabled = false;
      if (!connected) {
        el.btnDriveMain.textContent = 'Ligar Drive';
      } else if (!folderId) {
        el.btnDriveMain.textContent = 'Escolher pasta';
      } else {
        el.btnDriveMain.textContent = 'Trocar pasta';
      }
    }
    if (connected) {
      var email = api.getStoredEmail();
      var folderLabel = folderName || folderId || '';
      var when = state.driveSyncAt ? (' · sincronizado ' + formatDateTime(state.driveSyncAt)) : '';
      setDriveStatus(
        'Ligado' + (email ? (': ' + email) : '') +
        (folderLabel ? (' · pasta «' + folderLabel + '»') : ' · sem pasta') +
        ' · ' + state.driveCifras.length + ' cifras' + when,
        false
      );
    } else {
      setDriveStatus('Toca «Ligar Drive», inicia sessão Google e escolhe a pasta das cifras.', false);
    }
  }

  function saveDriveConfigFromForm() {
    var api = driveApi();
    if (!api) {
      setDriveStatus('Módulo Drive não carregou.', true);
      return;
    }
    var clientId = el.driveClientId ? String(el.driveClientId.value || '').replace(/^\s+|\s+$/g, '') : '';
    /* Client ID vazio limpa o override e volta ao default de drive-config.js */
    api.setConfig(clientId, api.getFolderId() || undefined, api.getFolderName() || undefined);
    fillDriveConfigFields();
    setDriveStatus('Client ID guardado neste dispositivo.', false);
    refreshDriveConnectionUi();
  }

  function connectDriveAndPickFolder() {
    var api = driveApi();
    if (!api) {
      setDriveStatus('Módulo Drive não carregou.', true);
      return;
    }
    if (!api.getClientId()) {
      setDriveSettingsOpen(true);
      setDriveStatus('Define o OAuth Client ID nas definições (⚙).', true);
      return;
    }
    /* Persistir client id actual do form se o gear estiver aberto */
    if (el.driveClientId && el.driveClientId.value) {
      api.setConfig(el.driveClientId.value, api.getFolderId() || undefined, api.getFolderName() || undefined);
    }
    if (api.isConnected()) {
      openFolderPicker();
      return;
    }
    setDriveStatus('A abrir login Google…', false);
    try {
      api.beginLogin().then(function () {
        refreshDriveConnectionUi();
        if (api.getFolderId()) {
          syncDriveFolder().catch(function () {});
        } else {
          setDriveStatus('Conta ligada. Escolhe a pasta das cifras.', false);
          openFolderPicker();
        }
      }).catch(function (err) {
        setDriveStatus(err && err.message ? err.message : String(err), true);
      });
    } catch (err) {
      setDriveStatus(err && err.message ? err.message : String(err), true);
    }
  }

  function disconnectDrive() {
    var api = driveApi();
    if (!api) {
      return;
    }
    api.logout();
    refreshDriveConnectionUi();
    refreshTags();
    setDriveStatus('Sessão Google terminada neste dispositivo.', false);
  }

  function closeFolderPicker() {
    if (el.driveFolderModal) {
      el.driveFolderModal.hidden = true;
    }
    state.folderPickerStack = [];
  }

  function currentPickerFolder() {
    var stack = state.folderPickerStack;
    if (!stack || stack.length === 0) {
      return { id: 'root', name: 'O Meu Drive' };
    }
    return stack[stack.length - 1];
  }

  function renderFolderPickerPath() {
    if (!el.driveFolderPath) {
      return;
    }
    var stack = state.folderPickerStack || [];
    if (stack.length === 0) {
      el.driveFolderPath.textContent = 'O Meu Drive';
    } else {
      var names = ['O Meu Drive'];
      var i;
      for (i = 0; i < stack.length; i++) {
        names.push(stack[i].name);
      }
      el.driveFolderPath.textContent = names.join(' / ');
    }
    if (el.btnDriveFolderUp) {
      el.btnDriveFolderUp.hidden = stack.length === 0;
    }
  }

  function loadFolderPickerLevel() {
    var api = driveApi();
    var current = currentPickerFolder();
    if (!api || !el.driveFolderList) {
      return;
    }
    el.driveFolderList.innerHTML = '';
    if (el.driveFolderEmpty) {
      el.driveFolderEmpty.hidden = true;
      el.driveFolderEmpty.textContent = 'A carregar…';
      el.driveFolderEmpty.hidden = false;
    }
    renderFolderPickerPath();
    api.listChildFolders(current.id === 'root' ? 'root' : current.id)
      .then(function (folders) {
        el.driveFolderList.innerHTML = '';
        if (!folders || folders.length === 0) {
          if (el.driveFolderEmpty) {
            el.driveFolderEmpty.textContent = 'Sem subpastas aqui. Podes usar esta pasta.';
            el.driveFolderEmpty.hidden = false;
          }
          return;
        }
        if (el.driveFolderEmpty) {
          el.driveFolderEmpty.hidden = true;
        }
        var i;
        for (i = 0; i < folders.length; i++) {
          (function (folder) {
            var li = document.createElement('li');
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'drive-folder-item';
            btn.textContent = '📁 ' + folder.name;
            btn.addEventListener('click', function () {
              state.folderPickerStack.push({ id: folder.id, name: folder.name });
              loadFolderPickerLevel();
            });
            li.appendChild(btn);
            el.driveFolderList.appendChild(li);
          })(folders[i]);
        }
      })
      .catch(function (err) {
        if (el.driveFolderEmpty) {
          el.driveFolderEmpty.textContent = err && err.message ? err.message : String(err);
          el.driveFolderEmpty.hidden = false;
        }
        setDriveStatus(err && err.message ? err.message : String(err), true);
      });
  }

  function openFolderPicker() {
    var api = driveApi();
    if (!api || !api.isConnected()) {
      connectDriveAndPickFolder();
      return;
    }
    state.folderPickerStack = [];
    if (el.driveFolderModal) {
      el.driveFolderModal.hidden = false;
    }
    loadFolderPickerLevel();
  }

  function useCurrentPickerFolder() {
    var api = driveApi();
    var current = currentPickerFolder();
    if (!api) {
      return;
    }
    if (current.id === 'root') {
      if (!window.confirm('Usar a raiz «O Meu Drive»? Pode ter muitos ficheiros. Preferes uma subpasta?')) {
        return;
      }
    }
    api.setSelectedFolder(current.id === 'root' ? 'root' : current.id, current.name);
    closeFolderPicker();
    state.tagFilter = '';
    refreshTags();
    setDriveStatus('Pasta «' + current.name + '» seleccionada. A sincronizar…', false);
    refreshDriveConnectionUi();
    syncDriveFolder().catch(function () {
      /* status já actualizado */
    });
  }

  function folderPickerGoUp() {
    if (state.folderPickerStack && state.folderPickerStack.length > 0) {
      state.folderPickerStack.pop();
      loadFolderPickerLevel();
    }
  }

  function parseDriveFilename(name) {
    var base = String(name || '').replace(/\.txt$/i, '');
    var sep = ' - ';
    var idx = base.indexOf(sep);
    if (idx === -1) {
      return { artist: '', title: base };
    }
    return {
      artist: base.substring(0, idx).replace(/^\s+|\s+$/g, ''),
      title: base.substring(idx + sep.length).replace(/^\s+|\s+$/g, '')
    };
  }

  function syncDriveFolder(skipMetadata) {
    var api = driveApi();
    if (!api) {
      return Promise.reject(new Error('Módulo Drive não carregou.'));
    }
    if (!api.isConnected()) {
      return Promise.reject(new Error('Liga a conta Google primeiro.'));
    }
    if (!api.getFolderId()) {
      return Promise.reject(new Error('Folder ID em falta.'));
    }
    state.driveBusy = true;
    setDriveStatus('A sincronizar pasta Drive…', false);
    var folderId = api.getFolderId();
    var importRevision = driveImportRevision;
    if (!skipMetadata) {
      syncTags();
      syncReadingKeys();
    }
    return api.syncFolderToCifras(folderId, parseDriveFilename)
      .then(function (cifras) {
        if (api.getFolderId() !== folderId || !api.isConnected()) {
          state.driveBusy = false;
          return cifras;
        }
        if (importRevision !== driveImportRevision) {
          // A listagem começou antes de um novo ficheiro ser criado no Drive.
          return syncDriveFolder(true);
        }
        var syncAt = new Date().toISOString();
        if (!persistDriveCifras(cifras, syncAt)) {
          throw new Error('Não foi possível guardar o Drive offline. As cifras já guardadas foram mantidas.');
        }
        if (state.view === 'list') {
          renderList();
        }
        state.driveBusy = false;
        refreshDriveConnectionUi();
        return cifras;
      })
      .catch(function (err) {
        state.driveBusy = false;
        refreshDriveConnectionUi();
        setDriveStatus(err && err.message ? err.message : String(err), true);
        return Promise.reject(err);
      });
  }

  /* —— Tags —— */
  function metadataFolder() {
    var api = driveApi();
    return api ? api.getFolderId() : '';
  }

  function cifraMetadataId(cifra, create) {
    if (isDriveCifra(cifra)) {
      return 'drive:' + (cifra.driveFileId || cifra.id.replace(/^drive-/, ''));
    }
    if (!isLocalCifra(cifra)) {
      return 'catalog:' + cifra.id;
    }
    if (cifra.tagId) {
      return 'local:' + cifra.tagId;
    }
    var device = storageGet(STORAGE_TAG_DEVICE);
    if (!device && create) {
      device = tags.newId();
      if (!storageSet(STORAGE_TAG_DEVICE, device)) {
        throw new Error('Não foi possível guardar as preferências desta cifra neste dispositivo.');
      }
    }
    return device ? 'local:' + device + '/' + cifra.id : '';
  }

  function tagsFor(cifra) {
    return visibleTags[cifraMetadataId(cifra)] || [];
  }

  function renderSongTags(cifra) {
    renderTagChips(el.songTags, cifra ? tagsFor(cifra) : []);
  }

  function renderTagChips(list, labels) {
    list.textContent = '';
    labels.forEach(function (tag) {
      var item = document.createElement('li');
      item.className = 'song-tag';
      item.textContent = tag;
      list.appendChild(item);
    });
    list.hidden = labels.length === 0;
  }

  function readTagInput() {
    return tags.tidy(el.tagInput.value.split(/[,\r\n]/));
  }

  function libraryTagLabels() {
    var labels = Object.create(null);
    state.cifras.forEach(function (cifra) {
      tagsFor(cifra).forEach(function (tag) {
        labels[tags.tagKey(tag)] = tag;
      });
    });
    return labels;
  }

  function appendTagButton(list, tag, removing, action) {
    var item = document.createElement('li');
    var button = document.createElement('button');
    var label = document.createElement('span');
    button.type = 'button';
    button.className = removing ? 'btn tag-remove' : 'btn';
    button.setAttribute('aria-label', (removing ? 'Remover tag: ' : 'Adicionar tag: ') + tag);
    label.className = 'tag-chip-label';
    label.textContent = removing ? tag : '+ ' + tag;
    button.appendChild(label);
    if (removing) {
      var mark = document.createElement('span');
      mark.className = 'tag-chip-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = '×';
      button.appendChild(mark);
    }
    button.addEventListener('click', action);
    item.appendChild(button);
    list.appendChild(item);
  }

  function updateTagEntry() {
    if (!tagDraft) {
      return;
    }
    var entry = readTagInput();
    el.btnAddTag.disabled = !entry.length;
    var hint = !entry.length && !tagDraft.labels.length && tagDraft.before.length
      ? 'Ao guardar, esta cifra fica sem tags.' : '';
    if (hint !== el.tagEmptyHint.textContent) {
      el.tagEmptyHint.textContent = hint;
    }
    var selected = Object.create(null);
    tagDraft.labels.forEach(function (tag) { selected[tags.tagKey(tag)] = true; });
    var query = normalizeSearch(el.tagInput.value);
    var suggestions = tagDraft.known.filter(function (tag) {
      return !selected[tags.tagKey(tag)] && normalizeSearch(tag).indexOf(query) !== -1;
    }).slice(0, 5);
    el.tagSuggestions.textContent = '';
    suggestions.forEach(function (tag) {
      appendTagButton(el.tagSuggestions, tag, false, function () {
        addDraftTags([tag]);
        el.tagInput.focus();
      });
    });
    el.tagSuggestionsWrap.hidden = !suggestions.length;
  }

  function renderTagDraft() {
    el.tagPreview.textContent = '';
    tagDraft.labels.forEach(function (tag, index) {
      appendTagButton(el.tagPreview, tag, true, function () {
        tagDraft.labels.splice(index, 1);
        renderTagDraft();
        var next = el.tagPreview.querySelectorAll('button')[index];
        (next || el.tagInput).focus();
      });
    });
    el.tagPreview.hidden = !tagDraft.labels.length;
    updateTagEntry();
  }

  function addDraftTags(labels, remainder) {
    if (!tagDraft) {
      return;
    }
    // Keep the spelling of tags already added when a duplicate is typed or pasted.
    tagDraft.labels = tags.tidy(labels.concat(tagDraft.labels));
    el.tagInput.value = remainder || '';
    renderTagDraft();
  }

  function handleTagInput(ev) {
    if (ev.isComposing) {
      return;
    }
    var parts = el.tagInput.value.split(',');
    if (parts.length > 1) {
      var remainder = parts.pop().replace(/^\s+/, '');
      addDraftTags(parts, remainder);
    } else {
      updateTagEntry();
    }
  }

  function refreshTags() {
    visibleTags = tagStore.visible(metadataFolder());
    if (state.view === 'list') {
      renderList();
    } else if (state.view === 'song') {
      renderSongTags(findCifraById(state.currentId));
    }
  }

  function tagStatus(message, failed) {
    el.tagsSyncStatus.classList.toggle('is-error', !!failed);
    el.tagsSyncStatus.textContent = message;
  }

  function syncTags() {
    var api = driveApi();
    var folder = metadataFolder();
    if (!api || !api.isConnected() || !folder || navigator.onLine === false) {
      if (tagStore.hasPending(folder)) {
        tagStatus('Tags guardadas neste dispositivo. Serão sincronizadas quando ligares o Drive.');
      }
      return;
    }
    if (tagSyncPromise) {
      tagSyncQueued = true;
      return;
    }
    tagStatus('A sincronizar tags…');
    tagSyncPromise = Promise.resolve().then(function () {
      return tags.sync(tagStore, folder, api.jsonFiles(folder, tags.FILE));
    }).then(function () {
      tagStatus('Tags sincronizadas.');
    }).catch(function (error) {
      tagStatus(error.message + ' As alterações locais foram mantidas.', true);
      if (!api.isConnected()) {
        refreshDriveConnectionUi();
      }
    }).then(function () {
      tagSyncPromise = null;
      refreshTags();
      if (tagSyncQueued) {
        tagSyncQueued = false;
        syncTags();
      }
    });
  }

  function openTagEditor() {
    var cifra = findCifraById(state.currentId);
    if (!cifra) {
      return;
    }
    var before = tagsFor(cifra);
    var known = libraryTagLabels();
    tagDraft = {
      cifra: cifra,
      folder: tagStore.scopeFor(metadataFolder()),
      before: before,
      labels: before.slice(),
      known: Object.keys(known).map(function (key) { return known[key]; }).sort(function (a, b) {
        return a.localeCompare(b, 'pt');
      })
    };
    closeSongMorePanel();
    el.tagSongTitle.textContent = cifra.title || cifra.id;
    el.tagInput.value = '';
    el.tagFormStatus.textContent = '';
    renderTagDraft();
    el.tagModal.hidden = false;
    el.tagInput.focus();
  }

  function closeTagEditor() {
    tagDraft = null;
    el.tagModal.hidden = true;
    el.btnSongMore.focus();
  }

  function saveTagEditor(ev) {
    ev.preventDefault();
    if (!tagDraft) {
      return;
    }
    var folder = metadataFolder();
    if (tagDraft.folder !== tagStore.scopeFor(folder)) {
      el.tagFormStatus.textContent = 'A pasta do Drive mudou. Fecha e volta a abrir as tags desta cifra.';
      return;
    }
    var changed;
    try {
      var labels = tags.tidy(readTagInput().concat(tagDraft.labels));
      changed = tagStore.edit(folder, cifraMetadataId(tagDraft.cifra, true), tagDraft.before, labels);
    } catch (error) {
      el.tagFormStatus.textContent = error.message;
      return;
    }
    closeTagEditor();
    if (changed) {
      refreshTags();
      syncTags();
    }
  }

  /* —— Transposição persistente por música —— */
  function loadLegacyTransposes() {
    var result = Object.create(null);
    try {
      var obj = JSON.parse(storageGet(LEGACY_TRANSPOSE));
      Object.keys(obj || {}).forEach(function (id) {
        var shift = Number(obj[id]);
        if (Number.isInteger(shift) && shift % 12) result[id] = shift % 12;
      });
    } catch (e) {
      /* Uma preferência antiga inválida não impede abrir a cifra. */
    }
    return result;
  }

  function keyForReading(cifra) {
    return songKey.findDeclared(getSheetContent(cifra).split('\n', 8), parseChord);
  }

  function migrateSavedTransposes() {
    if (!Object.keys(legacyTransposes).length) return;
    var entries = Object.create(null);
    var matched = [];
    try {
      state.cifras.forEach(function (cifra) {
        if (legacyTransposes[cifra.id]) {
          entries[cifraMetadataId(cifra, true)] = readingKeys.choice(keyForReading(cifra), legacyTransposes[cifra.id], 0);
          matched.push(cifra.id);
        }
      });
      if (!matched.length) return;
      // Sem data no formato antigo: preservar, mas não substituir escolhas datadas.
      readingKeyStore.importLegacy(metadataFolder(), entries);
      matched.forEach(function (id) { delete legacyTransposes[id]; });
      storageSet(LEGACY_TRANSPOSE, JSON.stringify(legacyTransposes));
      queueReadingKeySync();
    } catch (error) {
      readingKeyStatus(error.message, true);
    }
  }

  function getSavedTranspose(cifra) {
    var entry = readingKeyStore.get(metadataFolder(), cifraMetadataId(cifra));
    return entry ? readingKeys.shiftFor(entry, keyForReading(cifra)) : (legacyTransposes[cifra.id] || 0);
  }

  function readingKeyStatus(message, failed) {
    el.readingKeyStatus.classList.toggle('is-error', !!failed);
    el.readingKeyStatus.textContent = message;
  }

  function setSavedTranspose(cifra, semitones) {
    try {
      readingKeyStore.set(metadataFolder(), cifraMetadataId(cifra, true), keyForReading(cifra), semitones);
      readingKeyStatus('Tom guardado neste dispositivo.');
      queueReadingKeySync();
    } catch (error) {
      readingKeyStatus(error.message, true);
    }
  }

  function queueReadingKeySync() {
    window.clearTimeout(readingKeySyncTimer);
    readingKeySyncTimer = window.setTimeout(syncReadingKeys, 400);
  }

  function syncReadingKeys() {
    window.clearTimeout(readingKeySyncTimer);
    var api = driveApi();
    var folder = metadataFolder();
    if (!api || !api.isConnected() || !folder || navigator.onLine === false) return;
    if (readingKeySyncPromise) {
      readingKeySyncQueued = true;
      return;
    }
    readingKeyStatus('A sincronizar tons…');
    readingKeySyncPromise = Promise.resolve().then(function () {
      return readingKeys.sync(readingKeyStore, folder, api.jsonFiles(folder, readingKeys.FILE));
    }).then(function () {
      if (metadataFolder() === folder) readingKeyStatus('Tons sincronizados.');
      // A cópia recebida é usada na próxima abertura, sem mudar uma cifra em leitura.
    }).catch(function (error) {
      if (metadataFolder() === folder) {
        readingKeyStatus(error.message + ' As escolhas locais foram mantidas.', true);
      }
      if (!api.isConnected()) refreshDriveConnectionUi();
    }).then(function () {
      readingKeySyncPromise = null;
      if (readingKeySyncQueued) {
        readingKeySyncQueued = false;
        syncReadingKeys();
      }
    });
  }

  /* —— Motor de transposição —— */
  function noteFromIndex(index, useFlats, lang) {
    var i = ((index % 12) + 12) % 12;
    if (lang === 'pt') {
      return useFlats ? PT_NOTES_FLAT[i] : PT_NOTES_SHARP[i];
    }
    return useFlats ? NOTES_FLAT[i] : NOTES_SHARP[i];
  }

  function formatParsedChord(parsed, semitones, useFlats) {
    var root = noteFromIndex(parsed.rootIndex + semitones, useFlats, parsed.lang);
    var bass = '';
    if (parsed.bass) {
      bass = '/' + noteFromIndex(parsed.bass.index + semitones, useFlats, parsed.bass.lang);
    }
    return root + (parsed.suffix || '') + bass;
  }

  function transposeChordText(text, semitones, useFlats) {
    if (semitones === 0) {
      return text;
    }
    var parsed = parseChord(text);
    if (!parsed) {
      return text;
    }
    return formatParsedChord(parsed, semitones, useFlats);
  }

  /**
   * Transpõe um token que pode incluir parênteses e acordes colados:
   * "(Sim)", "(Mim)La7", "Re/La".
   */
  function transposeChordToken(token, semitones, useFlats) {
    var out = '';
    var saw = false;
    forEachChordSegment(token, function (seg, inParens) {
      if (!seg && !inParens) {
        return;
      }
      saw = true;
      var next = transposeChordText(seg, semitones, useFlats);
      if (inParens) {
        out += '(' + next + ')';
      } else {
        out += next;
      }
    });
    return saw ? out : token;
  }

  /**
   * Heurística: uma linha é de acordes se, após remover tokens de acorde
   * válidos e espaços, sobrar pouco ou nenhum texto "de letra".
   * Evita transpor "A", "E", "Do", "Sol" no meio da letra.
   * Aceita notação EN (C, Am) e PT (Re, Mim, La7), inclusive entre ( ).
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
      var info = classifyChordToken(t);
      chordCount += info.chordCount;
      nonChordCount += info.nonChordCount;
    }

    if (chordCount === 0) {
      return false;
    }
    /* Maioria dos tokens tem de ser acordes; permite 1 marcador residual */
    return nonChordCount === 0 || (chordCount >= 1 && nonChordCount <= 1 && chordCount >= nonChordCount);
  }

  function appendWidthAdjusted(resultState, replacement, originalWidth) {
    if (replacement.length === originalWidth) {
      resultState.text += replacement;
    } else if (replacement.length < originalWidth) {
      resultState.text += replacement;
      var pad = originalWidth - replacement.length;
      var p;
      for (p = 0; p < pad; p++) {
        resultState.text += ' ';
      }
    } else {
      resultState.text += replacement;
      resultState.extra = replacement.length - originalWidth;
    }
  }

  /**
   * Consome espaços seguintes para compensar um acorde mais longo,
   * mas deixa pelo menos 1 espaço separador antes do próximo token
   * (evita "Fa#mSi7"). Tokens originalmente colados ("(Mim)La7") mantêm-se colados.
   */
  function consumePaddingSpaces(line, i, extra) {
    var len = line.length;
    while (extra > 0 && i < len && (line.charAt(i) === ' ' || line.charAt(i) === '\t')) {
      var j = i;
      while (j < len && (line.charAt(j) === ' ' || line.charAt(j) === '\t')) {
        j += 1;
      }
      var spacesLeft = j - i;
      var nextIsToken = j < len && line.charAt(j) !== ' ' && line.charAt(j) !== '\t';
      if (spacesLeft <= 1 && nextIsToken) {
        break;
      }
      i += 1;
      extra -= 1;
    }
    return { index: i, extra: extra };
  }

  /**
   * Transpõe uma linha de acordes preservando espaços (alinhamento monoespaçado).
   * Percorre a linha carácter a carácter e substitui tokens de acorde in-place
   * ajustando espaços à direita quando o comprimento muda.
   * Suporta acordes entre parênteses e tokens colados ("(Mim)La7").
   */
  function transposeChordLine(line, semitones, useFlats) {
    if (semitones === 0) {
      return line;
    }

    var resultState = { text: '', extra: 0 };
    var i = 0;
    var len = line.length;

    while (i < len) {
      if (resultState.extra > 0 && (line.charAt(i) === ' ' || line.charAt(i) === '\t')) {
        var consumed = consumePaddingSpaces(line, i, resultState.extra);
        i = consumed.index;
        resultState.extra = consumed.extra;
        if (resultState.extra > 0) {
          /* Já não há espaços "extra" seguros a comer */
          resultState.extra = 0;
        }
        continue;
      }
      resultState.extra = 0;

      var ch = line.charAt(i);
      if (ch === ' ' || ch === '\t') {
        resultState.text += ch;
        i += 1;
        continue;
      }

      /* Tratar grupos internos (C7(b9)) e acordes colados no mesmo token. */
      var start = i;
      while (i < len && line.charAt(i) !== ' ' && line.charAt(i) !== '\t') {
        i += 1;
      }
      var token = line.substring(start, i);
      var transposed = transposeChordToken(token, semitones, useFlats);
      appendWidthAdjusted(resultState, transposed, token.length);
    }

    return resultState.text;
  }

  function transposeSongLines(lines, semitones, useFlats) {
    if (semitones === 0) {
      return lines;
    }
    return lines.map(function (line) {
      return isChordLine(line) ? transposeChordLine(line, semitones, useFlats) : line;
    });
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
      var source = /^Fonte: (https:\/\/www\.cifraclub\.com\.br\/[^\s]+)$/.exec(line);
      if (isChordLine(line)) {
        html.push('<span class="chord-line">' + escaped + '</span>');
      } else if (source) {
        html.push('<a class="song-reference" href="' + escapeHtml(source[1]) +
          '" target="_blank" rel="noopener noreferrer">Abrir original no Cifra Club</a>');
      } else if (/^\[.+\]$/.test(line.trim())) {
        html.push('<span class="section-line">' + escaped + '</span>');
      } else {
        html.push(escaped);
      }
    }
    return html.join('\n');
  }

  /* —— Render lista —— */
  function normalizeSearch(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }

  function matchesSearch(cifra, query) {
    return !query || normalizeSearch(cifra.title).indexOf(query) !== -1 ||
      normalizeSearch(cifra.artist).indexOf(query) !== -1;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isLocalCifra(cifra) {
    return !!(cifra && (cifra.source === 'local' || (cifra.id && String(cifra.id).indexOf('local-') === 0)));
  }

  function isDriveCifra(cifra) {
    return !!(cifra && (cifra.source === 'drive' || (cifra.id && String(cifra.id).indexOf('drive-') === 0)));
  }

  function getCifraSource(cifra) {
    return isLocalCifra(cifra) ? 'local' : (isDriveCifra(cifra) ? 'drive' : 'catalog');
  }

  function normalizeSheetForReading(content) {
    // Text copied from a web chart can carry invisible characters before
    // chords or non-breaking spaces between them. Keep one column per space.
    return String(content || '').replace(/\r\n?/g, '\n')
      .replace(/[\u200B\uFEFF]/g, '').replace(/[\u00A0\u202F]/g, ' ');
  }

  function getDeclaredKey(content) {
    var key = songKey.findDeclared(normalizeSheetForReading(content).split('\n', 8), parseChord);
    return key ? key.label : '';
  }

  function getSourceBadgeClass(source) {
    return 'song-list-badge' + (source === 'drive' ? ' song-list-badge-drive' : '');
  }

  function setSourceFilter(source) {
    state.sourceFilter = source;
    /* A pesquisa pode ainda estar à espera do debounce. */
    state.searchQuery = el.searchInput.value;
    renderList();
  }

  function renderTagFilter(query) {
    var labels = Object.create(null);
    state.cifras.forEach(function (cifra) {
      var inResults = matchesSearch(cifra, query) &&
        (state.sourceFilter === 'all' || getCifraSource(cifra) === state.sourceFilter);
      tagsFor(cifra).forEach(function (tag) {
        var key = tags.tagKey(tag);
        var facet = labels[key] || (labels[key] = { key: key, label: tag, count: 0, total: 0 });
        facet.total += 1;
        facet.count += inResults ? 1 : 0;
      });
    });
    if (state.tagFilter) {
      var selected = labels[state.tagFilter];
      state.tagFilterLabel = selected ? selected.label : (state.tagFilterLabel || state.tagFilter);
      if (!selected) {
        labels[state.tagFilter] = { key: state.tagFilter, label: state.tagFilterLabel, count: 0, total: 0 };
      }
    }
    var keys = Object.keys(labels);
    tagFacets = keys.map(function (key) { return labels[key]; }).filter(function (facet) {
      return facet.count > 0 || facet.key === state.tagFilter;
    }).sort(function (a, b) {
      return a.label.localeCompare(b.label, 'pt');
    });
    var shortcuts = tagFacets.slice().sort(function (a, b) {
      if (a.key === state.tagFilter || b.key === state.tagFilter) {
        return a.key === state.tagFilter ? -1 : 1;
      }
      return b.total - a.total || a.label.localeCompare(b.label, 'pt');
    });
    el.tagFilterRow.hidden = keys.length === 0;
    el.btnClearTagFilter.hidden = !state.tagFilter;
    if (el.tagFilterRow.hidden) {
      closeTagPicker();
    }
    renderTagChoices(el.tagShortcuts, shortcuts.slice(0, 3));
    if (!el.tagPicker.hidden) {
      renderTagPicker();
    }
  }

  function renderTagChoices(container, choices) {
    var signature = JSON.stringify([state.tagFilter, choices]);
    if (signature === container.getAttribute('data-rendered')) {
      return;
    }
    var active = document.activeElement;
    var focusedKey = container.contains(active) && active.getAttribute('data-tag');
    var restoreFocus;
    container.setAttribute('data-rendered', signature);
    container.textContent = '';
    choices.forEach(function (facet) {
      var button = document.createElement('button');
      var label = document.createElement('span');
      var count = document.createElement('span');
      button.type = 'button';
      button.className = 'btn';
      button.setAttribute('data-tag', facet.key);
      button.setAttribute('aria-pressed', facet.key === state.tagFilter ? 'true' : 'false');
      label.className = 'tag-choice-label';
      label.textContent = facet.label;
      count.className = 'tag-choice-count';
      count.textContent = '(' + facet.count + ')';
      button.appendChild(label);
      button.appendChild(count);
      button.addEventListener('click', function () {
        setTagFilter(facet.key, facet.label);
      });
      if (container === el.tagPickerResults) {
        var item = document.createElement('li');
        item.appendChild(button);
        container.appendChild(item);
      } else {
        container.appendChild(button);
      }
      if (facet.key === focusedKey) {
        restoreFocus = button;
      }
    });
    if (focusedKey) {
      if (restoreFocus && restoreFocus.offsetWidth) {
        restoreFocus.focus();
      } else if (container === el.tagPickerResults) {
        el.tagPickerSearch.focus();
      } else {
        focusTagFilter();
      }
    }
  }

  function renderTagPicker() {
    var query = normalizeSearch(el.tagPickerSearch.value);
    var choices = tagFacets.filter(function (facet) {
      return normalizeSearch(facet.label).indexOf(query) !== -1;
    });
    renderTagChoices(el.tagPickerResults, choices);
    el.tagPickerEmpty.hidden = choices.length > 0;
    el.tagPickerEmpty.textContent = query ? 'Nenhuma tag corresponde à pesquisa.' : 'Sem tags nestes resultados.';
  }

  function closeTagPicker() {
    el.tagPicker.hidden = true;
    el.btnMoreTags.setAttribute('aria-expanded', 'false');
  }

  function focusTagFilter() {
    if (el.tagFilterRow.hidden) {
      el.searchInput.focus();
      return;
    }
    var active = el.tagShortcuts.querySelector('[aria-pressed="true"]');
    (active || el.btnMoreTags).focus();
  }

  function setTagFilter(key, label) {
    closeTagPicker();
    state.tagFilter = key;
    state.tagFilterLabel = label;
    state.searchQuery = el.searchInput.value;
    renderList();
    focusTagFilter();
  }

  function renderList() {
    var query = normalizeSearch(state.searchQuery);
    renderTagFilter(query);
    var counts = { all: 0, catalog: 0, drive: 0, local: 0 };
    var matchesWithoutTag = false;
    var items = state.cifras.filter(function (cifra) {
      var source = getCifraSource(cifra);
      if (!matchesSearch(cifra, query)) {
        return false;
      }
      var matchesSource = state.sourceFilter === 'all' || source === state.sourceFilter;
      matchesWithoutTag = matchesWithoutTag || matchesSource;
      if (state.tagFilter && !tagsFor(cifra).some(function (tag) {
        return tags.tagKey(tag) === state.tagFilter;
      })) {
        return false;
      }
      counts[source] += 1;
      counts.all += 1;
      return matchesSource;
    });

    el.sourceFilters.hidden = state.cifras.length === 0;
    el.sourceFilters.classList.toggle('is-active', state.sourceFilter !== 'all');
    el.sourceFilter.value = state.sourceFilter;
    var sourceLabels = { all: 'Todas', catalog: 'Catálogo', drive: 'Drive', local: 'Locais' };
    for (var n = 0; n < el.sourceFilter.options.length; n++) {
      var option = el.sourceFilter.options[n];
      option.textContent = sourceLabels[option.value] + ' (' + counts[option.value] + ')';
    }
    el.songList.innerHTML = '';
    el.emptyList.hidden = items.length !== 0;
    if (!items.length) {
      var hasCifras = state.cifras.length > 0;
      var clearTagOnly = state.tagFilter && matchesWithoutTag;
      el.emptyListMessage.textContent = clearTagOnly
        ? 'Há cifras para a pesquisa e a origem atuais, mas nenhuma tem esta tag.'
        : hasCifras ? 'Nenhuma cifra corresponde aos filtros selecionados.' : 'Ainda não há cifras neste dispositivo.';
      el.btnEmptyAction.textContent = clearTagOnly ? 'Limpar tag' : hasCifras ? 'Limpar filtros' : 'Abrir Fontes';
      el.btnEmptyAction.setAttribute('data-action', clearTagOnly ? 'clear-tag' : hasCifras ? 'reset' : 'sources');
    }

    var i;
    for (i = 0; i < items.length; i++) {
      (function (cifra) {
        var li = document.createElement('li');
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'song-list-item';
        btn.setAttribute('data-id', cifra.id);
        var source = getCifraSource(cifra);
        var badge = source === 'catalog' ? '' :
          '<span class="' + getSourceBadgeClass(source) + '">' + source.toUpperCase() + '</span>';
        var labels = tagsFor(cifra);
        var tagMarkup = labels.length ? '<span class="song-list-tags">' + labels.map(function (tag) {
          return '<span class="song-tag">' + escapeHtml(tag) + '</span>';
        }).join('') + '</span>' : '';
        var key = getDeclaredKey(cifra.content);
        btn.innerHTML =
          (key ? '<span class="song-list-key" title="Tom original"><span class="search-label">Tom original: </span>' +
            escapeHtml(key) + '</span>' : '<span class="song-list-key" aria-hidden="true">' +
            '<svg class="icon" viewBox="0 0 24 24" focusable="false"><path d="M10 18V5l10-2v13"/>' +
            '<ellipse cx="7" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/></svg></span>') +
          '<span class="song-list-info"><span class="song-list-title">' + escapeHtml(cifra.title || cifra.id) + '</span>' +
          '<span class="song-list-byline">' +
          (cifra.artist ? '<span class="song-list-artist">' + escapeHtml(cifra.artist) + '</span>' : '') + badge +
          '</span>' + tagMarkup + '</span><svg class="icon song-list-chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
          '<path d="m9 6 6 6-6 6"/></svg>';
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
      return '0 st';
    }
    if (n > 0) {
      return '+' + String(n) + ' st';
    }
    return '−' + String(Math.abs(n)) + ' st';
  }

  function formatTransposeAriaLabel(n) {
    var abs = Math.abs(n);
    var unit = abs === 1 ? 'semitom' : 'semitons';
    if (n === 0) {
      return 'Deslocamento 0 semitons';
    }
    if (n > 0) {
      return 'Deslocamento +' + String(n) + ' ' + unit;
    }
    return 'Deslocamento −' + String(abs) + ' ' + unit;
  }

  function updateTransposeIndicator(key, useFlats, announce) {
    var tone = key ? transposeChordText(key.label, state.transpose, useFlats) : '';
    var displacement = formatTransposeAriaLabel(state.transpose);
    var status = tone ? 'Tom atual: ' + tone : displacement + '. Tom não indicado';
    el.transposeIndicator.textContent = tone ? 'Tom: ' + tone : formatTransposeLabel(state.transpose);
    el.btnSongKey.classList.toggle('is-shifted', state.transpose !== 0);
    el.btnSongKey.setAttribute('aria-label', status + '. ' + (tone ? 'Escolher tom' : 'Opções de transposição'));
    el.btnSongKey.setAttribute('title', displacement);
    if (announce) el.transposeStatus.textContent = status;
  }

  function closeSongKeyPanel(restoreFocus) {
    if (el.songKeyPanel.hidden) return;
    el.songKeyPanel.hidden = true;
    el.btnSongKey.setAttribute('aria-expanded', 'false');
    if (restoreFocus) el.btnSongKey.focus();
  }

  function toggleSongKeyPanel(ev) {
    if (!el.songKeyPanel.hidden) {
      closeSongKeyPanel(true);
      return;
    }
    var cifra = findCifraById(state.currentId);
    if (!cifra) return;
    var key = songKey.findDeclared(getSheetContent(cifra).split('\n', 8), parseChord);
    songKeyMenuLabel = key ? key.label : '';
    el.songKeyTitle.textContent = key ? 'Escolher tom' : 'Transposição';
    el.songKeyChoices.textContent = '';
    el.songKeyChoices.hidden = !key;
    el.songKeyUnknown.hidden = !!key;
    el.btnReset.hidden = !!key;
    var focusTarget = el.btnReset;
    if (key) {
      songKey.choices(key, state.transpose, transposeChordText).forEach(function (choice) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn song-key-choice';
        button.textContent = choice.label;
        if (choice.original) button.classList.add('is-original');
        button.setAttribute('aria-pressed', choice.current ? 'true' : 'false');
        if (choice.original || choice.current) {
          var mark = document.createElement('span');
          mark.className = 'song-key-state';
          mark.textContent = choice.original ? 'Original' : 'Atual';
          button.appendChild(mark);
          button.setAttribute('aria-label', choice.label + (choice.original ? ', original' : '') +
            (choice.current ? ', atual' : ''));
        }
        button.addEventListener('click', function () {
          setTranspose(choice.offset, true);
        });
        if (choice.current) focusTarget = button;
        el.songKeyChoices.appendChild(button);
      });
    }
    el.songKeyPanel.hidden = false;
    el.btnSongKey.setAttribute('aria-expanded', 'true');
    if (!ev.detail) focusTarget.focus();
  }

  function moveSongKeyFocus(ev) {
    var options = Array.prototype.slice.call(el.songKeyChoices.children);
    var index = options.indexOf(ev.target);
    if (index < 0) return;
    var columns = window.matchMedia('(max-width: 639px)').matches ? 4 : 6;
    var next;
    switch (ev.key) {
      case 'ArrowLeft': next = index - 1; break;
      case 'ArrowRight': next = index + 1; break;
      case 'ArrowUp': next = index - columns; break;
      case 'ArrowDown': next = index + columns; break;
      case 'Home': next = 0; break;
      case 'End': next = options.length - 1; break;
      default: return;
    }
    ev.preventDefault();
    if (options[next]) options[next].focus();
  }

  function getSheetContent(cifra) {
    var content = normalizeSheetForReading(cifra.content);
    /* Só retirar metadados redundantes — nunca mexer no texto guardado. */
    var header = /^[ \t]*([^\n]+)\n(?:[ \t]*\n)*/.exec(content);
    if (header && cifra.artist && cifra.title) {
      var normalizeHeader = function (text) {
        return text.replace(/\s+[-–—]\s+/g, ' — ').trim().toLowerCase();
      };
      if (normalizeHeader(header[1]) === normalizeHeader(cifra.artist + ' — ' + cifra.title)) {
        content = content.slice(header[0].length);
      }
    }
    /* A cópia da vista inteira pode incluir os quatro controlos do leitor. */
    return content.replace(/^(?:[ \t]*\n)*[ \t]*A[−-][ \t]*\n[ \t]*A\+[ \t]*\n[ \t]*Colunas[ \t]*\n[ \t]*Acordes[ \t]*\n(?=[ \t]*Tom:)/i, '');
  }

  function collectSongChords(lines) {
    var seen = Object.create(null);
    var chords = [];
    lines.forEach(function (line) {
      if (/^\s*Tom:/i.test(line) || !isChordLine(line)) return;
      var found = [];
      var complete = line.replace(/\[[^\]]+\]/g, ' ')
        .replace(/^\s*(Intro|Verse|Chorus|Ponte|Solo|Outro|Bridge|Refr[aã]o|Estrofe)\b\s*:?\s*/i, '')
        .trim().split(/\s+/).every(function (token) {
        if (!token || /^(?:[|:]+|\(?\d+[x×]\)?[:]?)$/.test(token)) return true;
        var allChords = true;
        forEachChordSegment(token, function (chord) {
          if (isChordTokenText(chord)) found.push(chord);
          else if (chord) allChords = false;
        });
        return allChords;
      });
      if (!complete) return;
      found.forEach(function (chord) {
        if (seen[chord]) return;
        seen[chord] = true;
        chords.push(chord);
      });
    });
    return chords;
  }

  function diagramShape(tag, attrs, text) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function drawGuitarPosition() {
    var frets = guitarShapes[guitarShapeIndex];
    var svg = el.guitarDiagramDrawing;
    var positive = frets.filter(function (fret) { return fret > 0; });
    var min = positive.length ? Math.min.apply(null, positive) : 1;
    var max = positive.length ? Math.max.apply(null, positive) : 1;
    var start = max <= 4 ? 1 : min;
    var summary = [];
    var names = ['Mi grave', 'Lá', 'Ré', 'Sol', 'Si', 'Mi agudo'];
    svg.textContent = '';
    function line(x1, y1, x2, y2, width) {
      svg.appendChild(diagramShape('line', {
        x1: x1, y1: y1, x2: x2, y2: y2, stroke: 'currentColor', 'stroke-width': width
      }));
    }
    for (var i = 0; i <= 4; i++) {
      var y = 33 + i * 24;
      line(37, y, 147, y, i === 0 && start === 1 ? 4 : 1);
      if (i < 4) {
        svg.appendChild(diagramShape('text', { x: 25, y: y + 16, 'text-anchor': 'end' }, start + i));
      }
    }
    frets.forEach(function (fret, index) {
      var x = 37 + index * 22;
      line(x, 33, x, 129, index < 3 ? 1.4 : 1);
      if (fret > 0) {
        svg.appendChild(diagramShape('circle', {
          cx: x, cy: 45 + (fret - start) * 24, r: 7, class: 'guitar-fret-dot'
        }));
      } else {
        svg.appendChild(diagramShape('text', { x: x, y: 22, 'text-anchor': 'middle' }, fret === 0 ? '○' : '×'));
      }
      svg.appendChild(diagramShape('text', { x: x, y: 148, 'text-anchor': 'middle' },
        ['E', 'A', 'D', 'G', 'B', 'E'][index]));
      summary.push(names[index] + ': ' + (fret < 0 ? 'não tocar' : fret === 0 ? 'solta' : 'casa ' + fret));
    });
    svg.setAttribute('aria-label', el.guitarDiagramTitle.textContent + '. ' + summary.join('; '));
    el.guitarPosition.textContent = 'Posição ' + (guitarShapeIndex + 1) + ' de ' + guitarShapes.length;
    el.btnGuitarNext.hidden = guitarShapes.length < 2;
  }

  function showGuitarChord(label) {
    var parsed = parseChord(label);
    guitarShapes = parsed ? window.CifrasGuitar.voicings(parsed) : [];
    guitarShapeIndex = 0;
    el.guitarDiagram.hidden = !guitarShapes.length;
    el.guitarStatus.textContent = guitarShapes.length ? '' : !label
      ? 'Não foram encontrados acordes nesta cifra.'
      : !window.CifrasGuitar.harmony(parsed)
        ? 'A notação de «' + label + '» não é reconhecida.'
        : 'Não encontrei uma posição tocável para «' + label + '» na afinação padrão.';
    if (guitarShapes.length) {
      el.guitarDiagramTitle.textContent = label;
      drawGuitarPosition();
    }
  }

  function updateGuitarChoices(originalLines, semitones, useFlats) {
    var song = window.CifrasGuitar.songChoices(collectSongChords(originalLines), function (original) {
      return transposeChordText(original, semitones, useFlats);
    }, guitarOriginalChord);
    guitarOriginalChord = song.selectedOriginal;
    el.guitarChoices.textContent = '';
    song.choices.forEach(function (choice) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-compact';
      button.textContent = choice.label;
      button.setAttribute('aria-pressed', choice === song.selected ? 'true' : 'false');
      button.addEventListener('click', function () {
        var previous = el.guitarChoices.querySelector('[aria-pressed="true"]');
        if (previous === button) return;
        if (previous) previous.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-pressed', 'true');
        guitarOriginalChord = choice.original;
        showGuitarChord(choice.label);
      });
      el.guitarChoices.appendChild(button);
    });
    showGuitarChord(song.selected ? song.selected.label : '');
    updateGuitarScrollHint();
    /* Manter o acorde ativo na fila sem fazer a página saltar. */
    var active = el.guitarChoices.querySelector('[aria-pressed="true"]');
    if (active && !el.guitarScrollHint.hidden) {
      var strip = el.guitarChoices.getBoundingClientRect();
      var choice = active.getBoundingClientRect();
      if (choice.left < strip.left) {
        el.guitarChoices.scrollLeft += choice.left - strip.left - 2;
      } else if (choice.right > strip.right) {
        el.guitarChoices.scrollLeft += choice.right - strip.right + 6;
      }
    }
  }

  function updateGuitarScrollHint() {
    el.guitarScrollHint.hidden = !window.matchMedia('(max-width: 639px)').matches ||
      el.guitarChoices.scrollWidth <= el.guitarChoices.clientWidth;
  }

  function setGuitarPanelOpen(open) {
    el.guitarPanel.hidden = !open;
    el.btnGuitar.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function songReadingPosition() {
    var offset = el.appHeader.getBoundingClientRect().bottom - el.songBody.getBoundingClientRect().top;
    var lineHeight = parseFloat(window.getComputedStyle(el.songBody).lineHeight);
    // Inside the sheet, anchor to a line so font-size changes don't lose the verse.
    return { offset: offset, lineHeight: lineHeight, atTop: window.pageYOffset <= 0 };
  }

  function restoreSongReadingPosition(anchor) {
    if (anchor.atTop) {
      window.scrollTo(0, 0);
      return;
    }
    var after = songReadingPosition();
    var target = anchor.offset < 0 ? anchor.offset : anchor.offset / anchor.lineHeight * after.lineHeight;
    window.scrollBy(0, target - after.offset);
  }

  function setSongFullscreen(active, preserveReading) {
    if (active === state.songFullscreen || (active && state.view !== 'song')) return;
    var anchor = preserveReading ? songReadingPosition() : null;
    var left = el.songBody.scrollLeft;
    var right = el.songBodyCol2.scrollLeft;
    if (!active && anchor && fullscreenReading) {
      // The larger viewport can clamp scroll on entry. Undo that only on axes
      // where the reader is still at the position they landed on.
      if (window.pageYOffset === fullscreenReading.landedY) anchor = fullscreenReading.anchor;
      if (left === fullscreenReading.landedLeft) left = fullscreenReading.left;
      if (right === fullscreenReading.landedRight) right = fullscreenReading.right;
    }
    fullscreenReading = null;
    if (active && !el.guitarPanel.hidden) {
      if (anchor && anchor.offset < anchor.lineHeight && guitarReadingAnchor) anchor = guitarReadingAnchor;
      setGuitarPanelOpen(false);
      guitarReadingAnchor = null;
    }
    closeSongKeyPanel(false);
    closeSongMorePanel();
    state.songFullscreen = active;
    el.songToolbar.hidden = active || state.view !== 'song';
    el.songFullscreenBar.hidden = !active;
    document.body.classList.toggle('is-song-fullscreen', active);
    if (active) {
      el.songFullscreenTitle.textContent = el.songTitleBar.textContent;
    }
    if (anchor) {
      (active ? el.btnExitSongFullscreen : el.btnSongFullscreen).focus();
      el.songBody.scrollLeft = left;
      el.songBodyCol2.scrollLeft = right;
      restoreSongReadingPosition(anchor);
      if (active) {
        fullscreenReading = {
          anchor: anchor,
          left: left,
          right: right,
          landedY: window.pageYOffset,
          landedLeft: el.songBody.scrollLeft,
          landedRight: el.songBodyCol2.scrollLeft
        };
      }
    }
  }

  function toggleGuitarPanel() {
    if (!el.guitarPanel.hidden) {
      var current = songReadingPosition();
      // Scrolling only the panel should return to the saved verse. Once the
      // reader has moved into the sheet, keep their new reading position.
      var anchor = current.offset >= current.lineHeight ? current : guitarReadingAnchor;
      setGuitarPanelOpen(false);
      guitarReadingAnchor = null;
      if (anchor) restoreSongReadingPosition(anchor);
      return;
    }
    var cifra = findCifraById(state.currentId);
    if (!cifra) return;
    guitarReadingAnchor = songReadingPosition();
    setGuitarPanelOpen(true);
    var lines = getSheetContent(cifra).split('\n');
    var key = songKey.findDeclared(lines, parseChord);
    updateGuitarChoices(lines, state.transpose, songKey.preferFlats(key, state.transpose));
    var distance = el.guitarPanel.getBoundingClientRect().top - el.appHeader.getBoundingClientRect().bottom;
    if (distance < 0 || distance > 24) window.scrollBy(0, distance - 12);
  }

  function renderSongBody(announce) {
    var cifra = findCifraById(state.currentId);
    if (!cifra) {
      el.songBody.textContent = '';
      el.songBodyCol2.textContent = '';
      el.songBodyCol2.hidden = true;
      return;
    }
    var originalLines = getSheetContent(cifra).split('\n');
    var key = songKey.findDeclared(originalLines, parseChord);
    var useFlats = songKey.preferFlats(key, state.transpose);
    var lines = transposeSongLines(originalLines, state.transpose, useFlats);
    updateTransposeIndicator(key, useFlats, announce);
    if (!el.songKeyPanel.hidden && songKeyMenuLabel !== (key ? key.label : '')) {
      closeSongKeyPanel(true);
    }
    if (!el.guitarPanel.hidden) updateGuitarChoices(originalLines, state.transpose, useFlats);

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

  function closeSongMorePanel() {
    if (el.songMorePanel) {
      el.songMorePanel.hidden = true;
    }
    if (el.btnSongMore) {
      el.btnSongMore.setAttribute('aria-expanded', 'false');
    }
  }

  function toggleSongMorePanel() {
    if (!el.songMorePanel || !el.btnSongMore) {
      return;
    }
    var open = el.songMorePanel.hidden;
    el.songMorePanel.hidden = !open;
    el.btnSongMore.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function updateLocalActionsVisibility(cifra) {
    var isLocal = !!(cifra && isLocalCifra(cifra));
    var isDrive = !!(cifra && isDriveCifra(cifra));
    if (el.songLocalActions) {
      el.songLocalActions.hidden = !isLocal;
    }
    if (el.songDriveActions) {
      el.songDriveActions.hidden = !isDrive;
    }
    if (el.btnUploadDrive) {
      var api = driveApi();
      el.btnUploadDrive.hidden = !(isLocal && api && api.isConnected() && api.getFolderId());
    }
    el.songMoreWrap.hidden = !cifra;
  }

  function openSong(id) {
    var cifra = findCifraById(id);
    if (!cifra) {
      return;
    }
    state.view = 'song';
    state.currentId = id;
    state.transpose = getSavedTranspose(cifra);
    setAppMode('song');
    closeSongMorePanel();
    setGuitarPanelOpen(false);
    guitarOriginalChord = '';
    guitarReadingAnchor = null;
    el.guitarChoices.textContent = '';

    el.listToolbar.hidden = true;
    el.songToolbar.hidden = false;
    if (el.importToolbar) {
      el.importToolbar.hidden = true;
    }
    el.viewList.hidden = true;
    el.viewSong.hidden = false;
    if (el.viewImport) {
      el.viewImport.hidden = true;
    }

    var title = cifra.title || id;
    el.songTitleBar.textContent = title;
    el.songTitleBar.title = title;
    el.songArtist.textContent = cifra.artist || '';
    el.songArtist.hidden = !cifra.artist;
    var source = getCifraSource(cifra);
    el.songSource.className = getSourceBadgeClass(source);
    el.songSource.textContent = source.toUpperCase();
    el.songSource.hidden = source === 'catalog';
    updateLocalActionsVisibility(cifra);
    renderSongTags(cifra);

    updateSongLayoutClass();
    renderSongBody();
    el.songTitleBar.focus();
    window.scrollTo(0, 0);
  }

  function showList() {
    state.view = 'list';
    state.currentId = null;
    state.editingId = null;
    setAppMode('list');
    closeSongMorePanel();
    el.listToolbar.hidden = false;
    el.songToolbar.hidden = true;
    if (el.importToolbar) {
      el.importToolbar.hidden = true;
    }
    el.viewList.hidden = false;
    el.viewSong.hidden = true;
    if (el.viewImport) {
      el.viewImport.hidden = true;
    }
    updateSongLayoutClass();
    renderList();
  }

  function changeTranspose(delta) {
    setTranspose((state.transpose + delta) % 12, false);
  }

  function setTranspose(semitones, restoreFocus) {
    var cifra = findCifraById(state.currentId);
    if (!cifra) {
      return;
    }
    state.transpose = semitones || 0;
    setSavedTranspose(cifra, state.transpose);
    renderSongBody(true);
    closeSongKeyPanel(restoreFocus);
  }

  /* —— Sincronização —— */
  function applyRepoCifras(cifras, syncAt, memoryOnly) {
    state.repoCifras = Array.isArray(cifras) ? cifras : [];
    state.syncAt = syncAt || null;
    state.repoMemoryOnly = !!memoryOnly;
    refreshMergedCifras();
    if (state.view === 'list') {
      renderList();
    } else if (state.view === 'song' && state.currentId) {
      if (!findCifraById(state.currentId)) {
        showList();
      } else {
        renderSongBody();
        updateLocalActionsVisibility(findCifraById(state.currentId));
      }
    }
  }

  function syncOffline(skipMetadata) {
    if (el.btnSync.disabled) {
      return Promise.resolve();
    }
    el.btnSync.disabled = true;
    el.btnSync.textContent = 'A sincronizar…';
    setSyncStatus('A obter cifras atualizadas…', 'working');

    var url = CIFRAS_URL + '?t=' + String(Date.now());
    var syncAt = new Date().toISOString();
    var api = driveApi();
    var shouldSyncDrive = !!(api && api.isConnected() && api.getFolderId());
    var fromCache = false;

    return fetch(url, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) {
          throw new Error('HTTP ' + res.status);
        }
        fromCache = res.headers.get('X-Cifras-Cache') === 'offline';
        return res.json();
      })
      .then(function (data) {
        var cifras = Array.isArray(data) ? data : (data && data.cifras ? data.cifras : []);
        if (fromCache) {
          if ((!state.repoCifras.length || state.repoMemoryOnly) && cifras.length) {
            storageSet(STORAGE_CIFRAS, JSON.stringify(cifras));
            applyRepoCifras(cifras, state.syncAt);
          }
          updateSyncStatus();
          return null;
        }
        state.repoStorageFailed = !storageSet(STORAGE_CIFRAS, JSON.stringify(cifras));
        if (!state.repoStorageFailed) {
          var dateSaved = storageSet(STORAGE_SYNC_AT, syncAt);
          applyRepoCifras(cifras, dateSaved ? syncAt : state.syncAt);
        } else if (!state.repoCifras.length || state.repoMemoryOnly) {
          /* Sem cópia anterior, continuar a disponibilizar o catálogo enquanto está em memória. */
          applyRepoCifras(cifras, null, true);
        } else {
          updateSyncStatus();
        }
        if (!shouldSyncDrive) {
          return null;
        }
        setSyncStatus('A sincronizar o Google Drive…', 'working');
        return syncDriveFolder(skipMetadata).then(function () {
          updateSyncStatus();
        }).catch(function (driveErr) {
          setSyncStatus(state.repoStorageFailed
            ? 'Nem o catálogo nem o Drive foram atualizados offline. Vê os detalhes em Fontes.'
            : 'O Drive não foi atualizado. Vê os detalhes em Fontes.', 'error');
          console.warn('Drive sync failed:', driveErr);
        });
      })
      .catch(function (err) {
        /* Manter dados locais se existirem */
        var total = (state.repoMemoryOnly ? 0 : state.repoCifras.length) + state.driveCifras.length + state.localCifras.length;
        if (total > 0) {
          setSyncStatus('Sem ligação. A usar ' + total + (total === 1 ? ' cifra' : ' cifras') + ' offline.', 'ready');
        } else {
          setSyncStatus('Não foi possível sincronizar. Verifica a ligação.', 'error');
        }
        console.warn('Sync failed:', err);
      }).then(function () {
        el.btnSync.textContent = 'Sincronizar Offline';
        el.btnSync.disabled = false;
      });
  }

  /* —— Slug / ficheiro —— */
  function slugify(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'cifra';
  }

  function buildFilename(artist, title) {
    var a = String(artist || '').replace(/^\s+|\s+$/g, '');
    var t = String(title || '').replace(/^\s+|\s+$/g, '') || 'Sem título';
    if (a) {
      return a + ' - ' + t + '.txt';
    }
    return t + '.txt';
  }

  function buildTxtExport(artist, title, content) {
    var a = String(artist || '').replace(/^\s+|\s+$/g, '');
    var t = String(title || '').replace(/^\s+|\s+$/g, '') || 'Sem título';
    var header = a ? (a + ' - ' + t) : t;
    var body = String(content || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    if (body.indexOf(header) === 0) {
      return body;
    }
    return header + '\n\n' + body.replace(/^\n+/, '');
  }

  function uniqueLocalId(artist, title) {
    var base = 'local-' + slugify(artist + '-' + title);
    var id = base;
    var n = 2;
    var exists = function (candidate) {
      var i;
      for (i = 0; i < state.localCifras.length; i++) {
        if (state.localCifras[i].id === candidate) {
          return true;
        }
      }
      for (i = 0; i < state.repoCifras.length; i++) {
        if (state.repoCifras[i].id === candidate) {
          return true;
        }
      }
      for (i = 0; i < state.driveCifras.length; i++) {
        if (state.driveCifras[i].id === candidate) {
          return true;
        }
      }
      return false;
    };
    while (exists(id)) {
      id = base + '-' + n;
      n += 1;
    }
    return id;
  }

  /* —— Clipboard / download —— */
  function copyTextFallback(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).then(function () {
        return true;
      }).catch(function () {
        return copyTextFallback(text);
      });
    }
    return Promise.resolve(copyTextFallback(text));
  }

  function downloadTextFile(filename, text) {
    try {
      var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename || 'cifra.txt';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 250);
      return true;
    } catch (e) {
      return false;
    }
  }

  function exportCurrentLocalAsTxt(mode) {
    var cifra = findCifraById(state.currentId);
    if (!cifra || !isLocalCifra(cifra)) {
      return;
    }
    var text = buildTxtExport(cifra.artist, cifra.title, cifra.content);
    var filename = cifra.filename || buildFilename(cifra.artist, cifra.title);
    if (mode === 'download') {
      if (!downloadTextFile(filename, text)) {
        copyTextToClipboard(text).then(function (ok) {
          window.alert(ok
            ? 'Download indisponível neste Safari. O .txt foi copiado para a área de transferência.'
            : 'Não foi possível exportar o ficheiro.');
        });
      }
      return;
    }
    copyTextToClipboard(text).then(function (ok) {
      window.alert(ok ? 'Cifra copiada (.txt).' : 'Não foi possível copiar.');
    });
  }

  function deleteCurrentLocalCifra() {
    var cifra = findCifraById(state.currentId);
    if (!cifra || !isLocalCifra(cifra)) {
      return;
    }
    if (!window.confirm('Apagar a cifra local "' + (cifra.title || cifra.id) + '"?')) {
      return;
    }
    var next = [];
    var i;
    for (i = 0; i < state.localCifras.length; i++) {
      if (state.localCifras[i].id !== cifra.id) {
        next.push(state.localCifras[i]);
      }
    }
    saveLocalCifras(next);
    refreshMergedCifras();
    showList();
  }

  function uploadCurrentCifraToDrive() {
    var api = driveApi();
    var cifra = findCifraById(state.currentId);
    if (!api || !cifra) {
      return;
    }
    if (!api.isConnected()) {
      window.alert('Liga a conta Google nas definições Drive.');
      return;
    }
    if (!api.getFolderId()) {
      window.alert('Define o Folder ID nas definições Drive.');
      return;
    }
    if (!(isLocalCifra(cifra) || isDriveCifra(cifra))) {
      return;
    }

    var filename = cifra.filename || buildFilename(cifra.artist, cifra.title);
    var text = buildTxtExport(cifra.artist, cifra.title, cifra.content);
    var fileId = cifra.driveFileId || null;

    setDriveStatus('A enviar "' + filename + '" para o Drive…', false);
    if (el.btnUploadDrive) {
      el.btnUploadDrive.disabled = true;
    }
    if (el.btnDriveReupload) {
      el.btnDriveReupload.disabled = true;
    }

    api.uploadTxt({
      folderId: api.getFolderId(),
      filename: filename,
      content: text,
      fileId: fileId
    }).then(function (result) {
      var entry = {
        id: 'drive-' + result.id,
        artist: cifra.artist || '',
        title: cifra.title || filename.replace(/\.txt$/i, ''),
        filename: result.name || filename,
        content: cifra.content,
        source: 'drive',
        driveFileId: result.id,
        modifiedTime: new Date().toISOString()
      };
      var next = [];
      var replaced = false;
      var i;
      for (i = 0; i < state.driveCifras.length; i++) {
        if (state.driveCifras[i].driveFileId === result.id ||
            state.driveCifras[i].filename === entry.filename) {
          next.push(entry);
          replaced = true;
        } else {
          next.push(state.driveCifras[i]);
        }
      }
      if (!replaced) {
        next.push(entry);
      }
      var syncAt = new Date().toISOString();
      var cached = persistDriveCifras(next, syncAt);
      if (el.btnUploadDrive) {
        el.btnUploadDrive.disabled = false;
      }
      if (el.btnDriveReupload) {
        el.btnDriveReupload.disabled = false;
      }
      refreshDriveConnectionUi();
      var uploadMsg = result.created
        ? 'Cifra criada no Google Drive.'
        : 'Cifra atualizada no Google Drive.';
      window.alert(uploadMsg + (cached ? '' : ' Não foi possível atualizar a cópia offline.'));
      updateLocalActionsVisibility(findCifraById(state.currentId));
    }).catch(function (err) {
      if (el.btnUploadDrive) {
        el.btnUploadDrive.disabled = false;
      }
      if (el.btnDriveReupload) {
        el.btnDriveReupload.disabled = false;
      }
      refreshDriveConnectionUi();
      window.alert(err && err.message ? err.message : String(err));
    });
  }

  /* —— Criação, extração e edição —— */
  function setImportStatus(msg, isError) {
    if (!el.importStatus) {
      return;
    }
    el.importStatus.textContent = msg || '';
    if (isError) {
      el.importStatus.classList.add('is-error');
    } else {
      el.importStatus.classList.remove('is-error');
    }
  }

  function showImportFieldError(field, message) {
    setImportStatus(message, true);
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', 'import-status');
    field.focus();
  }

  function clearImportFieldError() {
    var field = el.importFields.querySelector('[aria-invalid="true"]');
    if (field) {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
      setImportStatus('');
    }
  }

  function updateImportFieldsVisibility(showExtractedEditor) {
    var adding = state.importMode === 'add';
    var showFields = !adding || showExtractedEditor;
    el.importFields.hidden = !showFields;
    el.importSaveActions.hidden = !showFields;
    el.importManualOption.hidden = !adding || showFields || state.importBusy;
    refreshImportDriveOption();
  }

  function refreshImportDriveOption() {
    var api = driveApi();
    el.btnImportSaveDrive.hidden = !(state.importMode !== 'edit' &&
      api && api.isConnected() && api.getFolderId() && navigator.onLine !== false);
  }

  function setImportBusy(busy) {
    state.importBusy = busy;
    el.btnPickImage.disabled = busy;
    el.btnPickPdf.disabled = busy;
    el.btnImportSave.disabled = busy;
    el.btnImportSaveDrive.disabled = busy;
  }

  function setImportDriveSaving(saving) {
    setImportBusy(saving);
    el.btnImportBack.disabled = saving;
    el.btnImportCancel.disabled = saving;
    el.btnImportCopy.disabled = saving;
    el.importArtist.readOnly = saving;
    el.importTitle.readOnly = saving;
    el.importContent.readOnly = saving;
  }

  function resetImportForm() {
    importSession += 1;
    setImportBusy(false);
    el.importPdfFile.value = '';
    if (el.importFile) {
      el.importFile.value = '';
    }
    if (el.importPreview) {
      el.importPreview.src =
        'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    }
    if (el.importPreviewWrap) {
      el.importPreviewWrap.hidden = true;
    }
    if (el.importArtist) {
      el.importArtist.value = '';
    }
    if (el.importTitle) {
      el.importTitle.value = '';
    }
    if (el.importContent) {
      el.importContent.value = '';
    }
    clearImportFieldError();
    setImportStatus('');
  }

  function setImportUiMode(mode) {
    state.importMode = mode;
    var editing = mode === 'edit';
    var manual = mode === 'manual';
    el.importToolbarTitle.textContent = editing ? 'Editar cifra' : manual ? 'Criar cifra' : 'Adicionar cifra';
    el.importPickRow.hidden = mode !== 'add';
    el.importPdfOption.hidden = mode !== 'add';
    el.importManualHint.hidden = !manual;
    el.importArtist.required = manual;
    el.importContent.placeholder = manual ? 'Escreve ou cola os acordes e a letra…' : 'Revê os acordes e o alinhamento da letra…';
    el.btnImportSave.textContent = editing ? 'Guardar alterações' : 'Guardar localmente';
    updateImportFieldsVisibility();
  }

  function leaveImportOrEdit() {
    var editId = state.editingId;
    if (state.importMode === 'manual') {
      showImportView('add');
      el.btnCreateCifra.focus();
      return;
    }
    importSession += 1;
    state.editingId = null;
    terminateOcrWorker();
    if (activePdfImport) {
      activePdfImport.cancel();
      activePdfImport = null;
    }
    if (editId && findCifraById(editId)) {
      openSong(editId);
      return;
    }
    showList();
    el.btnImport.focus();
  }

  function showImportView(mode, cifra) {
    state.view = 'import';
    state.editingId = cifra ? cifra.id : null;
    state.currentId = state.editingId;
    setAppMode('import');

    el.listToolbar.hidden = true;
    el.songToolbar.hidden = true;
    el.importToolbar.hidden = false;
    el.viewList.hidden = true;
    el.viewSong.hidden = true;
    el.viewImport.hidden = false;
    updateSongLayoutClass();
    resetImportForm();
    setImportUiMode(mode);
    window.scrollTo(0, 0);
  }

  function openEditCifra(id) {
    var cifra = findCifraById(id || state.currentId);
    if (!cifra || !(isLocalCifra(cifra) || isDriveCifra(cifra))) {
      return;
    }
    showImportView('edit', cifra);
    el.importArtist.value = cifra.artist || '';
    el.importTitle.value = cifra.title || '';
    el.importContent.value = cifra.content || '';
    setImportStatus(
      isDriveCifra(cifra)
        ? 'A editar cifra do Drive. Guarda para actualizar a cache local' +
          (driveApi() && driveApi().isConnected() ? ' e o ficheiro no Drive.' : '.')
        : 'A editar cifra local.'
    );
    el.importContent.focus();
  }

  function openImportView() {
    showImportView('add');
    el.importToolbarTitle.focus();
  }

  function openManualCreateView() {
    showImportView('manual');
    el.importArtist.focus();
  }

  function appBaseUrl() {
    var path = window.location.pathname || '/';
    if (path.charAt(path.length - 1) !== '/') {
      path = path.replace(/[^/]+$/, '');
    }
    if (!path) {
      path = '/';
    }
    return window.location.origin + path;
  }

  function tesseractVendorBase() {
    return appBaseUrl() + 'vendor/tesseract/';
  }

  function loadTesseractScript() {
    if (window.Tesseract) {
      return Promise.resolve(window.Tesseract);
    }
    if (tesseractLoadPromise) {
      return tesseractLoadPromise;
    }
    tesseractLoadPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = TESSERACT_SCRIPT;
      script.async = true;
      script.onload = function () {
        if (window.Tesseract) {
          resolve(window.Tesseract);
        } else {
          tesseractLoadPromise = null;
          reject(new Error('Tesseract não disponível'));
        }
      };
      script.onerror = function () {
        tesseractLoadPromise = null;
        reject(new Error('Falha a carregar o motor OCR'));
      };
      document.head.appendChild(script);
    });
    return tesseractLoadPromise;
  }

  function terminateOcrWorker() {
    if (!activeOcrWorker) {
      return Promise.resolve();
    }
    var worker = activeOcrWorker;
    activeOcrWorker = null;
    try {
      return worker.terminate().catch(function () {
        return null;
      });
    } catch (e) {
      return Promise.resolve();
    }
  }

  function preprocessImageFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) {
        reject(new Error('Sem ficheiro'));
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (!w || !h) {
            reject(new Error('Imagem inválida'));
            return;
          }
          var scale = 1;
          var maxSide = Math.max(w, h);
          if (maxSide > OCR_MAX_SIDE) {
            scale = OCR_MAX_SIDE / maxSide;
          }
          var cw = Math.max(1, Math.round(w * scale));
          var ch = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          var ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas indisponível'));
            return;
          }
          ctx.drawImage(img, 0, 0, cw, ch);
          try {
            var imageData = ctx.getImageData(0, 0, cw, ch);
            var d = imageData.data;
            var i;
            for (i = 0; i < d.length; i += 4) {
              var gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
              var v = (gray - 128) * 1.25 + 128;
              if (v < 0) {
                v = 0;
              }
              if (v > 255) {
                v = 255;
              }
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
            }
            ctx.putImageData(imageData, 0, 0);
          } catch (e) {
            /* Continuar com a imagem original se getImageData falhar */
          }
          resolve({ canvas: canvas, previewUrl: reader.result });
        };
        img.onerror = function () {
          reject(new Error('Não foi possível ler a imagem'));
        };
        img.src = reader.result;
      };
      reader.onerror = function () {
        reject(new Error('Falha a ler o ficheiro'));
      };
      reader.readAsDataURL(file);
    });
  }

  function normalizeOcrText(text) {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\n+|\n+$/g, '');
  }

  function guessMetaFromContent(text) {
    var lines = String(text || '').split('\n');
    var i;
    for (i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/^\s+|\s+$/g, '');
      if (!line) {
        continue;
      }
      var sep = ' - ';
      var idx = line.indexOf(sep);
      if (idx > 0 && idx < line.length - sep.length) {
        return {
          artist: line.substring(0, idx).replace(/^\s+|\s+$/g, ''),
          title: line.substring(idx + sep.length).replace(/^\s+|\s+$/g, '')
        };
      }
      break;
    }
    return { artist: '', title: '' };
  }

  function recognizeCanvas(canvas, session, reportProgress) {
    function checkSession() {
      if (session !== importSession) {
        throw new Error('Importação cancelada');
      }
    }
    var ready = activeOcrWorker ? Promise.resolve(activeOcrWorker) :
      loadTesseractScript().then(function (Tesseract) {
        checkSession();
        var base = tesseractVendorBase();
        var worker = Tesseract.createWorker({
          workerPath: base + 'worker.min.js',
          langPath: base,
          corePath: base + 'tesseract-core.wasm.js',
          workerBlobURL: false,
          logger: function (message) {
            if (session === importSession && reportProgress && message && message.status) {
              var pct = typeof message.progress === 'number'
                ? ' (' + Math.round(message.progress * 100) + '%)'
                : '';
              setImportStatus(message.status + pct);
            }
          }
        });
        activeOcrWorker = worker;
        return worker.load().then(function () {
          checkSession();
          return worker.loadLanguage(OCR_LANG);
        }).then(function () {
          checkSession();
          return worker.initialize(OCR_LANG);
        }).then(function () {
          return worker;
        }).catch(function (error) {
          if (activeOcrWorker === worker) {
            terminateOcrWorker();
          }
          throw error;
        });
      });

    return ready.then(function (worker) {
      checkSession();
      return worker.recognize(canvas);
    }).then(function (result) {
      return normalizeOcrText(result && result.data ? result.data.text : '');
    });
  }

  function runImportExtraction(file, pdf) {
    if (state.importMode !== 'add' || state.importBusy) {
      return;
    }
    var session = ++importSession;
    setImportBusy(true);
    updateImportFieldsVisibility(false);
    el.importPreviewWrap.hidden = true;
    clearImportFieldError();
    setImportStatus(pdf ? 'A preparar PDF…' : 'A preparar imagem…');

    var extraction;
    if (pdf) {
      activePdfImport = window.CifrasPdfImport.extract(file, {
        progress: function (page, total, ocr) {
          if (session === importSession) {
            setImportStatus((ocr ? 'A reconhecer digitalização' : 'A extrair texto') +
              ' · página ' + page + ' de ' + total + '…');
          }
        },
        recognize: function (canvas) {
          return recognizeCanvas(canvas, session, false);
        }
      });
      extraction = activePdfImport.result;
    } else {
      extraction = preprocessImageFile(file).then(function (prepared) {
        if (session !== importSession) {
          return {};
        }
        el.importPreview.src = prepared.previewUrl;
        el.importPreviewWrap.hidden = false;
        setImportStatus('A carregar motor OCR…');
        return recognizeCanvas(prepared.canvas, session, true).then(function (text) {
          return { text: text };
        });
      });
    }

    extraction.then(function (result) {
      if (session !== importSession) {
        return;
      }
      var text = result.text;
      if (text) {
        el.importContent.value = text;
        var guess = guessMetaFromContent(text);
        var filename = pdf ? file.name.replace(/\.pdf$/i, '') : '';
        var fileMeta = guessMetaFromContent(filename);
        if (pdf || !el.importArtist.value) {
          el.importArtist.value = guess.artist || fileMeta.artist;
        }
        if (pdf || !el.importTitle.value) {
          el.importTitle.value = guess.title || fileMeta.title || filename;
        }
      }
      var failed = result.failedPages && result.failedPages.length;
      if (failed) {
        setImportStatus('Não foi possível extrair texto ' + (failed === 1 ? 'da página ' : 'das páginas ') +
          result.failedPages.join(', ') + '. Podes completar a cifra no editor.', true);
      } else {
        setImportStatus(text
          ? 'Texto extraído. Revê os acordes e o alinhamento antes de guardar.'
          : 'Não foi encontrado texto. Podes colar ou escrever a cifra manualmente.');
      }
    }).catch(function (error) {
      if (session !== importSession) {
        return;
      }
      console.warn('Falha na extração:', error);
      var message = pdf && error.name === 'PasswordException'
        ? 'Este PDF está protegido. Escolhe uma cópia sem palavra-passe'
        : pdf && error.name === 'InvalidPDFException'
          ? 'O ficheiro não é um PDF válido'
          : error.message || 'Não foi possível extrair o texto';
      setImportStatus(message + '. Podes colar ou escrever a cifra manualmente.', true);
    }).then(function () {
      if (session !== importSession) {
        return;
      }
      activePdfImport = null;
      terminateOcrWorker();
      setImportBusy(false);
      updateImportFieldsVisibility(true);
    });
  }

  function finishEditAndOpen(id) {
    state.editingId = null;
    refreshMergedCifras();
    openSong(id);
  }

  function saveEditedLocalCifra(existing, artist, title, content) {
    var next = [];
    var i;
    var updated = null;
    for (i = 0; i < state.localCifras.length; i++) {
      if (state.localCifras[i].id === existing.id) {
        updated = {
          id: existing.id,
          artist: artist,
          title: title,
          filename: buildFilename(artist, title),
          content: content,
          source: 'local',
          tagId: existing.tagId,
          createdAt: existing.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        next.push(updated);
      } else {
        next.push(state.localCifras[i]);
      }
    }
    if (!updated) {
      setImportStatus('Cifra local já não existe.', true);
      return;
    }
    if (!storageSet(STORAGE_LOCAL_CIFRAS, JSON.stringify(next))) {
      setImportStatus('Não foi possível guardar (localStorage cheio ou bloqueado).', true);
      return;
    }
    state.localCifras = next;
    finishEditAndOpen(updated.id);
  }

  function saveEditedDriveCifra(existing, artist, title, content) {
    var filename = buildFilename(artist, title);
    var text = buildTxtExport(artist, title, content);
    var entry = {
      id: existing.id,
      artist: artist,
      title: title,
      filename: filename,
      content: content,
      source: 'drive',
      driveFileId: existing.driveFileId || null,
      modifiedTime: new Date().toISOString()
    };
    var next = [];
    var i;
    var found = false;
    for (i = 0; i < state.driveCifras.length; i++) {
      if (state.driveCifras[i].id === existing.id) {
        next.push(entry);
        found = true;
      } else {
        next.push(state.driveCifras[i]);
      }
    }
    if (!found) {
      setImportStatus('Cifra Drive já não existe na cache.', true);
      return;
    }

    var syncAt = new Date().toISOString();
    var api = driveApi();
    var canUpload = api && api.isConnected() && entry.driveFileId;

    function persistLocalOnly(msg) {
      if (!persistDriveCifras(next, syncAt)) {
        setImportStatus('Não foi possível guardar as alterações offline. O texto fica aberto para copiares ou tentares de novo.', true);
        return;
      }
      setImportStatus(msg || 'Alterações guardadas na cache local.');
      finishEditAndOpen(entry.id);
    }

    if (!canUpload) {
      persistLocalOnly(
        'Alterações guardadas na cache. Liga o Drive e usa «Actualizar no Drive» para enviar o ficheiro.'
      );
      return;
    }

    if (el.btnImportSave) {
      el.btnImportSave.disabled = true;
    }
    setImportStatus('A guardar e actualizar no Google Drive…');

    api.uploadTxt({
      folderId: api.getFolderId(),
      filename: filename,
      content: text,
      fileId: entry.driveFileId
    }).then(function (result) {
      entry.driveFileId = result.id || entry.driveFileId;
      entry.id = 'drive-' + entry.driveFileId;
      entry.filename = result.name || filename;
      entry.modifiedTime = new Date().toISOString();
      next = [];
      for (i = 0; i < state.driveCifras.length; i++) {
        if (state.driveCifras[i].driveFileId === entry.driveFileId ||
            state.driveCifras[i].id === existing.id) {
          next.push(entry);
        } else {
          next.push(state.driveCifras[i]);
        }
      }
      var cached = persistDriveCifras(next, syncAt);
      if (el.btnImportSave) {
        el.btnImportSave.disabled = false;
      }
      if (!cached) {
        setImportStatus('Alterações guardadas no Drive, mas a cópia offline não foi atualizada.', true);
        return;
      }
      finishEditAndOpen(entry.id);
    }).catch(function (err) {
      if (el.btnImportSave) {
        el.btnImportSave.disabled = false;
      }
      var cached = persistDriveCifras(next, syncAt);
      if (!cached) {
        setImportStatus('Não foi possível guardar no Drive nem neste dispositivo. Podes copiar as alterações.', true);
        return;
      }
      window.alert(
        'Cache local actualizada, mas o Drive falhou: ' +
        (err && err.message ? err.message : String(err))
      );
      finishEditAndOpen(entry.id);
    });
  }

  function saveImportedToDrive(artist, title, content) {
    var api = driveApi();
    var folderId = api && api.getFolderId();
    if (!api || !api.isConnected() || !folderId || navigator.onLine === false) {
      refreshImportDriveOption();
      setImportStatus('O Drive não está disponível. Podes guardar a cifra localmente.', true);
      return;
    }

    var filename = buildFilename(artist, title);
    setImportDriveSaving(true);
    setImportStatus('A guardar no Google Drive…');

    api.uploadTxt({
      folderId: folderId,
      filename: filename,
      content: buildTxtExport(artist, title, content),
      createOnly: true
    }).then(function (result) {
      if (!result.id) {
        throw new Error('O Drive não confirmou a criação do ficheiro.');
      }
      if (api.getFolderId() !== folderId || !api.isConnected()) {
        setImportStatus('Cifra guardada no Drive. Volta a sincronizar a pasta de destino para a veres no catálogo.');
        return;
      }
      var entry = {
        id: 'drive-' + result.id,
        artist: artist,
        title: title,
        filename: result.name || filename,
        content: content,
        source: 'drive',
        driveFileId: result.id,
        modifiedTime: new Date().toISOString()
      };
      var next = state.driveCifras.filter(function (cifra) {
        return cifra.driveFileId !== result.id;
      });
      next.push(entry);
      driveImportRevision += 1;
      if (!persistDriveCifras(next, state.driveSyncAt)) {
        applyDriveCifras(next, state.driveSyncAt);
        window.alert('Cifra guardada no Drive, mas não foi possível guardá-la para consulta offline.');
      }
      openSong(entry.id);
    }).catch(function (err) {
      setImportStatus('Não foi possível guardar no Drive. ' +
        (err && err.message ? err.message + ' ' : '') +
        'O texto continua no editor e pode ser guardado localmente.', true);
    }).finally(function () {
      setImportDriveSaving(false);
      refreshImportDriveOption();
    });
  }

  function saveImportedCifra(toDrive) {
    if (state.importBusy || (toDrive && state.importMode === 'edit')) {
      return;
    }
    var artist = el.importArtist.value.replace(/^\s+|\s+$/g, '');
    var title = el.importTitle.value.replace(/^\s+|\s+$/g, '');
    var content = el.importContent.value.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    clearImportFieldError();
    if (state.importMode === 'manual' && !artist) {
      showImportFieldError(el.importArtist, 'Indica um artista antes de guardar.');
      return;
    }
    if (!title) {
      showImportFieldError(el.importTitle, 'Indica um título antes de guardar.');
      return;
    }
    if (!content.replace(/^\s+|\s+$/g, '')) {
      showImportFieldError(el.importContent, 'O corpo da cifra está vazio.');
      return;
    }

    if (state.editingId) {
      var existing = findCifraById(state.editingId);
      if (!existing) {
        setImportStatus('Cifra a editar já não existe.', true);
        state.editingId = null;
        return;
      }
      if (isLocalCifra(existing)) {
        saveEditedLocalCifra(existing, artist, title, content);
        return;
      }
      if (isDriveCifra(existing)) {
        saveEditedDriveCifra(existing, artist, title, content);
        return;
      }
      setImportStatus('Só é possível editar cifras locais ou do Drive.', true);
      return;
    }

    if (toDrive) {
      saveImportedToDrive(artist, title, content);
      return;
    }
    var id = uniqueLocalId(artist, title);
    var entry = {
      id: id,
      artist: artist,
      title: title,
      filename: buildFilename(artist, title),
      content: content,
      source: 'local',
      tagId: tags.newId(),
      createdAt: new Date().toISOString()
    };

    var next = state.localCifras.slice();
    next.push(entry);
    if (!storageSet(STORAGE_LOCAL_CIFRAS, JSON.stringify(next))) {
      setImportStatus('Não foi possível guardar (localStorage cheio ou bloqueado).', true);
      return;
    }
    state.localCifras = next;
    refreshMergedCifras();
    openSong(id);
  }

  function copyImportAsTxt() {
    var artist = el.importArtist.value;
    var title = el.importTitle.value || 'Sem título';
    var content = el.importContent.value;
    var text = buildTxtExport(artist, title, content);
    copyTextToClipboard(text).then(function (ok) {
      setImportStatus(ok ? 'Texto .txt copiado.' : 'Não foi possível copiar.', !ok);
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
    if (el.btnSources) {
      el.btnSources.addEventListener('click', toggleSourcesPanel);
    }
    el.btnSourcesClose.addEventListener('click', dismissSourcesPanel);
    el.sourceFilter.addEventListener('change', function () {
      setSourceFilter(el.sourceFilter.value);
    });
    el.btnMoreTags.addEventListener('click', function () {
      if (!el.tagPicker.hidden) {
        closeTagPicker();
        return;
      }
      el.tagPickerSearch.value = '';
      el.tagPicker.hidden = false;
      el.btnMoreTags.setAttribute('aria-expanded', 'true');
      renderTagPicker();
      el.tagPickerSearch.focus();
    });
    el.tagPickerSearch.addEventListener('input', renderTagPicker);
    el.btnClearTagFilter.addEventListener('click', function () {
      setTagFilter('', '');
    });
    el.btnEmptyAction.addEventListener('click', function () {
      var action = el.btnEmptyAction.getAttribute('data-action');
      if (action === 'clear-tag') {
        setTagFilter('', '');
      } else if (action === 'reset') {
        el.searchInput.value = '';
        state.tagFilter = '';
        state.tagFilterLabel = '';
        setSourceFilter('all');
        el.searchInput.focus();
      } else {
        openSourcesPanel();
      }
    });
    if (el.btnSongMore) {
      el.btnSongMore.addEventListener('click', toggleSongMorePanel);
    }
    el.btnEditTags.addEventListener('click', openTagEditor);
    el.btnTagClose.addEventListener('click', closeTagEditor);
    el.btnTagCancel.addEventListener('click', closeTagEditor);
    el.btnAddTag.addEventListener('click', function () {
      addDraftTags(readTagInput());
      el.tagInput.focus();
    });
    el.tagInput.addEventListener('input', handleTagInput);
    el.tagInput.addEventListener('compositionend', handleTagInput);
    el.tagInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) {
        ev.preventDefault();
        if (readTagInput().length) {
          addDraftTags(readTagInput());
        }
      }
    });
    el.tagInput.addEventListener('paste', function (ev) {
      var value = ev.clipboardData && ev.clipboardData.getData('text/plain');
      if (value && /[,\r\n]/.test(value)) {
        ev.preventDefault();
        var input = el.tagInput;
        var combined = input.value.slice(0, input.selectionStart) + value + input.value.slice(input.selectionEnd);
        addDraftTags(combined.split(/[,\r\n]/));
      }
    });
    el.tagForm.addEventListener('submit', saveTagEditor);
    el.tagModal.addEventListener('click', function (ev) {
      if (ev.target === el.tagModal) {
        closeTagEditor();
      }
    });
    window.addEventListener('online', syncTags);
    window.addEventListener('online', syncReadingKeys);
    window.addEventListener('online', refreshImportDriveOption);
    window.addEventListener('offline', refreshImportDriveOption);
    window.addEventListener('focus', refreshImportDriveOption);
    window.addEventListener('storage', function (ev) {
      refreshImportDriveOption();
      if (ev.key === STORAGE_TAGS || ev.key === null) {
        refreshTags();
      }
    });
    el.btnSync.addEventListener('click', function () {
      syncOffline();
    });
    el.btnBack.addEventListener('click', function () {
      var currentId = state.currentId;
      showList();
      var buttons = el.songList.querySelectorAll('button[data-id]');
      for (var i = 0; i < buttons.length; i++) {
        if (buttons[i].getAttribute('data-id') === currentId) {
          buttons[i].focus();
          return;
        }
      }
      el.appTitle.focus();
    });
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
    el.btnSongKey.addEventListener('click', toggleSongKeyPanel);
    el.songKeyChoices.addEventListener('keydown', moveSongKeyFocus);
    el.btnReset.addEventListener('click', function () {
      setTranspose(0, true);
    });
    el.btnFontDown.addEventListener('click', function () {
      applyFontSize(state.fontSize - FONT_STEP);
    });
    el.btnFontUp.addEventListener('click', function () {
      applyFontSize(state.fontSize + FONT_STEP);
    });
    el.btnColumns.addEventListener('click', toggleTwoColumns);
    el.btnGuitar.addEventListener('click', toggleGuitarPanel);
    el.btnSongFullscreen.addEventListener('click', function () {
      setSongFullscreen(true, true);
    });
    el.btnExitSongFullscreen.addEventListener('click', function () {
      setSongFullscreen(false, true);
    });
    window.addEventListener('resize', updateGuitarScrollHint);
    el.btnGuitarNext.addEventListener('click', function () {
      guitarShapeIndex = (guitarShapeIndex + 1) % guitarShapes.length;
      drawGuitarPosition();
    });

    if (el.btnImport) {
      el.btnImport.addEventListener('click', openImportView);
    }
    el.btnCreateCifra.addEventListener('click', openManualCreateView);
    if (el.btnImportBack) {
      el.btnImportBack.addEventListener('click', leaveImportOrEdit);
    }
    if (el.btnImportCancel) {
      el.btnImportCancel.addEventListener('click', leaveImportOrEdit);
    }
    if (el.btnEditLocal) {
      el.btnEditLocal.addEventListener('click', function () {
        openEditCifra(state.currentId);
      });
    }
    if (el.btnEditDrive) {
      el.btnEditDrive.addEventListener('click', function () {
        openEditCifra(state.currentId);
      });
    }
    if (el.btnPickImage) {
      el.btnPickImage.addEventListener('click', function () {
        if (el.importFile) {
          el.importFile.click();
        }
      });
    }
    if (el.importFile) {
      el.importFile.addEventListener('change', function () {
        var files = el.importFile.files;
        if (!files || !files.length) {
          return;
        }
        var file = files[0];
        el.importFile.value = '';
        runImportExtraction(file, false);
      });
    }
    el.btnPickPdf.addEventListener('click', function () {
      el.importPdfFile.click();
    });
    el.importPdfFile.addEventListener('change', function () {
      var file = el.importPdfFile.files[0];
      if (file) {
        el.importPdfFile.value = '';
        runImportExtraction(file, true);
      }
    });
    el.importForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!el.importSaveActions.hidden && !el.btnImportSave.disabled) {
        saveImportedCifra();
      }
    });
    el.btnImportSaveDrive.addEventListener('click', function () {
      if (!el.importSaveActions.hidden && !el.btnImportSaveDrive.hidden) {
        saveImportedCifra(true);
      }
    });
    el.importFields.addEventListener('input', function (ev) {
      if (ev.target.getAttribute('aria-invalid') === 'true') {
        clearImportFieldError();
      }
    });
    if (el.btnImportCopy) {
      el.btnImportCopy.addEventListener('click', copyImportAsTxt);
    }
    if (el.btnExportTxt) {
      el.btnExportTxt.addEventListener('click', function () {
        exportCurrentLocalAsTxt('copy');
      });
    }
    if (el.btnDownloadTxt) {
      el.btnDownloadTxt.addEventListener('click', function () {
        exportCurrentLocalAsTxt('download');
      });
    }
    if (el.btnDeleteLocal) {
      el.btnDeleteLocal.addEventListener('click', deleteCurrentLocalCifra);
    }
    if (el.btnUploadDrive) {
      el.btnUploadDrive.addEventListener('click', uploadCurrentCifraToDrive);
    }
    if (el.btnDriveReupload) {
      el.btnDriveReupload.addEventListener('click', uploadCurrentCifraToDrive);
    }
    if (el.btnDriveMain) {
      el.btnDriveMain.addEventListener('click', connectDriveAndPickFolder);
    }
    if (el.btnDriveAdvanced) {
      el.btnDriveAdvanced.addEventListener('click', function () {
        var open = el.driveAdvanced && el.driveAdvanced.hidden;
        setDriveAdvancedOpen(!!open);
      });
    }
    if (el.btnDriveGear) {
      el.btnDriveGear.addEventListener('click', function () {
        var open = el.driveSettings && el.driveSettings.hidden;
        setDriveSettingsOpen(!!open);
        if (open) {
          fillDriveConfigFields();
        }
      });
    }
    if (el.btnDriveSaveConfig) {
      el.btnDriveSaveConfig.addEventListener('click', saveDriveConfigFromForm);
    }
    if (el.btnDriveDisconnect) {
      el.btnDriveDisconnect.addEventListener('click', disconnectDrive);
    }
    if (el.btnDriveSync) {
      el.btnDriveSync.addEventListener('click', function () {
        syncDriveFolder().catch(function () {
          /* status já actualizado */
        });
      });
    }
    if (el.btnDriveFolderClose) {
      el.btnDriveFolderClose.addEventListener('click', closeFolderPicker);
    }
    if (el.btnDriveFolderUp) {
      el.btnDriveFolderUp.addEventListener('click', folderPickerGoUp);
    }
    if (el.btnDriveFolderUse) {
      el.btnDriveFolderUse.addEventListener('click', useCurrentPickerFolder);
    }
    if (el.driveFolderModal) {
      el.driveFolderModal.addEventListener('click', function (ev) {
        if (ev.target === el.driveFolderModal) {
          closeFolderPicker();
        }
      });
    }

    document.addEventListener('click', function (ev) {
      if (!el.songKeyPanel.hidden && !el.songKeyPanel.contains(ev.target) &&
          !el.btnSongKey.contains(ev.target)) {
        closeSongKeyPanel(false);
      }
      if (!el.tagPicker.hidden && !el.tagFilterRow.contains(ev.target)) {
        closeTagPicker();
      }
      if (!el.sourcesPanel.hidden && el.driveFolderModal.hidden && !el.driveFolderModal.contains(ev.target) &&
          !el.sourcesPanel.contains(ev.target) && !el.btnSources.contains(ev.target) &&
          !el.btnEmptyAction.contains(ev.target)) {
        closeSourcesPanel();
      }
      if (!el.songMorePanel.hidden && !el.songMoreWrap.contains(ev.target)) {
        closeSongMorePanel();
      }
    });
    document.addEventListener('focus', function (ev) {
      if (!el.songKeyPanel.hidden && !el.songKeyPanel.contains(ev.target) &&
          !el.btnSongKey.contains(ev.target)) {
        closeSongKeyPanel(false);
      }
      if (!el.tagPicker.hidden && !el.tagFilterRow.contains(ev.target)) {
        closeTagPicker();
      }
      if (!el.sourcesPanel.hidden && el.driveFolderModal.hidden &&
          !el.sourcesPanel.contains(ev.target) && !el.btnSources.contains(ev.target)) {
        closeSourcesPanel();
      }
      if (!el.songMorePanel.hidden && !el.songMoreWrap.contains(ev.target)) {
        closeSongMorePanel();
      }
    }, true);
    document.addEventListener('keydown', function (ev) {
      if (!el.tagModal.hidden) {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          closeTagEditor();
        } else if (ev.key === 'Tab') {
          var first = el.btnTagClose;
          var last = el.tagForm.querySelector('button[type="submit"]');
          if (ev.shiftKey && document.activeElement === first) {
            ev.preventDefault();
            last.focus();
          } else if (!ev.shiftKey && document.activeElement === last) {
            ev.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (ev.key !== 'Escape') {
        return;
      }
      if (!el.driveFolderModal.hidden) {
        closeFolderPicker();
        el.btnDriveMain.focus();
      } else if (!el.sourcesPanel.hidden) {
        dismissSourcesPanel();
      } else if (!el.tagPicker.hidden) {
        closeTagPicker();
        el.btnMoreTags.focus();
      } else if (!el.songMorePanel.hidden) {
        closeSongMorePanel();
        el.btnSongMore.focus();
      } else if (!el.songKeyPanel.hidden) {
        closeSongKeyPanel(true);
      } else if (state.songFullscreen) {
        setSongFullscreen(false, true);
      } else {
        return;
      }
      ev.preventDefault();
    });

    var searchTimer = null;
    el.searchInput.addEventListener('input', function () {
      if (searchTimer) {
        clearTimeout(searchTimer);
      }
      searchTimer = setTimeout(function () {
        state.searchQuery = el.searchInput.value;
        renderList();
      }, 120);
    });
  }

  /* —— Boot —— */
  function init() {
    cacheDom();
    tagStore = tags.createStore(function () { return storageGet(STORAGE_TAGS); }, function (value) {
      return storageSet(STORAGE_TAGS, value);
    });
    readingKeyStore = readingKeys.createStore(function () { return storageGet(readingKeys.FILE); }, function (value) {
      return storageSet(readingKeys.FILE, value);
    });
    legacyTransposes = loadLegacyTransposes();
    visibleTags = tagStore.visible(metadataFolder());
    setAppMode('list');

    var savedTheme = storageGet(STORAGE_THEME);
    applyTheme(savedTheme === 'light' ? 'light' : 'dark');

    var savedFont = storageGet(STORAGE_FONT);
    applyFontSize(savedFont ? Number(savedFont) : FONT_DEFAULT);

    applyTwoColumns(storageGet(STORAGE_COLUMNS) === '1');

    state.localCifras = loadLocalCifras();

    var stored = loadCifrasFromStorage();
    applyRepoCifras(stored.cifras, stored.syncAt);

    var driveStored = loadDriveCifrasFromStorage();
    applyDriveCifras(driveStored.cifras, driveStored.syncAt);

    showList();
    bindEvents();
    refreshDriveConnectionUi();
    registerServiceWorker();

    if (window.location.search && window.location.search.indexOf('drive=connected') !== -1) {
      if (window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState({}, '', './index.html');
      }
    }

    var apiBoot = driveApi();
    if (apiBoot && typeof apiBoot.preloadAuth === 'function') {
      apiBoot.preloadAuth();
    }

    /* Tentar sync automático na abertura (não bloqueia UI) */
    syncTags();
    syncReadingKeys();
    syncOffline(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
