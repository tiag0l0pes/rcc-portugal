/* Google Drive OAuth (PKCE) + Drive API v3 — Safari iOS 12 / ES2017
   Expõe window.CifrasDrive. Sem client_secret; sem SDKs pesados. */
(function (global) {
  'use strict';

  var AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
  var TOKEN_URL = 'https://oauth2.googleapis.com/token';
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
    if (path.charAt(path.length - 1) === '/') {
      return path;
    }
    var idx = path.lastIndexOf('/');
    if (idx < 0) {
      return '/';
    }
    return path.substring(0, idx + 1);
  }

  function getRedirectUri() {
    return global.location.origin + appBasePath() + 'oauth-callback.html';
  }

  function base64UrlEncode(bytes) {
    var str = '';
    var i;
    for (i = 0; i < bytes.length; i++) {
      str += String.fromCharCode(bytes[i]);
    }
    var b64 = btoa(str);
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function randomBytes(n) {
    var arr = new Uint8Array(n);
    if (!global.crypto || typeof global.crypto.getRandomValues !== 'function') {
      throw new Error('crypto.getRandomValues indisponível neste browser.');
    }
    global.crypto.getRandomValues(arr);
    return arr;
  }

  function sha256Base64Url(plain) {
    if (!global.crypto || !global.crypto.subtle || typeof global.crypto.subtle.digest !== 'function') {
      return Promise.reject(new Error(
        'crypto.subtle indisponível (necessário HTTPS e browser compatível para PKCE).'
      ));
    }
    var encoder = new TextEncoder();
    return global.crypto.subtle.digest('SHA-256', encoder.encode(plain)).then(function (digest) {
      return base64UrlEncode(new Uint8Array(digest));
    });
  }

  function createPkcePair() {
    var verifier = base64UrlEncode(randomBytes(32));
    return sha256Base64Url(verifier).then(function (challenge) {
      return { verifier: verifier, challenge: challenge };
    });
  }

  function clearPkceTemp() {
    storageRemove(LS_VERIFIER);
    storageRemove(LS_STATE);
  }

  function clearSession() {
    storageRemove(LS_ACCESS);
    storageRemove(LS_EXPIRES);
    storageRemove(LS_REFRESH);
    storageRemove(LS_EMAIL);
    clearPkceTemp();
  }

  function storeTokens(data) {
    if (!data || !data.access_token) {
      throw new Error('Resposta OAuth sem access_token.');
    }
    storageSet(LS_ACCESS, data.access_token);
    var expiresIn = Number(data.expires_in);
    if (isNaN(expiresIn) || expiresIn <= 0) {
      expiresIn = 3600;
    }
    storageSet(LS_EXPIRES, String(Date.now() + expiresIn * 1000));
    if (data.refresh_token) {
      storageSet(LS_REFRESH, data.refresh_token);
    }
  }

  function isConnected() {
    return !!(storageGet(LS_ACCESS) || storageGet(LS_REFRESH));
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

  function formEncode(obj) {
    var parts = [];
    var key;
    for (key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key) && obj[key] != null) {
        parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(obj[key])));
      }
    }
    return parts.join('&');
  }

  function postToken(body) {
    return fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formEncode(body)
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) {
          var msg = (data && (data.error_description || data.error)) || ('HTTP ' + res.status);
          throw new Error(String(msg));
        }
        return data;
      });
    });
  }

  function refreshAccessToken() {
    var refresh = storageGet(LS_REFRESH);
    var clientId = getClientId();
    if (!refresh) {
      return Promise.reject(new Error('Sessão Google expirada. Volta a ligar a conta.'));
    }
    if (!clientId) {
      return Promise.reject(new Error('Client ID em falta.'));
    }
    return postToken({
      client_id: clientId,
      grant_type: 'refresh_token',
      refresh_token: refresh
    }).then(function (data) {
      storeTokens(data);
      return storageGet(LS_ACCESS);
    });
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

  /**
   * Inicia OAuth (redirect full-page). Persiste verifier+state em localStorage.
   */
  function beginLogin() {
    var clientId = getClientId();
    if (!clientId) {
      return Promise.reject(new Error('Define o Google OAuth Client ID nas definições Drive.'));
    }
    var state = base64UrlEncode(randomBytes(16));
    return createPkcePair().then(function (pkce) {
      storageSet(LS_VERIFIER, pkce.verifier);
      storageSet(LS_STATE, state);
      var params = formEncode({
        client_id: clientId,
        redirect_uri: getRedirectUri(),
        response_type: 'code',
        scope: SCOPE,
        state: state,
        code_challenge: pkce.challenge,
        code_challenge_method: 'S256',
        access_type: 'offline',
        prompt: 'consent',
        include_granted_scopes: 'true'
      });
      global.location.href = AUTH_URL + '?' + params;
    });
  }

  function logout() {
    clearSession();
  }

  /**
   * Troca ?code= no callback por tokens. Limpa verifier/state de imediato.
   */
  function handleOAuthCallback() {
    var params = {};
    var search = global.location.search || '';
    if (search.charAt(0) === '?') {
      search = search.substring(1);
    }
    search.split('&').forEach(function (pair) {
      if (!pair) {
        return;
      }
      var parts = pair.split('=');
      var k = decodeURIComponent(parts[0] || '');
      var v = decodeURIComponent(parts.slice(1).join('=') || '');
      params[k] = v;
    });

    if (params.error) {
      clearPkceTemp();
      return Promise.reject(new Error(params.error_description || params.error));
    }

    var expectedState = storageGet(LS_STATE);
    var verifier = storageGet(LS_VERIFIER);
    var clientId = getClientId();

    if (!params.state || !expectedState || params.state !== expectedState) {
      clearPkceTemp();
      return Promise.reject(new Error('Estado OAuth inválido. Tenta ligar novamente.'));
    }
    if (!params.code) {
      clearPkceTemp();
      return Promise.reject(new Error('Código OAuth em falta.'));
    }
    if (!verifier) {
      clearPkceTemp();
      return Promise.reject(new Error('code_verifier em falta (localStorage).'));
    }
    if (!clientId) {
      clearPkceTemp();
      return Promise.reject(new Error('Client ID em falta.'));
    }

    return postToken({
      client_id: clientId,
      code: params.code,
      code_verifier: verifier,
      redirect_uri: getRedirectUri(),
      grant_type: 'authorization_code'
    }).then(function (data) {
      clearPkceTemp();
      storeTokens(data);
      return fetchAccountEmail(data.access_token).then(function () {
        return data;
      });
    }).catch(function (err) {
      clearPkceTemp();
      return Promise.reject(err);
    });
  }

  function ensureAccessToken() {
    if (tokenStillValid()) {
      return Promise.resolve(storageGet(LS_ACCESS));
    }
    if (storageGet(LS_REFRESH)) {
      return refreshAccessToken().catch(function (err) {
        clearSession();
        return Promise.reject(err);
      });
    }
    clearSession();
    return Promise.reject(new Error('Sessão Google expirada. Volta a ligar a conta.'));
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

  function createTxtFile(folderId, filename, content) {
    var fid = extractFolderId(folderId || getFolderId());
    if (!fid) {
      return Promise.reject(new Error('Folder ID em falta.'));
    }
    var boundary = '-------cifras_boundary_' + String(Date.now());
    var meta = JSON.stringify({
      name: filename,
      parents: [fid],
      mimeType: 'text/plain'
    });
    var body =
      '--' + boundary + '\r\n' +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      meta + '\r\n' +
      '--' + boundary + '\r\n' +
      'Content-Type: text/plain; charset=UTF-8\r\n\r\n' +
      String(content || '') + '\r\n' +
      '--' + boundary + '--';

    var url = DRIVE_UPLOAD + '/files?uploadType=multipart&supportsAllDrives=true';
    return driveFetch(url, {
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

  /**
   * Cria ou actualiza. Se fileId for passado, faz PATCH; senão procura por nome na pasta
   * e actualiza, ou cria novo.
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
    isConnected: isConnected,
    getStoredEmail: getStoredEmail,
    beginLogin: beginLogin,
    logout: logout,
    handleOAuthCallback: handleOAuthCallback,
    ensureAccessToken: ensureAccessToken,
    listChildFolders: listChildFolders,
    getFileMeta: getFileMeta,
    listTxtFiles: listTxtFiles,
    downloadFile: downloadFile,
    uploadTxt: uploadTxt,
    syncFolderToCifras: syncFolderToCifras,
    fetchAccountEmail: function () {
      return ensureAccessToken().then(function (token) {
        return fetchAccountEmail(token);
      });
    }
  };
})(typeof window !== 'undefined' ? window : this);
