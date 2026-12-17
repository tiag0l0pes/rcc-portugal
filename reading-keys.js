/* Último tom escolhido por cifra, independente do ficheiro de música. */
(function (root) {
  'use strict';

  var FILE = 'cifra-pocket-tons.json';

  function dictionary(values) {
    return Object.assign(Object.create(null), values);
  }

  function pitchClass(note) {
    return ((note % 12) + 12) % 12;
  }

  function choice(key, shift, updatedAt) {
    return { shift: shift, pitch: key ? pitchClass(key.rootIndex + shift) : null, updatedAt: updatedAt };
  }

  function shiftFor(entry, key) {
    if (!entry || !key || entry.pitch === null ||
        pitchClass(key.rootIndex + entry.shift) === entry.pitch) {
      return entry ? entry.shift : 0;
    }
    // Se o Tom: do ficheiro foi entretanto editado, procurar o mesmo destino.
    var steps = pitchClass(entry.pitch - key.rootIndex);
    return steps > 6 ? steps - 12 : steps;
  }

  function valid(entry) {
    return entry && Number.isInteger(entry.shift) && Math.abs(entry.shift) < 12 &&
      (entry.pitch === null || (Number.isInteger(entry.pitch) && entry.pitch >= 0 && entry.pitch < 12)) &&
      Number.isSafeInteger(entry.updatedAt) && entry.updatedAt >= 0;
  }

  function parseRemote(text) {
    try {
      var data = JSON.parse(text.replace(/^\uFEFF/, ''));
      if (!data || data.version !== 1 || !data.songs ||
          typeof data.songs !== 'object' || Array.isArray(data.songs)) throw new Error();
      var songs = dictionary();
      Object.keys(data.songs).forEach(function (id) {
        var entry = data.songs[id];
        if (!/^(catalog|drive|local):.+$/.test(id) || !valid(entry)) throw new Error();
        songs[id] = { shift: entry.shift, pitch: entry.pitch, updatedAt: entry.updatedAt };
      });
      return songs;
    } catch (e) {
      throw new Error('O ficheiro de tons no Drive é inválido ou usa outra versão. Não foi substituído.');
    }
  }

  function encode(songs) {
    var ordered = dictionary();
    Object.keys(songs).sort().forEach(function (id) { ordered[id] = songs[id]; });
    return JSON.stringify({ version: 1, songs: ordered }, null, 2) + '\n';
  }

  function rank(entry) {
    return (entry.pitch === null ? -1 : entry.pitch) * 24 + entry.shift;
  }

  function newest(a, b) {
    if (!a) return b;
    if (!b) return a;
    // Desempate determinístico mesmo se dois dispositivos gravarem no mesmo ms.
    return b.updatedAt > a.updatedAt || (b.updatedAt === a.updatedAt && rank(b) > rank(a)) ? b : a;
  }

  function merge(before, after) {
    var result = dictionary(before);
    Object.keys(after || {}).forEach(function (id) {
      result[id] = newest(result[id], after[id]);
    });
    return result;
  }

  function createStore(read, write) {
    function load() {
      var raw = read();
      if (!raw) return { root: '', folders: dictionary() };
      var data = JSON.parse(raw);
      data.folders = dictionary(data.folders);
      return data;
    }

    function save(data) {
      if (!write(JSON.stringify(data))) throw new Error('Não foi possível guardar os tons neste dispositivo.');
    }

    function scope(data, folder) {
      return folder === 'root' ? (data.root || '') : (folder || '');
    }

    function visible(data, key) {
      return merge(data.folders[''], data.folders[key]);
    }

    function saved(data, key, song) {
      return newest((data.folders[''] || {})[song], (data.folders[key] || {})[song]);
    }

    return {
      get: function (folder, song) {
        try {
          var data = load();
          return saved(data, scope(data, folder), song);
        } catch (e) {
          return undefined;
        }
      },
      set: function (folder, song, key, shift) {
        var data = load();
        var id = scope(data, folder);
        var previous = saved(data, id, song);
        var stamp = Math.max(Date.now(), previous ? previous.updatedAt + 1 : 1);
        var own = dictionary(data.folders[id]);
        own[song] = choice(key, shift, stamp);
        data.folders[id] = own;
        save(data);
      },
      importLegacy: function (folder, entries) {
        var data = load();
        var id = scope(data, folder);
        var songs = visible(data, id);
        var own = dictionary(data.folders[id]);
        Object.keys(entries).forEach(function (song) {
          if (!songs[song]) own[song] = entries[song];
        });
        data.folders[id] = own;
        save(data);
      },
      bindFolder: function (folder, key) {
        var data = load();
        if (!data.folders[''] && (folder !== 'root' || data.root === key)) return;
        if (folder === 'root') data.root = key;
        data.folders[key] = visible(data, key);
        delete data.folders[''];
        save(data);
      },
      snapshot: function (key) { return dictionary(load().folders[key]); },
      accept: function (key, songs) {
        var data = load();
        var merged = merge(data.folders[key], songs);
        if (encode(merged) === encode(data.folders[key] || {})) return;
        data.folders[key] = merged;
        save(data);
      }
    };
  }

  function sync(store, folder, remote) {
    return remote.folderId().then(function (key) {
      store.bindFolder(folder, key);

      function reconcile(attempt) {
        return remote.read(key).then(function (file) {
          var songs = file ? parseRemote(file.text) : dictionary();
          var merged = merge(songs, store.snapshot(key));
          var text = encode(merged);
          if (text === encode(songs)) {
            store.accept(key, merged);
            return;
          }
          return remote.write(key, file, text).then(function () {
            if (!file) {
              return remote.read(key).then(function (created) {
                if (!created || encode(parseRemote(created.text)) !== text) {
                  var error = new Error('O ficheiro de tons mudou durante a criação.');
                  error.status = 412;
                  throw error;
                }
              });
            }
          }).then(function () {
            store.accept(key, merged);
          });
        }).catch(function (error) {
          if (error.status === 412 && attempt < 3) return reconcile(attempt + 1);
          throw error;
        });
      }

      return reconcile(0);
    });
  }

  var api = { FILE: FILE, choice: choice, shiftFor: shiftFor, createStore: createStore, sync: sync };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CifrasReadingKeys = api;
}(typeof window !== 'undefined' ? window : this));
