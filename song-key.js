(function (root) {
  'use strict';

  function pitchClass(note) {
    return ((note % 12) + 12) % 12;
  }

  function shortestShift(from, to) {
    var steps = pitchClass(to - from);
    return steps > 6 ? steps - 12 : steps;
  }

  function findDeclared(lines, parseChord) {
    for (var i = 0; i < Math.min(8, lines.length); i++) {
      var match = /^\s*Tom:\s*(\S+)\s*$/i.exec(lines[i]);
      var parsed = match && parseChord(match[1]);
      if (parsed && !parsed.bass && /^(?:m|min|M|maj|Maj)?$/.test(parsed.suffix)) {
        return { label: match[1], rootIndex: parsed.rootIndex };
      }
    }
    return null;
  }

  function preferFlats(key, shift) {
    // The same destination must look the same, whether reached by the picker
    // or by stepping around the octave. Untitled keys keep relative spelling.
    return (key ? shortestShift(key.rootIndex, key.rootIndex + shift) : shift) < 0;
  }

  function choices(key, shift, transposeChordText) {
    var notes = [];
    var active = pitchClass(key.rootIndex + shift);
    for (var i = 0; i < 12; i++) {
      var offset = shortestShift(key.rootIndex, i);
      notes.push({
        label: transposeChordText(key.label, offset, preferFlats(key, offset)),
        offset: offset,
        original: offset === 0,
        current: i === active
      });
    }
    return notes;
  }

  var api = { findDeclared: findDeclared, preferFlats: preferFlats, choices: choices };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CifrasSongKey = api;
}(typeof window !== 'undefined' ? window : this));
