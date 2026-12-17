const { test } = require('node:test');
const assert = require('node:assert/strict');
const key = require('../song-key');

const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const flats = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const pitch = (index) => (index + 12) % 12;

test('requires a declared key rather than guessing from chords or treating an inversion as a key', () => {
  const parsed = {
    'C/E': { rootIndex: 0, suffix: '', bass: { index: 4 } },
    A7: { rootIndex: 9, suffix: '7' },
    'Sibm': { rootIndex: 10, suffix: 'm' }
  };
  const parse = (label) => parsed[label];
  assert.equal(key.findDeclared(['Sibm Do', 'Letra'], parse), null);
  assert.equal(key.findDeclared(['Tom: C/E', 'Tom: A7'], parse), null);
  assert.deepEqual(key.findDeclared(['Título', ' tom:  Sibm '], parse), { label: 'Sibm', rootIndex: 10 });
});

test('offers all 12 destinations, with one original and one current key, for any saved shift', () => {
  for (let root = 0; root < 12; root++) {
    const original = { rootIndex: root, label: flats[root] + 'm' };
    const transpose = (label, shift, useFlats) => shift === 0
      ? label : (useFlats ? flats : notes)[pitch(root + shift)] + 'm';
    for (let shift = -11; shift <= 11; shift++) {
      const options = key.choices(original, shift, transpose);
      assert.equal(options.length, 12);
      assert.equal(new Set(options.map(({ label }) => label)).size, 12);
      assert.equal(options.filter(({ original }) => original).length, 1);
      assert.equal(options.filter(({ current }) => current).length, 1);
      assert.equal(options[root].label, original.label);
      assert.equal(options[root].offset, 0);
      assert.equal(options[pitch(root + shift)].label, transpose(original.label, shift, key.preferFlats(original, shift)));
      options.forEach((choice, i) => {
        assert.equal(pitch(root + choice.offset), i);
        assert(Math.abs(choice.offset) <= 6);
      });
    }
  }
});

test('spells a declared destination consistently and keeps the relative rule for unknown keys', () => {
  const f = { rootIndex: 5, label: 'F' };
  assert.equal(key.preferFlats(f, -4), true);
  assert.equal(key.preferFlats(f, 8), true);
  assert.equal(key.preferFlats(f, -6), false);
  assert.equal(key.preferFlats(f, 6), false);
  assert.equal(key.preferFlats(null, -4), true);
  assert.equal(key.preferFlats(null, 8), false);
});
