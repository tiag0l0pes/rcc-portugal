/* Google Drive + GIS Token Client + Drive API v3 — ES2017
   Expõe window.CifrasDrive. Sem client_secret; access_token via popup GIS. */
(function (global) {
  'use strict';

  var GSI_SRC = 'https://accounts.google.com/gsi/client';
  var DRIVE_API = 'https://www.googleapis.com/drive/v3';
  var DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
  var SCOPE = 'https://www.googleapis.com/auth/drive';
  var TOKEN_SKEW_MS = 60 * 1000;

  var LS_CLIENT_ID = 'cifras_drive_client_id_v1';
  var LS_FOLDER_ID = 'cifras_drive_folder_id_v1';
  var LS_FOLDER_NAME = 'cifras_drive_folder_name_v1';
  var LS_ACCESS = 'cifras_drive_access_token_v1';
  var LS_EXPIRES = 'cifras_drive_expires_at_v1';
  var LS_REFRESH = 'cifras_drive_refresh_token_v1';
  var LS_EMAIL = 'cifras_drive_email_v1';
  var LS_VERIFIER = 'cifras_drive_pkce_verifier_v1';
  var LS_STATE = 'cifras_drive_oauth_state_v1';
  var LS_PICK_AFTER = 'cifras_drive_pick_after_login_v1';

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

  function fileConfig() {
    var cfg = global.CIFRAS_DRIVE_CONFIG;
    if (!cfg || typeof cfg !== 'object') {
      return { CLIENT_ID: '', FOLDER_ID: '' };
    }
    return {
      CLIENT_ID: cfg.CLIENT_ID ? String(cfg.CLIENT_ID) : '',
      FOLDER_ID: cfg.FOLDER_ID ? String(cfg.FOLDER_ID) : ''
    };
  }

  function getClientId() {
    var fromLs = storageGet(LS_CLIENT_ID);
    if (fromLs && String(fromLs).replace(/^\s+|\s+$/g, '')) {
      return String(fromLs).replace(/^\s+|\s+$/g, '');
    }
    return fileConfig().CLIENT_ID.replace(/^\s+|\s+$/g, '');
  }

  /**
   * Aceita ID nu ou URL tipo
   * https://drive.google.com/drive/folders/XXXX
   */
  function extractFolderId(input) {
    var s = String(input || '').replace(/^\s+|\s+$/g, '');
    if (!s) {
      return '';
    }
    var m = s.match(/\/folders\/([a-zA-Z0-9_-]+)/);
    if (m) {
      return m[1];
    }
    m = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (m) {
      return m[1];
    }
    if (/^[a-zA-Z0-9_-]+$/.test(s)) {
      return s;
    }
    return s;
  }

  function getFolderId() {
    var fromLs = storageGet(LS_FOLDER_ID);
    if (fromLs && String(fromLs).replace(/^\s+|\s+$/g, '')) {
      return extractFolderId(String(fromLs));
    }
    return extractFolderId(fileConfig().FOLDER_ID);
  }

  function setConfig(clientId, folderId, folderName) {
    var c = clientId == null ? '' : String(clientId).replace(/^\s+|\s+$/g, '');
    var f = folderId == null ? '' : String(folderId).replace(/^\s+|\s+$/g, '');
    if (c) {
      storageSet(LS_CLIENT_ID, c);
    } else {
      storageRemove(LS_CLIENT_ID);
    }
    if (f) {
      storageSet(LS_FOLDER_ID, extractFolderId(f) || f);
      if (folderName != null && String(folderName).replace(/^\s+|\s+$/g, '')) {
        storageSet(LS_FOLDER_NAME, String(folderName).replace(/^\s+|\s+$/g, ''));
      }
    } else if (folderId === '' || folderId === null) {
      storageRemove(LS_FOLDER_ID);
      storageRemove(LS_FOLDER_NAME);
    }
  }

  function setSelectedFolder(folderId, folderName) {
    var id = extractFolderId(folderId);
    if (!id) {
      storageRemove(LS_FOLDER_ID);
      storageRemove(LS_FOLDER_NAME);
      return;
    }
    storageSet(LS_FOLDER_ID, id);
    if (folderName) {
      storageSet(LS_FOLDER_NAME, String(folderName).replace(/^\s+|\s+$/g, ''));
    }
  }

  function getFolderName() {
    return storageGet(LS_FOLDER_NAME) || '';
  }

  function setPickAfterLogin(enabled) {
    if (enabled) {
      storageSet(LS_PICK_AFTER, '1');
    } else {
      storageRemove(LS_PICK_AFTER);
    }
  }

  function consumePickAfterLogin() {
    var v = storageGet(LS_PICK_AFTER);
    storageRemove(LS_PICK_AFTER);
    return v === '1';
  }

  function appBasePath() {
    var path = global.location.pathname || '/';
    if (/\.html?$/i.test(path)) {
      var idxHtml = path.lastIndexOf('/');
      return idxHtml < 0 ? '/' : path.substring(0, idxHtml + 1);
    }
    if (path.charAt(path.length - 1) !== '/') {
      path += '/';
    }
    return path;
  }

  function getRedirectUri() {
    /* Mantido para documentação; o Token Client GIS não usa redirect de code. */
    return global.location.origin + appBasePath() + 'oauth-callback.html';
  }

  function getAppOrigin() {
    return global.location.origin;
  }

  var gsiLoadPromise = null;
  var tokenClient = null;
  var pendingTokenResolvers = null;

  function loadGsiClient() {
    if (global.google && global.google.accounts && global.google.accounts.oauth2) {
      return Promise.resolve();
    }
    if (gsiLoadPromise) {
      return gsiLoadPromise;
    }
    gsiLoadPromise = new Promise(function (resolve, reject) {
      var existing = global.document.querySelector('script[data-cifras-gsi="1"]');
      if (existing) {
        var checks = 0;
        var timer = global.setInterval(function () {
          checks += 1;
          if (global.google && global.google.accounts && global.google.accounts.oauth2) {
            global.clearInterval(timer);
            resolve();
          } else if (checks > 100) {
            global.clearInterval(timer);
            reject(new Error('Google Identity Services não inicializou (timeout).'));
          }
        }, 50);
        return;
      }
      var s = global.document.createElement('script');
      s.src = GSI_SRC;
      s.async = true;
      s.setAttribute('data-cifras-gsi', '1');
      s.onload = function () {
        var checks = 0;
        var timer = global.setInterval(function () {
          checks += 1;
          if (global.google && global.google.accounts && global.google.accounts.oauth2) {
            global.clearInterval(timer);
            resolve();
          } else if (checks > 100) {
            global.clearInterval(timer);
            reject(new Error('Google Identity Services não inicializou após carregar o script.'));
          }
        }, 50);
      };
      s.onerror = function () {
        gsiLoadPromise = null;
        reject(new Error(
          'Não foi possível carregar Google Identity Services. Verifica a rede / se o browser é suportado (Chrome, Edge, Safari recente).'
        ));
      };
      global.document.head.appendChild(s);
    });
    return gsiLoadPromise;
  }

  function clearPkceTemp() {
    storageRemove(LS_VERIFIER);
    storageRemove(LS_STATE);
  }

  function clearSession() {
    var old = storageGet(LS_ACCESS);
    storageRemove(LS_ACCESS);
    storageRemove(LS_EXPIRES);
    storageRemove(LS_REFRESH);
    storageRemove(LS_EMAIL);
    clearPkceTemp();
    tokenClient = null;
    if (old && global.google && global.google.accounts && global.google.accounts.oauth2 &&
        typeof global.google.accounts.oauth2.revoke === 'function') {
      try {
        global.google.accounts.oauth2.revoke(old, function () {});
      } catch (e) {
        /* ignore */
      }
    }
  }

  function storeAccessToken(accessToken, expiresIn) {
    if (!accessToken) {
      throw new Error('Resposta OAuth sem access_token.');
    }
    storageSet(LS_ACCESS, accessToken);
    var sec = Number(expiresIn);
    if (isNaN(sec) || sec <= 0) {
      sec = 3600;
    }
    storageSet(LS_EXPIRES, String(Date.now() + sec * 1000));
    /* Modelo Token GIS não devolve refresh_token */
    storageRemove(LS_REFRESH);
  }

  function isConnected() {
    return tokenStillValid();
  }

  function getStoredEmail() {
    return storageGet(LS_EMAIL) || '';
  }

  function tokenStillValid() {
    var token = storageGet(LS_ACCESS);
    var exp = Number(storageGet(LS_EXPIRES) || 0);
    if (!token) {
      return false;
    }
    return Date.now() + TOKEN_SKEW_MS < exp;
  }

  function fetchAccountEmail(accessToken) {
    return fetch(DRIVE_API + '/about?fields=user(emailAddress,displayName)', {
      headers: { Authorization: 'Bearer ' + accessToken }
    }).then(function (res) {
      if (!res.ok) {
        return '';
      }
      return res.json().then(function (data) {
        var email = data && data.user && data.user.emailAddress
          ? String(data.user.emailAddress)
          : '';
        if (email) {
          storageSet(LS_EMAIL, email);
        }
        return email;
      });
    }).catch(function () {
      return '';
    });
  }

  function ensureTokenClient() {
    return loadGsiClient().then(function () {
      var clientId = getClientId();
      if (!clientId) {
        throw new Error('Define o Google OAuth Client ID nas definições Drive.');
      }
      if (tokenClient && tokenClient._cifrasClientId === clientId) {
        return tokenClient;
      }
      tokenClient = global.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        callback: function (tokenResponse) {
          var resolvers = pendingTokenResolvers;
          pendingTokenResolvers = null;
          if (!resolvers) {
            return;
          }
          if (tokenResponse && tokenResponse.error) {
            resolvers.reject(new Error(
              tokenResponse.error_description || tokenResponse.error || 'Login Google cancelado.'
            ));
            return;
          }
          if (!tokenResponse || !tokenResponse.access_token) {
            resolvers.reject(new Error('Google não devolveu access_token.'));
            return;
          }
          try {
            storeAccessToken(tokenResponse.access_token, tokenResponse.expires_in);
            resolvers.resolve(tokenResponse.access_token);
          } catch (err) {
            resolvers.reject(err);
          }
        },
        error_callback: function (err) {
          var resolvers = pendingTokenResolvers;
          pendingTokenResolvers = null;
          if (!resolvers) {
            return;
          }
          var msg = (err && (err.message || err.type)) ? String(err.message || err.type) : 'Falha no login Google.';
          resolvers.reject(new Error(msg));
        }
      });
      tokenClient._cifrasClientId = clientId;
      return tokenClient;
    });
  }

  /**
   * Pede access_token via GIS. O TokenClient tem de estar já criado (preloadAuth)
   * para requestAccessToken correr no mesmo clique (Chrome bloqueia popups após await).
   */
  function requestAccessTokenSync(promptValue) {
    if (!tokenClient) {
      return Promise.reject(new Error(
        'Google ainda a carregar. Espera 1–2s e clica outra vez em «Ligar Drive».'
      ));
    }
    return new Promise(function (resolve, reject) {
      if (pendingTokenResolvers) {
        reject(new Error('Já existe um login Google em curso.'));
        return;
      }
      pendingTokenResolvers = { resolve: resolve, reject: reject };
      try {
        var opts = { prompt: promptValue ? String(promptValue) : '' };
        tokenClient.requestAccessToken(opts);
      } catch (err) {
        pendingTokenResolvers = null;
        reject(err);
      }
    });
  }

  /**
   * Login interactivo (popup GIS). Chamar a partir de um clique do utilizador.
   * Pré-carrega com preloadAuth() no boot.
   */
  function beginLogin() {
    var clientId = getClientId();
    if (!clientId) {
      return Promise.reject(new Error('Define o Google OAuth Client ID nas definições Drive.'));
    }
    if (!tokenClient) {
      /* Arranca o load; o utilizador tem de clicar de novo com o gesto fresco. */
      preloadAuth();
      return Promise.reject(new Error(
        'A carregar Google Identity Services… clica outra vez em «Ligar Drive».'
      ));
    }
    if (tokenClient._cifrasClientId !== clientId) {
      tokenClient = null;
      return ensureTokenClient().then(function () {
        return Promise.reject(new Error(
          'Client ID actualizado. Clica outra vez em «Ligar Drive».'
        ));
      });
    }
    return requestAccessTokenSync('consent').then(function (token) {
      return fetchAccountEmail(token).then(function () {
        return token;
      });
    });
  }

  function logout() {
    clearSession();
  }

  /**
   * Legacy: oauth-callback.html do fluxo code+PKCE.
   * O Token Client não usa esta página.
   */
  function handleOAuthCallback() {
    return Promise.reject(new Error(
      'Este callback era do fluxo antigo (authorization code). ' +
      'Usa «Ligar Drive» na app — o login Google abre num popup (GIS Token).'
    ));
  }

  function refreshAccessToken() {
    /* Sem refresh_token: tenta renovar via GIS (pode falhar sem gesto do utilizador). */
    if (!tokenClient) {
      return ensureTokenClient().then(function () {
        return requestAccessTokenSync('');
      }).then(function (token) {
        return fetchAccountEmail(token).then(function () {
          return token;
        });
      });
    }
    return requestAccessTokenSync('').then(function (token) {
      return fetchAccountEmail(token).then(function () {
        return token;
      });
    });
  }

  function ensureAccessToken() {
    if (tokenStillValid()) {
      return Promise.resolve(storageGet(LS_ACCESS));
    }
    return refreshAccessToken().catch(function () {
      clearSession();
      return Promise.reject(new Error(
        'Sessão Google expirada. Clica «Ligar Drive» outra vez para renovar.'
      ));
    });
  }

  function preloadAuth() {
    return loadGsiClient()
      .then(function () {
        return ensureTokenClient();
      })
      .catch(function () {
        /* Silencioso no boot; o erro aparece ao clicar Ligar Drive. */
        return null;
      });
  }

  function driveFetch(url, options, allowRetry) {
    var opts = options || {};
    var retry = allowRetry !== false;
    return ensureAccessToken().then(function (token) {
      var headers = {};
      var hk;
      if (opts.headers) {
        for (hk in opts.headers) {
          if (Object.prototype.hasOwnProperty.call(opts.headers, hk)) {
            headers[hk] = opts.headers[hk];
          }
        }
      }
      headers.Authorization = 'Bearer ' + token;
      return fetch(url, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body
      }).then(function (res) {
        if (res.status === 401 && retry) {
          storageRemove(LS_ACCESS);
          storageRemove(LS_EXPIRES);
          return refreshAccessToken().then(function () {
            return driveFetch(url, opts, false);
          }).catch(function (err) {
            clearSession();
            return Promise.reject(err);
          });
        }
        return res;
      });
    });
  }

  function listChildFolders(parentId) {
    var parent = parentId ? String(parentId) : 'root';
    var collected = [];

    function page(pageToken) {
      var q = "'" + parent + "' in parents and trashed = false and " +
        "mimeType = 'application/vnd.google-apps.folder'";
      var url = DRIVE_API + '/files?q=' + encodeURIComponent(q) +
        '&fields=' + encodeURIComponent('nextPageToken,files(id,name)') +
        '&orderBy=name&pageSize=100' +
        '&spaces=drive&supportsAllDrives=true&includeItemsFromAllDrives=true';
      if (pageToken) {
        url += '&pageToken=' + encodeURIComponent(pageToken);
      }
      return driveFetch(url).then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok) {
            var msg = (data && data.error && data.error.message) || ('HTTP ' + res.status);
            throw new Error(String(msg));
          }
          var files = (data && data.files) || [];
          var i;
          for (i = 0; i < files.length; i++) {
            if (files[i] && files[i].id) {
              collected.push({
                id: files[i].id,
                name: files[i].name || '(sem nome)'
              });
            }
          }
          if (data.nextPageToken) {
            return page(data.nextPageToken);
          }
          return collected;
        });
      });
    }

    return page(null);
  }

  function getFileMeta(fileId) {
    if (!fileId) {
      return Promise.reject(new Error('fileId em falta.'));
    }
    var url = DRIVE_API + '/files/' + encodeURIComponent(fileId) +
      '?fields=id,name,mimeType&supportsAllDrives=true';
    return driveFetch(url).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) {
          var msg = (data && data.error && data.error.message) || ('HTTP ' + res.status);
          throw new Error(String(msg));
        }
        return data;
      });
    });
  }

  function listTxtFiles(folderId) {
    var fid = extractFolderId(folderId || getFolderId());
    if (!fid) {
      return Promise.reject(new Error('Folder ID em falta.'));
    }

    var collected = [];

    function page(pageToken) {
      /* text/plain ou nome .txt (mime no Drive por vezes não é text/plain). */
      var q = "'" + fid + "' in parents and trashed = false and " +
        "(mimeType = 'text/plain' or name contains '.txt')";
      var url = DRIVE_API + '/files?q=' + encodeURIComponent(q) +
        '&fields=' + encodeURIComponent('nextPageToken,files(id,name,modifiedTime,mimeType)') +
        '&pageSize=100&spaces=drive&supportsAllDrives=true&includeItemsFromAllDrives=true';
      if (pageToken) {
        url += '&pageToken=' + encodeURIComponent(pageToken);
      }
      return driveFetch(url).then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok) {
            var msg = (data && data.error && data.error.message) || ('HTTP ' + res.status);
            throw new Error(String(msg));
          }
          var files = (data && data.files) || [];
          var i;
          for (i = 0; i < files.length; i++) {
            var f = files[i];
            var name = f && f.name ? String(f.name) : '';
            if (/\.txt$/i.test(name)) {
              collected.push({
                id: f.id,
                name: name,
                modifiedTime: f.modifiedTime || ''
              });
            }
          }
          if (data.nextPageToken) {
            return page(data.nextPageToken);
          }
          return collected;
        });
      });
    }

    return page(null);
  }

  function downloadFile(fileId) {
    if (!fileId) {
      return Promise.reject(new Error('fileId em falta.'));
    }
    var url = DRIVE_API + '/files/' + encodeURIComponent(fileId) +
      '?alt=media&supportsAllDrives=true';
    return driveFetch(url).then(function (res) {
      if (!res.ok) {
        return res.text().then(function (t) {
          throw new Error(t || ('HTTP ' + res.status));
        });
      }
      return res.text();
    });
  }

  function updateTxtFile(fileId, content) {
    var url = DRIVE_UPLOAD + '/files/' + encodeURIComponent(fileId) +
      '?uploadType=media&supportsAllDrives=true';
    return driveFetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'text/plain; charset=UTF-8' },
      body: content
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) {
          var msg = (data && data.error && data.error.message) || ('HTTP ' + res.status);
          throw new Error(String(msg));
        }
        return data;
      });
    });
  }

  function createMultipartFile(folderId, filename, content, mimeType, request) {
    var fid = extractFolderId(folderId || getFolderId());
    if (!fid) {
      return Promise.reject(new Error('Folder ID em falta.'));
    }
    var boundary = '-------cifras_boundary_' + String(Date.now());
    var meta = JSON.stringify({
      name: filename,
      parents: [fid],
      mimeType: mimeType
    });
    var body =
      '--' + boundary + '\r\n' +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      meta + '\r\n' +
      '--' + boundary + '\r\n' +
      'Content-Type: ' + mimeType + '; charset=UTF-8\r\n\r\n' +
      String(content || '') + '\r\n' +
      '--' + boundary + '--';

    var url = DRIVE_UPLOAD + '/files?uploadType=multipart&supportsAllDrives=true';
    return request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
      body: body
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) {
          var msg = (data && data.error && data.error.message) || ('HTTP ' + res.status);
          throw new Error(String(msg));
        }
        return data;
      });
    });
  }

  function createTxtFile(folderId, filename, content) {
    return createMultipartFile(folderId, filename, content, 'text/plain', driveFetch);
  }

  function escapeDriveQueryValue(value) {
    return value.replace(/[\\']/g, '\\$&');
  }

  function jsonFiles(folderId, filename) {
    var token = storageGet(LS_ACCESS);
    var v2 = 'https://www.googleapis.com/drive/v2/files/';

    function checkSession() {
      if (!tokenStillValid() || storageGet(LS_ACCESS) !== token || getFolderId() !== folderId) {
        throw new Error('A ligação ou a pasta do Drive mudou. Volta a sincronizar «' + filename + '».');
      }
    }

    function request(url, options) {
      return Promise.resolve().then(function () {
        checkSession();
        var opts = options || {};
        return fetch(url, {
          cache: 'no-store',
          method: opts.method || 'GET',
          headers: Object.assign({ Authorization: 'Bearer ' + token }, opts.headers),
          body: opts.body
        });
      }).then(function (res) {
        checkSession();
        if (!res.ok) {
          if (res.status === 401) {
            storageRemove(LS_ACCESS);
            storageRemove(LS_EXPIRES);
          }
          var err = new Error('Não foi possível sincronizar «' + filename + '» (HTTP ' + res.status + ').');
          err.status = res.status;
          throw err;
        }
        return res;
      });
    }

    function json(url) {
      return request(url).then(function (res) { return res.json(); });
    }

    function find(key, pageToken, found) {
      var q = "'" + escapeDriveQueryValue(key) + "' in parents and trashed = false and name = '" +
        escapeDriveQueryValue(filename) + "'";
      var url = DRIVE_API + '/files?q=' + encodeURIComponent(q) +
        '&fields=nextPageToken,files(id)&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true';
      if (pageToken) {
        url += '&pageToken=' + encodeURIComponent(pageToken);
      }
      return json(url).then(function (data) {
        var files = found.concat(data.files || []);
        if (files.length > 1) {
          throw new Error('Há mais de um ficheiro «' + filename + '» nesta pasta. Mantém apenas o ficheiro reconciliado e tenta de novo.');
        }
        return data.nextPageToken ? find(key, data.nextPageToken, files) : files[0];
      });
    }

    return {
      folderId: function () {
        checkSession();
        return folderId !== 'root'
          ? Promise.resolve(folderId)
          : json(DRIVE_API + '/files/root?fields=id').then(function (data) { return data.id; });
      },
      read: function (key) {
        return find(key, null, []).then(function (file) {
          if (!file) {
            return null;
          }
          var id = encodeURIComponent(file.id);
          // A v2 fornece um ETag de metadados para o PUT condicional do conteúdo.
          return json(v2 + id + '?fields=etag,title,labels(trashed),parents(id)&supportsAllDrives=true')
            .then(function (meta) {
              if (!meta.etag || meta.title !== filename || (meta.labels && meta.labels.trashed) ||
                  !(meta.parents || []).some(function (parent) { return parent.id === key; })) {
                throw new Error('O ficheiro «' + filename + '» mudou de nome ou pasta, ou não permite uma atualização segura.');
              }
              return request(DRIVE_API + '/files/' + id + '?alt=media&supportsAllDrives=true')
                .then(function (res) { return res.text(); })
                .then(function (text) { return { id: file.id, etag: meta.etag, text: text }; });
            });
        });
      },
      write: function (key, file, content) {
        if (!file) {
          return createMultipartFile(key, filename, content, 'application/json', request);
        }
        return request('https://www.googleapis.com/upload/drive/v2/files/' + encodeURIComponent(file.id) +
          '?uploadType=media&supportsAllDrives=true', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json; charset=UTF-8', 'If-Match': file.etag },
          body: content
        });
      }
    };
  }

  /**
   * Cria ou actualiza. Se fileId for passado, faz PATCH; senão procura por nome na pasta
   * e actualiza, ou cria novo. createOnly recusa substituir ficheiros existentes.
   */
  function uploadTxt(options) {
    var opts = options || {};
    var folderId = extractFolderId(opts.folderId || getFolderId());
    var filename = opts.filename;
    var content = opts.content == null ? '' : String(opts.content);
    var fileId = opts.fileId || null;

    if (!filename) {
      return Promise.reject(new Error('Nome de ficheiro em falta.'));
    }

    function doUpdate(id) {
      return updateTxtFile(id, content).then(function (meta) {
        return { id: meta.id || id, name: meta.name || filename, created: false };
      });
    }

    if (fileId) {
      if (opts.createOnly) {
        return Promise.reject(new Error('Não é possível criar uma cifra com um ID existente.'));
      }
      return doUpdate(fileId);
    }

    return listTxtFiles(folderId).then(function (files) {
      var i;
      var found = null;
      for (i = 0; i < files.length; i++) {
        if (files[i].name === filename) {
          found = files[i];
          break;
        }
      }
      if (found) {
        if (opts.createOnly) {
          throw new Error('Já existe uma cifra com esse nome no Drive. Altera o título e tenta novamente.');
        }
        return doUpdate(found.id);
      }
      return createTxtFile(folderId, filename, content).then(function (meta) {
        return { id: meta.id, name: meta.name || filename, created: true };
      });
    });
  }

  function syncFolderToCifras(folderId, parseFilenameFn) {
    var parseFn = typeof parseFilenameFn === 'function'
      ? parseFilenameFn
      : function (name) {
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
      };

    return listTxtFiles(folderId).then(function (files) {
      var chain = Promise.resolve();
      var results = [];
      files.forEach(function (file) {
        chain = chain.then(function () {
          return downloadFile(file.id).then(function (text) {
            var meta = parseFn(file.name);
            var content = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
            if (content.charCodeAt(0) === 0xfeff) {
              content = content.slice(1);
            }
            results.push({
              id: 'drive-' + file.id,
              artist: meta.artist || '',
              title: meta.title || file.name.replace(/\.txt$/i, ''),
              filename: file.name,
              content: content,
              source: 'drive',
              driveFileId: file.id,
              modifiedTime: file.modifiedTime || ''
            });
          });
        });
      });
      return chain.then(function () {
        return results;
      });
    });
  }

  global.CifrasDrive = {
    SCOPE: SCOPE,
    getClientId: getClientId,
    getFolderId: getFolderId,
    getFolderName: getFolderName,
    setConfig: setConfig,
    setSelectedFolder: setSelectedFolder,
    setPickAfterLogin: setPickAfterLogin,
    consumePickAfterLogin: consumePickAfterLogin,
    extractFolderId: extractFolderId,
    getRedirectUri: getRedirectUri,
    getAppOrigin: getAppOrigin,
    isConnected: isConnected,
    getStoredEmail: getStoredEmail,
    preloadAuth: preloadAuth,
    beginLogin: beginLogin,
    logout: logout,
    handleOAuthCallback: handleOAuthCallback,
    ensureAccessToken: ensureAccessToken,
    listChildFolders: listChildFolders,
    getFileMeta: getFileMeta,
    listTxtFiles: listTxtFiles,
    downloadFile: downloadFile,
    uploadTxt: uploadTxt,
    jsonFiles: jsonFiles,
    syncFolderToCifras: syncFolderToCifras,
    fetchAccountEmail: function () {
      return ensureAccessToken().then(function (token) {
        return fetchAccountEmail(token);
      });
    }
  };
})(typeof window !== 'undefined' ? window : this);
