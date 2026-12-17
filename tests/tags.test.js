'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { CifrasTags: tags } = require('../tags.js');

const song = 'catalog:repertorio';
function local() {
  let value;
  return () => tags.createStore(() => value, next => {
    value = next;
    return true;
  });
}

function remote(initial, folder = 'pasta') {
  let data = initial === undefined ? null : { text: JSON.stringify({ version: 1, songs: initial }), etag: 'initial' };
  let writes = 0;
  return {
    folderId: async () => folder,
    read: async () => data,
    write: async (folderId, file, text) => {
      assert.equal(folderId, folder);
      assert.equal(file, data);
      data = { text, etag: 'revision-' + (++writes) };
    },
    get writes() { return writes; },
    get songs() { return data && JSON.parse(data.text).songs; }
  };
}

test('create and persist the file after tagging offline; normalise Unicode, spacing and case', async () => {
  const open = local();
  open().edit('', song, [], ['  Ensaio  ', 'ENSAIO', 'Canc\u0327a\u0303o   lenta', '']);
  const store = open();
  assert.deepEqual(store.visible('')[song], ['Canção lenta', 'ENSAIO']);
  const drive = remote();
  await tags.sync(store, 'pasta', drive);
  assert.deepEqual(drive.songs[song], ['Canção lenta', 'ENSAIO']);
  assert.equal(open().hasPending('pasta'), false);
  assert.equal(open().hasPending(''), false);
});

test('merge an existing file without overwriting remote additions or other songs; propagate removal', async () => {
  const open = local();
  const first = remote({ [song]: ['Missa', 'Remover'], 'drive:outro': ['Natal'] });
  await tags.sync(open(), 'pasta', first);
  open().edit('pasta', song, ['Missa', 'Remover'], ['Missa', 'Ensaio']);
  const changed = remote({ [song]: ['Missa', 'Remover', 'Concerto'], 'drive:outro': ['Natal novo'] });
  await tags.sync(open(), 'pasta', changed);
  assert.deepEqual(changed.songs, {
    [song]: ['Concerto', 'Ensaio', 'Missa'], 'drive:outro': ['Natal novo']
  });
  open().edit('pasta', song, open().visible('pasta')[song], []);
  await tags.sync(open(), 'pasta', changed);
  assert.deepEqual(changed.songs, { 'drive:outro': ['Natal novo'] });
  assert.equal(open().visible('pasta')[song], undefined);
});

test('retry a changed ETag and keep edits made while a write was in flight', async () => {
  const store = local()();
  store.edit('pasta', song, [], ['Ensaio']);
  let drive = remote({ [song]: ['Concerto'] });
  let conflicted = false;
  const transport = {
    folderId: drive.folderId,
    read: () => drive.read(),
    write: async (folder, file, text) => {
      if (!conflicted) {
        conflicted = true;
        drive = remote({ [song]: ['Concerto', 'Domingo'] });
        throw Object.assign(new Error('changed'), { status: 412 });
      }
      store.edit('pasta', song, ['Ensaio'], ['Rascunho']);
      return drive.write(folder, file, text);
    }
  };
  await tags.sync(store, 'pasta', transport);
  assert.deepEqual(drive.songs[song], ['Concerto', 'Domingo', 'Ensaio']);
  assert.deepEqual(store.visible('pasta')[song], ['Concerto', 'Domingo', 'Rascunho']);
  assert.equal(store.hasPending('pasta'), true);
  await tags.sync(store, 'pasta', drive);
  assert.deepEqual(drive.songs[song], ['Concerto', 'Domingo', 'Rascunho']);
});

