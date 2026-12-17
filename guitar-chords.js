(function (root) {
  'use strict';

  // Standard tuning, from the lowest to the highest string (MIDI notes).
  var TUNING = [40, 45, 50, 55, 59, 64];
  var INTERVALS = { 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 10, 9: 2, 11: 5, 13: 9 };
  var OPEN_SHAPES = {
    '0:': [-1, 3, 2, 0, 1, 0], '2:': [-1, -1, 0, 2, 3, 2],
    '4:': [0, 2, 2, 1, 0, 0], '5:': [1, 3, 3, 2, 1, 1],
    '7:': [3, 2, 0, 0, 0, 3], '9:': [-1, 0, 2, 2, 2, 0],
    '2:m': [-1, -1, 0, 2, 3, 1], '4:m': [0, 2, 2, 0, 0, 0], '9:m': [-1, 0, 2, 2, 1, 0]
  };

  function intervalBit(note) {
    return 1 << ((note + 12) % 12);
  }

  function harmony(parsed) {
    if (!parsed) return null;
    var suffix = parsed.suffix.replace(/[(),]/g, '').replace(/\u266d/g, 'b').replace(/\u266f/g, '#')
      .replace(/[\u00b0\u00ba]/g, 'dim').replace(/\u00f8/g, 'm7b5')
      .replace(/\u0394$/, 'maj7').replace(/\u0394/g, 'maj').replace(/Maj/g, 'maj').replace(/^(m?)(7|9|11|13)M/, '$1maj$2')
      .replace(/^(m?7)\+(?=\d)/, '$1#').replace(/^(m?)7\+/, '$1maj7').replace(/^M/, 'maj')
      .replace(/^(?:6\/9|69)/, '6add9').replace(/^7?alt$/, '7#5b9')
      .replace(/7\/4/, '7sus4').replace(/7\/(9|11|13)/, '7$1').replace(/5\+$/, '#5');
    var third = 4;
    var fifth = 7;
    var seventh = 10;
    var dim = false;
    var explicitFifth = false;
    var power = suffix === '5';
    var degrees = Object.create(null);
    var quality = /^(maj|min|dim|aug|m|\+|-)/.exec(suffix);
    if (quality) {
      suffix = suffix.slice(quality[0].length);
      if (quality[0] === 'm' || quality[0] === 'min' || quality[0] === '-' || quality[0] === 'dim') third = 3;
      if (quality[0] === 'dim') {
        fifth = 6;
        seventh = 9;
        dim = true;
      } else if (quality[0] === 'aug' || quality[0] === '+') {
        fifth = 8;
      } else if (quality[0] === 'maj') {
        seventh = 11;
      }
    }

    if (!power) {
      while (suffix) {
        var majorSeventh = /^maj7/.exec(suffix);
        var suspension = /^sus([24])?/.exec(suffix);
        var degree = /^(add|omit|no)?([b#])?(13|11|9|7|6|5|4|3|2)/.exec(suffix);
        if (majorSeventh) {
          degrees[7] = { note: 11, required: true };
          suffix = suffix.slice(4);
        } else if (suspension) {
          third = suspension[1] === '2' ? 2 : 5;
          suffix = suffix.slice(suspension[0].length);
        } else if (degree) {
          var number = Number(degree[3]);
          var operation = degree[1];
          var accidental = degree[2];
          var shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
          if (operation === 'no' || operation === 'omit') {
            if (number === 3) third = null;
            else if (number === 5) fifth = null;
            else delete degrees[number];
          } else if (number === 5) {
            fifth = 7 + shift;
            explicitFifth = true;
          } else if (number === 3) {
            third = 4 + shift;
          } else if ((number === 2 || number === 4) && !operation && !accidental && !Object.keys(degrees).length) {
            // C4/C2 are common shorthand for suspended chords in cifras.
            third = INTERVALS[number];
          } else {
            if (number >= 9 && !operation && !accidental && !degrees[7]) {
              degrees[7] = { note: seventh, required: true };
              if (number >= 11 && !degrees[9]) degrees[9] = { note: 2, required: false };
              if (number === 13 && !degrees[11]) degrees[11] = { note: 5, required: false };
            }
            if (accidental && number >= 9) delete degrees[number];
            degrees[(accidental && number >= 9 ? accidental : '') + number] = {
              note: (number === 7 ? seventh : INTERVALS[number]) + shift, required: true
            };
          }
          suffix = suffix.slice(degree[0].length);
        } else {
          return null;
        }
      }
    } else {
      third = null;
    }

    var chordRoot = parsed.rootIndex;
    var bass = parsed.bass ? parsed.bass.index : chordRoot;
    var allowed = intervalBit(chordRoot) | intervalBit(bass);
    var required = allowed;
    if (third !== null) {
      required |= intervalBit(chordRoot + third);
      allowed = required;
    }
    if (fifth !== null) {
      var fifthBit = intervalBit(chordRoot + fifth);
      allowed |= fifthBit;
      if (power || dim || explicitFifth || fifth !== 7 || Object.keys(degrees).length === 0) required |= fifthBit;
    }
    Object.keys(degrees).forEach(function (key) {
      var note = degrees[key];
      var bit = intervalBit(chordRoot + note.note);
      allowed |= bit;
      if (note.required) required |= bit;
    });
    return { allowed: allowed, required: required, bass: bass };
  }

  // Count one finger per stopped string, or one for a playable barre.
  // A barre cannot pass through an open or lower-fretted sounding string.
  function fingerCount(frets) {
    var count = 0;
    var i;
    for (i = 0; i < frets.length; i++) {
      if (frets[i] <= 0) continue;
      count += 1;
      for (var j = i - 1; j >= 0; j--) {
        if (frets[j] === frets[i]) {
          count -= 1;
          break;
        }
        if (frets[j] >= 0 && frets[j] < frets[i]) break;
      }
    }
    return count;
  }

  function noteCount(mask) {
    var count = 0;
    for (; mask; mask &= mask - 1) count += 1;
    return count;
  }

  function voicings(parsed) {
    var chord = harmony(parsed);
    if (!chord || noteCount(chord.required) > 6) return [];
    var results = [];
    var seen = Object.create(null);
    var stops = [-1, -1, -1, -1, -1, -1];
    var familiar = !parsed.bass && OPEN_SHAPES[parsed.rootIndex + ':' + parsed.suffix];

    // Enumerate four adjacent frets at a time; each accepted shape has the
    // requested bass, all defining pitches, and a four-finger maximum.
    for (var start = 1; start <= 16; start++) {
      var options = TUNING.map(function (open) {
        var out = [-1];
        if (start <= 3 && (chord.allowed & intervalBit(open))) out.push(0);
        for (var fret = start; fret < start + 4; fret++) {
          if (chord.allowed & intervalBit(open + fret)) out.push(fret);
        }
        return out;
      });
      var best = null;
      var visit = function (string, mask, lowest, sounding, holes, muted) {
        if (string === 6) {
          if ((mask & chord.required) !== chord.required || lowest % 12 !== chord.bass) return;
          var fingers = fingerCount(stops);
          if (fingers > 4) return;
          var positive = stops.filter(function (fret) { return fret > 0; });
          var low = positive.length ? Math.min.apply(null, positive) : 0;
          var span = positive.length ? Math.max.apply(null, positive) - low : 0;
          var key = stops.join(',');
          if (seen[key]) return;
          var score = low * 1.15 + span * 0.75 + fingers * 0.7 + holes * 2.5 -
            noteCount(mask) * 1.9 - sounding * 0.8;
          if (!best || score < best.score) best = { frets: stops.slice(), score: score, key: key };
          return;
        }
        if (noteCount(chord.required & ~mask) > 6 - string) return;
        options[string].forEach(function (fret) {
          stops[string] = fret;
          if (fret < 0) {
            visit(string + 1, mask, lowest, sounding, holes, sounding ? muted + 1 : 0);
          } else {
            var note = TUNING[string] + fret;
            visit(string + 1, mask | intervalBit(note), Math.min(lowest, note), sounding + 1, holes + muted, 0);
          }
        });
      };
      visit(0, 0, Infinity, 0, 0, 0);
      if (best) {
        seen[best.key] = true;
        results.push(best);
      }
    }
    results.sort(function (a, b) { return a.score - b.score; });
    var fretLists = results.slice(0, 3).map(function (shape) { return shape.frets; });
    if (familiar) {
      fretLists = [familiar.slice()].concat(fretLists.filter(function (frets) {
        return frets.join(',') !== familiar.join(',');
      })).slice(0, 3);
    }
    return fretLists;
  }

  function songChoices(originalChords, displayChord, selectedOriginal) {
    var choices = [];
    var byLabel = Object.create(null);
    var selected;
    /* A seleção segue o acorde original, mesmo quando C# e Db, por exemplo,
       passam a ter o mesmo nome no novo tom e partilham um botão. */
    originalChords.forEach(function (original) {
      var label = displayChord(original);
      if (!byLabel[label]) {
        byLabel[label] = { original: original, label: label };
        choices.push(byLabel[label]);
      }
      if (original === selectedOriginal) selected = byLabel[label];
    });
    if (!selected) {
      selected = choices[0];
      selectedOriginal = selected ? selected.original : '';
    }
    return { choices: choices, selected: selected, selectedOriginal: selectedOriginal };
  }

  var api = { tuning: TUNING, harmony: harmony, voicings: voicings, songChoices: songChoices };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CifrasGuitar = api;
}(typeof window !== 'undefined' ? window : this));
