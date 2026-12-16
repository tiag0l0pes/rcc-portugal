const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../drive.js'), 'utf8');
const filename = 'Amália Rodrigues - Estranha Forma de Vida.txt';
const content = 'Amália Rodrigues - Estranha Forma de Vida\n\nDm\nFoi por vontade de Deus';

function mockDrive(responses) {
  const calls = [];
  const storage = {
    cifras_drive_access_token_v1: 'test-token',
    cifras_drive_expires_at_v1: String(Date.now() + 600000)
  };
  const window = {};
  vm.runInNewContext(source, {
    window,
    localStorage: { getItem: (key) => storage[key] },
    fetch: async (url, opts) => {
      calls.push({ url: new URL(url), opts });
      assert(responses.length, 'unexpected Drive request');
      return new Response(JSON.stringify(responses.shift()));
    }
  });
  return { calls, drive: window.CifrasDrive };
}

test('create-only upload sends the reviewed text to the selected folder', async () => {
  const { calls, drive } = mockDrive([{ files: [] }, { id: 'new-file', name: filename }]);
  const result = await drive.uploadTxt({ folderId: 'pasta', filename, content, createOnly: true });

  assert.equal(result.id, 'new-file');
  assert.equal(result.created, true);
  assert.match(calls[0].url.searchParams.get('q'), /^'pasta' in parents/);
  assert.equal(calls[1].opts.method, 'POST');
  assert.match(calls[1].opts.body, /"parents":\["pasta"\],"mimeType":"text\/plain"/);
  assert.ok(calls[1].opts.body.includes(content));
});

test('an import never overwrites a same-name file, even on a later page', async () => {
  const { calls, drive } = mockDrive([
    { files: [], nextPageToken: 'more' },
    { files: [{ id: 'original', name: filename }] }
  ]);
  await assert.rejects(drive.uploadTxt({ folderId: 'pasta', filename, content, createOnly: true }), /Já existe/);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url.searchParams.get('pageToken'), 'more');
  assert.ok(calls.every(({ url }) => url.pathname === '/drive/v3/files'));
});

test('existing upload callers can still update by name', async () => {
  const { calls, drive } = mockDrive([
    { files: [{ id: 'original', name: filename }] },
    { id: 'original', name: filename }
  ]);
  const result = await drive.uploadTxt({ folderId: 'pasta', filename, content });

  assert.equal(result.created, false);
  assert.equal(calls[1].url.pathname, '/upload/drive/v3/files/original');
  assert.equal(calls[1].opts.method, 'PATCH');
});