test('leave invalid remote data and pending local edits intact; a different folder must not receive them', async () => {
  const store = local()();
  store.edit('a', song, [], ['Pendente']);
  const bad = remote();
  bad.folderId = async () => 'a';
  bad.read = async () => ({ text: '{"version":2,"songs":{}}', etag: 'invalid' });
  await assert.rejects(tags.sync(store, 'a', bad), /inválido/);
  assert.equal(bad.writes, 0);
  assert.deepEqual(store.visible('a')[song], ['Pendente']);
  const other = remote({}, 'b');
  await tags.sync(store, 'b', other);
  assert.equal(other.writes, 0);
  assert.equal(store.hasPending('a'), true);
  assert.equal(store.visible('b')[song], undefined);
});

test('root scopes use real folder IDs and do not mix changes between accounts', async () => {
  const store = local()();
  const rootA = remote({ [song]: ['Conta A'] }, 'id-a');
  await tags.sync(store, 'root', rootA);
  store.edit('root', song, ['Conta A'], ['Conta A', 'Pendente']);
  const rootB = remote({ [song]: ['Conta B'] }, 'id-b');
  await tags.sync(store, 'root', rootB);
  assert.deepEqual(store.visible('root')[song], ['Conta B']);
  assert.equal(rootB.writes, 0);
  await tags.sync(store, 'root', rootA);
  assert.deepEqual(rootA.songs[song], ['Conta A', 'Pendente']);
});

test('a failed creation verification does not acknowledge the pending edits', async () => {
  const store = local()();
  store.edit('pasta', song, [], ['Ensaio']);
  let created = false;
  const drive = {
    folderId: async () => 'pasta',
    read: async () => {
      if (created) throw new Error('Ficheiros duplicados');
      return null;
    },
    write: async () => { created = true; }
  };
  await assert.rejects(tags.sync(store, 'pasta', drive), /duplicados/);
  assert.equal(store.hasPending('pasta'), true);
  assert.deepEqual(store.visible('pasta')[song], ['Ensaio']);
});

test('an unchanged editor cannot replace a newer remote snapshot', async () => {
  const store = local()();
  const original = remote({ [song]: ['Ensaio'] });
  await tags.sync(store, 'pasta', original);
  const before = store.visible('pasta')[song];
  const changed = remote({ [song]: ['Ensaio', 'Liturgia'] });
  await tags.sync(store, 'pasta', changed);
  assert.equal(store.edit('pasta', song, before, before), false);
  await tags.sync(store, 'pasta', changed);
  assert.equal(changed.writes, 0);
  assert.deepEqual(changed.songs[song], ['Ensaio', 'Liturgia']);
});

test('Drive transport uses v2 metadata ETag in the conditional media PUT and propagates 412', async () => {
  const calls = [];
  const storage = {
    cifras_drive_folder_id_v1: 'pasta',
    cifras_drive_access_token_v1: 'mock-token',
    cifras_drive_expires_at_v1: String(Date.now() + 600000)
  };
  const window = {};
  const name = tags.FILE;
  const body = '{"version":1,"songs":{}}';
  const responses = [
    new Response(JSON.stringify({ files: [{ id: 'existing' }] })),
    new Response(JSON.stringify({ etag: '"observed"', title: name, parents: [{ id: 'pasta' }] })),
    new Response(body),
    new Response(null, { status: 412 })
  ];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../drive.js'), 'utf8'), {
    window, localStorage: { getItem: key => storage[key] },
    fetch: async (url, opts) => {
      calls.push({ url, opts });
      return responses.shift();
    }
  });
  const files = window.CifrasDrive.jsonFiles('pasta', name);
  const existing = await files.read(await files.folderId());
  await assert.rejects(files.write('pasta', existing, body), { status: 412 });
  assert.match(new URL(calls[0].url).searchParams.get('q'), /name = 'cifra-pocket-tags\.json'/);
  assert.match(calls[1].url, /\/drive\/v2\/files\/existing/);
  assert.match(calls[2].url, /alt=media/);
  assert.match(calls[3].url, /\/upload\/drive\/v2\/files\/existing/);
  assert.equal(calls[3].opts.method, 'PUT');
  assert.equal(calls[3].opts.headers['If-Match'], '"observed"');
  assert.ok(calls.every(call => call.opts.cache === 'no-store'));
});
