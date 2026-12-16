/* Ficheiro JSON de tags + fila persistente de alterações por pasta. */
(function (global) {
  'use strict';

  var FILE = 'cifra-pocket-tags.json';

  function dictionary(values) {
    return Object.assign(Object.create(null), values);
  }

  function newId() {
    var bytes = new Uint32Array(4);
    global.crypto.getRandomValues(bytes);
    return Array.prototype.map.call(bytes, function (n) {
      return ('00000000' + n.toString(16)).slice(-8);
    }).join('');
  }

  function tagKey(value) {
    return value.normalize('NFC').toLowerCase();
  }

  function tidy(values) {
    var found = dictionary();
    values.forEach(function (value) {
      var label = value.normalize('NFC').trim().replace(/\s+/g, ' ');
      if (label) {
        found[tagKey(label)] = label;
      }
    });
    return Object.keys(found).sort().map(function (key) { return found[key]; });
  }

  function emptyFolder() {
    return { songs: dictionary(), pending: dictionary() };
  }

  function parseRemote(text) {
    var data;
    try {
      data = JSON.parse(text.replace(/^\uFEFF/, ''));
      if (!data || data.version !== 1 || !data.songs ||
          typeof data.songs !== 'object' || Array.isArray(data.songs)) {
        throw new Error();
      }
      var songs = dictionary();
      Object.keys(data.songs).forEach(function (id) {
        var tags = data.songs[id];
        if (!/^(catalog|drive|local):.+$/.test(id) || !Array.isArray(tags) ||
            !tags.every(function (tag) { return typeof tag === 'string'; })) {
          throw new Error();
        }
        var clean = tidy(tags);
        if (clean.length) {
          songs[id] = clean;
        }
      });
      return songs;
    } catch (e) {
      throw new Error('O ficheiro de tags no Drive é inválido ou usa outra versão. Não foi substituído.');
    }
  }

  function encode(songs) {
    var ordered = dictionary();
    Object.keys(songs).sort().forEach(function (id) { ordered[id] = songs[id]; });
    return JSON.stringify({ version: 1, songs: ordered }, null, 2) + '\n';
  }

  function indexTags(tags) {
    var labels = dictionary();
    tags.forEach(function (tag) { labels[tagKey(tag)] = tag; });
    return labels;
  }

  function applyChanges(songs, pending) {
    var result = dictionary(songs);
    Object.keys(pending).forEach(function (id) {
      var labels = indexTags(result[id] || []);
      Object.keys(pending[id]).forEach(function (key) {
        var op = pending[id][key];
        if (op.label === null) {
          delete labels[key];
        } else {
          labels[key] = op.label;
        }
      });
      var tags = tidy(Object.keys(labels).map(function (key) { return labels[key]; }));
      if (tags.length) {
        result[id] = tags;
      } else {
        delete result[id];
      }
    });
    return result;
  }

  function createStore(read, write) {
    var empty = { root: '', folders: dictionary() };

    function load() {
      var raw = read();
      if (!raw) {
        return { root: '', folders: dictionary() };
      }
      var data = JSON.parse(raw);
      data.folders = dictionary(data.folders);
      return data;
    }

    function peek() {
      try {
        return load();
      } catch (e) {
        return empty;
      }
    }

    function save(data) {
      if (!write(JSON.stringify(data))) {
        throw new Error('Não foi possível guardar as tags neste dispositivo.');
      }
    }

    function scope(data, folder) {
      return folder === 'root' ? (data.root || '') : (folder || '');
    }

    function getFolder(data, key) {
      return data.folders[key] || emptyFolder();
    }

    function pendingFor(data, key) {
      var result = dictionary();
      var unassigned = getFolder(data, '').pending;
      var assigned = getFolder(data, key).pending;
      Object.keys(unassigned).concat(Object.keys(assigned)).forEach(function (song) {
        result[song] = dictionary(unassigned[song]);
        Object.keys(assigned[song] || {}).forEach(function (tag) {
          result[song][tag] = assigned[song][tag];
        });
      });
      return result;
    }

    function visible(folder) {
      var data = peek();
      var key = scope(data, folder);
      return applyChanges(getFolder(data, key).songs, pendingFor(data, key));
    }

    // O formulário fornece o estado que o utilizador viu, não o snapshot mais recente.
    // Isto evita apagar tags novas quando o Drive sincroniza com o formulário aberto.
    function edit(folder, song, before, after) {
      var data = load();
      var key = scope(data, folder);
      var entry = getFolder(data, key);
      var pending = dictionary(entry.pending);
      var operations = dictionary(pending[song]);
      var oldLabels = indexTags(before);
      var newLabels = indexTags(tidy(after));
      var rev;
      Object.keys(Object.assign(dictionary(oldLabels), newLabels)).forEach(function (tag) {
        if (oldLabels[tag] !== newLabels[tag]) {
          rev = rev || newId();
          operations[tag] = { rev: rev, label: newLabels[tag] || null };
        }
      });
      if (rev) {
        pending[song] = operations;
        data.folders[key] = { songs: entry.songs, pending: pending };
        save(data);
      }
      return !!rev;
    }

    function bindFolder(folder, actualId) {
      var data = load();
      if (folder === 'root') {
        data.root = actualId;
      }
      var entry = getFolder(data, actualId);
      data.folders[actualId] = { songs: entry.songs, pending: pendingFor(data, actualId) };
      delete data.folders[''];
      save(data);
    }

    function accept(key, songs, sent) {
      var data = load();
      var pending = dictionary(getFolder(data, key).pending);
      Object.keys(sent).forEach(function (song) {
        var ops = dictionary(pending[song]);
        Object.keys(sent[song]).forEach(function (tag) {
          if (ops[tag] && ops[tag].rev === sent[song][tag].rev) {
            delete ops[tag];
          }
        });
        if (Object.keys(ops).length) {
          pending[song] = ops;
        } else {
          delete pending[song];
        }
      });
      data.folders[key] = { songs: songs, pending: pending };
      save(data);
    }

    return {
      edit: edit,
      visible: visible,
      scopeFor: function (folder) { return scope(peek(), folder); },
      hasPending: function (folder) {
        var data = peek();
        return Object.keys(pendingFor(data, scope(data, folder))).length > 0;
      },
      bindFolder: bindFolder,
      pending: function (key) { return getFolder(load(), key).pending; },
      accept: accept
    };
  }

  function sync(store, folder, remote) {
    return remote.folderId().then(function (key) {
      store.bindFolder(folder, key);

      function reconcile(attempt) {
        return remote.read(key).then(function (file) {
          var songs = file ? parseRemote(file.text) : dictionary();
          var pending = store.pending(key);
          var merged = applyChanges(songs, pending);
          var changed = encode(songs) !== encode(merged);
          var upload = changed ? remote.write(key, file, encode(merged)) : Promise.resolve();
          return upload.then(function () {
            if (changed && !file) {
              return remote.read(key).then(function (created) {
                if (!created || encode(parseRemote(created.text)) !== encode(merged)) {
                  var error = new Error('O ficheiro de tags mudou durante a criação.');
                  error.status = 412;
                  throw error;
                }
              });
            }
          }).then(function () {
            store.accept(key, merged, pending);
          });
        }).catch(function (error) {
          if (error.status === 412 && attempt < 3) {
            return reconcile(attempt + 1);
          }
          throw error;
        });
      }

      return reconcile(0);
    });
  }

  global.CifrasTags = {
    FILE: FILE,
    tidy: tidy,
    tagKey: tagKey,
    newId: newId,
    createStore: createStore,
    sync: sync
  };
})(typeof window !== 'undefined' ? window : Object.assign(module.exports, { crypto: require('node:crypto').webcrypto }));
