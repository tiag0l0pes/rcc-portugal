const test = require('node:test');
const assert = require('node:assert/strict');
const { choice, createStore, shiftFor, sync } = require('../reading-keys.js');

const catalog = 'catalog:ave-maria';
const driveSong = 'drive:document-1';
const c = { rootIndex: 0 };
const g = { rootIndex: 7 };

function device() {
  let saved;
  return () => createStore(() => saved, value => { saved = value; return true; });
}

function drive(initial, folder = 'folder-1') {
  let text = initial && JSON.stringify({ version: 1, songs: initial });
  let revision = 0;
  return {
    folderId: async () => folder,
    read: async () => text ? { text, etag: revision } : null,
    write: async (key, file, value) => {
      assert.equal(key, folder);
      if (file && file.etag !== revision) throw Object.assign(new Error(), { status: 412 });
      revision++;
      text = value;
    },
    songs: () => JSON.parse(text).songs,
    writes: () => revision
  };
}

test('an offline choice survives restart and restores the absolute key if the chart key changes', () => {
  const load = device();
  load().set('', catalog, c, -2);
  const saved = load().get('', catalog);
  assert.equal(shiftFor(saved, c), -2);
  assert.equal(saved.pitch, 10);
  assert.equal(shiftFor(saved, g), 3);
  load().set('', driveSong, null, 2);
  assert.equal(load().get('', driveSong).pitch, null);
  assert.equal(shiftFor(load().get('', driveSong), null), 2);
  assert.equal(shiftFor(undefined, c), 0);
});

test('sync sends separate songs and propagates an explicit return to the original key', async () => {
  const first = device()();
  const second = device()();
  const remote = drive();
  first.set('', catalog, c, 2);
  second.set('folder-1', driveSong, g, -2);
  await sync(first, 'folder-1', remote);
  await sync(second, 'folder-1', remote);
  await sync(first, 'folder-1', remote);
  assert.equal(first.get('folder-1', driveSong).shift, -2);
  assert.equal(second.get('folder-1', catalog).shift, 2);
  second.set('folder-1', catalog, c, 0);
  await sync(second, 'folder-1', remote);
  await sync(first, 'folder-1', remote);
  assert.equal(remote.songs()[catalog].shift, 0);
  assert.equal(first.get('folder-1', catalog).shift, 0);
  assert.equal(remote.writes(), 3);
  await sync(first, 'folder-1', remote);
  assert.equal(remote.writes(), 3);
});

test('newer remote choices beat older offline and migrated choices for that song only', async () => {
  const load = device();
  const store = load();
  store.set('folder-1', driveSong, g, -1);
  const newer = store.get('folder-1', driveSong).updatedAt + 1;
  store.importLegacy('folder-1', { [catalog]: choice(c, 4, 0), [driveSong]: choice(g, 9, 0) });
  assert.equal(load().get('folder-1', catalog).shift, 4);
  assert.equal(load().get('folder-1', driveSong).shift, -1);
  const remote = drive({ [catalog]: choice(c, 3, newer), [driveSong]: choice(g, 2, newer) });
  await sync(store, 'folder-1', remote);
  assert.equal(load().get('folder-1', catalog).shift, 3);
  assert.equal(load().get('folder-1', driveSong).shift, 2);
  assert.equal(remote.writes(), 0);
});

test('unassigned choices go to the first folder only, including when it is Drive root', async () => {
  const store = device()();
  store.set('', catalog, c, 1);
  assert.equal(store.get('root', catalog).shift, 1);
  await sync(store, 'root', drive());
  assert.equal(store.get('root', catalog).shift, 1);
  const other = drive(null, 'folder-2');
  await sync(store, 'folder-2', other);
  assert.equal(store.get('folder-2', catalog), undefined);
  assert.equal(other.writes(), 0);
  assert.equal(store.get('folder-1', catalog).shift, 1);
});

test('a concurrent update triggers a fresh read and retains a choice made during upload', async () => {
  const store = device()();
  const remote = drive({ [driveSong]: choice(g, 1, 1) });
  store.set('folder-1', catalog, c, 2);
  const write = remote.write;
  let calls = 0;
  remote.write = async (key, file, text) => {
    calls++;
    if (calls === 1) {
      await write(key, file, JSON.stringify({ version: 1, songs: { [driveSong]: choice(g, 3, 5) } }));
    }
    await write(key, file, text);
    if (calls === 2) store.set('folder-1', catalog, c, 4);
  };
  await sync(store, 'folder-1', remote);
  assert.equal(remote.songs()[driveSong].shift, 3);
  assert.equal(remote.songs()[catalog].shift, 2);
  assert.equal(store.get('folder-1', catalog).shift, 4);
  await sync(store, 'folder-1', remote);
  assert.equal(remote.songs()[catalog].shift, 4);
});

test('invalid Drive JSON and upload failure never replace local choices', async () => {
  const store = device()();
  store.set('folder-1', catalog, c, 1);
  const invalid = drive({ [catalog]: { shift: 12, pitch: 0, updatedAt: 1 } });
  await assert.rejects(sync(store, 'folder-1', invalid), /inválido/);
  assert.equal(invalid.writes(), 0);
  const remote = drive();
  const write = remote.write;
  remote.write = async () => { throw new Error('Rede indisponível'); };
  await assert.rejects(sync(store, 'folder-1', remote), /Rede indisponível/);
  assert.equal(store.get('folder-1', catalog).shift, 1);
  remote.write = write;
  await sync(store, 'folder-1', remote);
  assert.equal(remote.songs()[catalog].shift, 1);
});
