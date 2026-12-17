#!/usr/bin/env node
/**
 * Gera _site/ com a PWA estática + cifras.json a partir de cifras/*.txt
 * Sem dependências externas — Node.js nativo apenas.
 */
'use strict';

var fs = require('fs');
var path = require('path');

var ROOT = path.resolve(__dirname, '..');
var CIFRAS_DIR = path.join(ROOT, 'cifras');
var OUT_DIR = path.join(ROOT, '_site');

var STATIC_FILES = [
  'index.html',
  'styles.css',
  'app.js',
  'song-key.js',
  'guitar-chords.js',
  'pdf-import.js',
  'tags.js',
  'reading-keys.js',
  'drive.js',
  'drive-config.js',
  'oauth-callback.html',
  'manifest.json',
  'sw.js'
];

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function copyFile(src, dest) {
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
}

function copyDirRecursive(src, dest) {
  ensureDir(dest);
  var entries = fs.readdirSync(src, { withFileTypes: true });
  entries.forEach(function (entry) {
    var from = path.join(src, entry.name);
    var to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(from, to);
    } else {
      copyFile(from, to);
    }
  });
}

function parseFilename(filename) {
  var base = filename.replace(/\.txt$/i, '');
  var sep = ' - ';
  var idx = base.indexOf(sep);
  if (idx === -1) {
    return { artist: '', title: base };
  }
  return {
    artist: base.substring(0, idx).trim(),
    title: base.substring(idx + sep.length).trim()
  };
}

function slugify(str) {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'cifra';
}

function buildCifrasJson() {
  if (!fs.existsSync(CIFRAS_DIR)) {
    return [];
  }
  var files = fs.readdirSync(CIFRAS_DIR).filter(function (f) {
    return /\.txt$/i.test(f);
  }).sort();

  return files.map(function (filename) {
    var full = path.join(CIFRAS_DIR, filename);
    var content = fs.readFileSync(full, 'utf8');
    /* Remover BOM se existir */
    if (content.charCodeAt(0) === 0xfeff) {
      content = content.slice(1);
    }
    var meta = parseFilename(filename);
    var id = slugify(meta.artist + '-' + meta.title);
    return {
      id: id,
      artist: meta.artist,
      title: meta.title,
      filename: filename,
      content: content.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    };
  });
}

function main() {
  ensureDir(OUT_DIR);

  STATIC_FILES.forEach(function (file) {
    var src = path.join(ROOT, file);
    if (fs.existsSync(src)) {
      copyFile(src, path.join(OUT_DIR, file));
    } else {
      console.warn('Aviso: ficheiro em falta:', file);
    }
  });

  var iconsSrc = path.join(ROOT, 'icons');
  if (fs.existsSync(iconsSrc)) {
    copyDirRecursive(iconsSrc, path.join(OUT_DIR, 'icons'));
  }

  var vendorSrc = path.join(ROOT, 'vendor');
  if (fs.existsSync(vendorSrc)) {
    copyDirRecursive(vendorSrc, path.join(OUT_DIR, 'vendor'));
  }

  var cifras = buildCifrasJson();
  var json = JSON.stringify(cifras, null, 2);
  fs.writeFileSync(path.join(OUT_DIR, 'cifras.json'), json, 'utf8');
  /* Também na raiz para desenvolvimento local / preview */
  fs.writeFileSync(path.join(ROOT, 'cifras.json'), json, 'utf8');

  console.log('Build OK: ' + cifras.length + ' cifras → _site/ e cifras.json');
}

main();
