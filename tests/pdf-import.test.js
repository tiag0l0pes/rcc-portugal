const { test } = require('node:test');
const assert = require('node:assert/strict');
const { layoutText } = require('../pdf-import');

const viewport = [1, 0, 0, -1, 0, 800];

function run(str, x, y, height = 10, width = str.length * 6) {
  return { str, transform: [height, 0, 0, height, x, y], width, height };
}

test('orders separate PDF runs and preserves column positions above lyrics', () => {
  const items = [
    run('Esta é a letra', 40, 740),
    run('G/B', 94, 754.8),
    run('Am', 58, 754),
    { str: '', hasEOL: true },
    run('Outro verso', 40, 706),
    run('C', 40, 720)
  ];
  assert.equal(layoutText(items, viewport), '   Am    G/B\nEsta é a letra\n\nC\nOutro verso');
});

test('joins adjacent fragments without inserting spaces inside an accord or word', () => {
  assert.equal(layoutText([run('F', 16, 200), run('#m', 22, 200)], viewport), 'F#m');
  assert.equal(layoutText([run('Do', 0, 200), run('m', 12, 200), run('La', 30, 200)], viewport), 'Dom  La');
});

test('ignores blank and malformed items so a scan can fall back to OCR', () => {
  assert.equal(layoutText([{ str: ' ' }, { type: 'beginMarkedContent' }, run('?', NaN, 0)], viewport), '');
});
