const { test } = require('node:test');
const assert = require('node:assert/strict');
const guitar = require('../guitar-chords');

const chord = (rootIndex, suffix = '', bass = null) => ({
  rootIndex, suffix, bass: bass === null ? null : { index: bass }
});

function assertShapes(parsed, expected) {
  const shapes = guitar.voicings(parsed);
  assert.ok(shapes.length, JSON.stringify(parsed));
  assert.ok(shapes.length <= 3);
  assert.equal(new Set(shapes.map((shape) => shape.join(','))).size, shapes.length);
  const formula = guitar.harmony(parsed);
  for (const shape of shapes) {
    assert.equal(shape.length, 6);
    const notes = shape.map((fret, index) => fret === -1 ? null : guitar.tuning[index] + fret)
      .filter((note) => note !== null);
    const pitchClasses = notes.map((note) => note % 12);
    assert.equal(Math.min(...notes) % 12, formula.bass);
    assert.ok(pitchClasses.every((note) => formula.allowed & (1 << note)));
    assert.ok(expected.every((note) => pitchClasses.includes(note)), JSON.stringify(shape));
    const stopped = shape.filter((fret) => fret > 0);
    assert.ok(Math.max(...stopped) - Math.min(...stopped) <= 3);
  }
  return shapes;
}

test('supplies familiar open shapes and both major and minor voicings across all twelve notes', () => {
  assert.deepEqual(assertShapes(chord(0), [0, 4, 7])[0], [-1, 3, 2, 0, 1, 0]);
  for (let root = 0; root < 12; root++) {
    assertShapes(chord(root), [0, 4, 7].map((interval) => (root + interval) % 12));
    assertShapes(chord(root, 'm'), [0, 3, 7].map((interval) => (root + interval) % 12));
  }
});

test('distinguishes dominant, major and minor sevenths, ninths and added ninths', () => {
  assertShapes(chord(0, '7'), [0, 4, 10]);
  assertShapes(chord(0, '7M'), [0, 4, 11]);
  assertShapes(chord(0, 'maj7'), [0, 4, 11]);
  assertShapes(chord(0, 'm7'), [0, 3, 10]);
  assertShapes(chord(0, 'm7M'), [0, 3, 11]);
  assertShapes(chord(0, 'Δ'), [0, 4, 11]);
  assertShapes(chord(0, '9'), [0, 4, 10, 2]);
  assertShapes(chord(0, '7/9'), [0, 4, 10, 2]);
  assertShapes(chord(0, 'm9'), [0, 3, 10, 2]);
  assertShapes(chord(0, 'add9'), [0, 4, 2]);
  assert.ok(!(guitar.harmony(chord(0, 'add9')).allowed & (1 << 10)));
  assertShapes(chord(0, '6/9'), [0, 4, 9, 2]);
});

test('generates suspensions, diminished and augmented chords and higher or altered extensions', () => {
  assertShapes(chord(0, 'sus2'), [0, 2, 7]);
  assertShapes(chord(0, '4'), [0, 5, 7]);
  assertShapes(chord(0, '°7'), [0, 3, 6, 9]);
  assertShapes(chord(0, 'ø'), [0, 3, 6, 10]);
  assertShapes(chord(0, '+'), [0, 4, 8]);
  assertShapes(chord(0, '7(b9)'), [0, 4, 10, 1]);
  assertShapes(chord(0, '7(#9)'), [0, 4, 10, 3]);
  assertShapes(chord(0, '7alt'), [0, 4, 8, 10, 1]);
  assertShapes(chord(0, '11'), [0, 4, 10, 5]);
  assertShapes(chord(0, '13'), [0, 4, 10, 9]);
});

test('uses the indicated bass for an inversion or a bass outside the chord', () => {
  assertShapes(chord(0, '', 4), [0, 4, 7]);
  assertShapes(chord(0, '', 11), [0, 4, 7, 11]);
});

test('voices the F#m11 and D9 from a copied chart and their transposed equivalents', () => {
  for (const shift of [0, 1]) {
    assertShapes(chord(6 + shift, 'm11'), [6, 9, 4, 11].map((note) => (note + shift) % 12));
    assertShapes(chord(2 + shift, '9'), [2, 6, 0, 4].map((note) => (note + shift) % 12));
  }
});

test('keeps the selected chord in the current key even when enharmonic names merge', () => {
  const chords = ['C#', 'Db', 'F#m11', 'C/E'];
  const labels = { 'C#': 'D', Db: 'D', 'F#m11': 'Gm11', 'C/E': 'C#/F' };
  const shifted = guitar.songChoices(chords, (original) => labels[original], 'F#m11');
  assert.deepEqual(shifted.choices.map(({ label }) => label), ['D', 'Gm11', 'C#/F']);
  assert.equal(shifted.selected.label, 'Gm11');

  const alias = guitar.songChoices(chords, (original) => labels[original], 'Db');
  assert.equal(alias.selected.label, 'D');
  const reset = guitar.songChoices(chords, (original) => original, alias.selectedOriginal);
  assert.equal(reset.selected.label, 'Db');
});

test('selects only a chord available in the song', () => {
  const choices = guitar.songChoices(['C/E'], () => 'B/Eb', 'F#m11');
  assert.equal(choices.selectedOriginal, 'C/E');
  assert.equal(choices.selected.label, 'B/Eb');
  const empty = guitar.songChoices([], () => assert.fail('no chords to transpose'), 'C/E');
  assert.equal(empty.selectedOriginal, '');
  assert.equal(empty.selected, undefined);
});

test('does not silently substitute a different chord for an unknown formula', () => {
  assert.equal(guitar.harmony(chord(0, '123')), null);
  assert.deepEqual(guitar.voicings(chord(0, '123')), []);
});
