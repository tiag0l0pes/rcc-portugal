/**
 * Regenerate the checked-in browser assets from the pinned pdfjs-dist package.
 * See vendor/pdfjs/README.md. The Pages build does not run this script.
 */
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const source = path.resolve(process.argv[2]);
const require = createRequire(path.join(source, 'package.json'));
const { transformAsync } = require('@babel/core');
const presetEnv = require('@babel/preset-env').default;
const optionalCatchBinding = require('@babel/plugin-transform-optional-catch-binding').default;
const { minify } = require('terser');
const { parse } = require('acorn');
const coreJsPath = path.dirname(require.resolve('core-js-bundle/package.json'));
const coreJs = (await fs.readFile(path.join(coreJsPath, 'minified.js'), 'utf8'))
  .replace(/^\/\/# sourceMappingURL=.*$/m, '');
const { version } = JSON.parse(await fs.readFile(path.join(source, 'package.json'), 'utf8'));
const output = new URL(`../vendor/pdfjs/${version}/`, import.meta.url);
await fs.mkdir(output, { recursive: true });

function replaceOnce(text, pattern, replacement) {
  const updated = text.replace(pattern, replacement);
  if (updated === text) throw new Error(`PDF.js upstream changed: ${pattern}`);
  return updated;
}

async function writeClassic(name, sourceText, withPolyfills) {
  const { code } = await transformAsync(`(function () {\n"use strict";\n${sourceText}\n}());`, {
    babelrc: false,
    configFile: false,
    sourceType: 'script',
    presets: [[presetEnv, { targets: { ios: '12' }, modules: false }]],
    plugins: [optionalCatchBinding]
  });
  const result = await minify(code, {
    ecma: 2018,
    format: { comments: /@licen[cs]e|copyright|license/i, ascii_only: true }
  });
  // Upstream's legacy target still assumes APIs like String#replaceAll and
  // Object.hasOwn that iOS 12 does not provide in the window or in workers.
  const contents = (withPolyfills ? coreJs + '\n' : '') + result.code + '\n';
  parse(contents, { ecmaVersion: 2018 });
  await fs.writeFile(new URL(name, output), contents);
}

for (const name of ['pdf', 'pdf.worker']) {
  const worker = name === 'pdf.worker';
  let text = await fs.readFile(path.join(source, 'legacy', 'build', `${name}.mjs`), 'utf8');
  // Both entry points already expose their public API on globalThis.
  text = replaceOnce(text, /^export \{[^\n]+\};$/m, '');
  if (worker) {
    text = text.replaceAll('import.meta.url', 'self.location.href');
    // Load the JavaScript image-decoder fallbacks as classic worker scripts.
    text = replaceOnce(text, /const\s*\{\s*default: instantiate\s*\}\s*=\s*await import\([\s\S]*?this\._noWasmFilename\}`\);/,
      'importScripts(`${WasmImage.#wasmUrl}${this._noWasmFilename}`);\n    const instantiate = self.pdfjsImageDecoder;');
  } else {
    text = text.replaceAll('import.meta.url', 'document.currentScript.src');
    text = replaceOnce(text, /new Worker\(getWorkerSrc\(workerSrc\), \{\s*type: "module"\s*\}\)/,
      'new Worker(workerSrc)');
    // The app uses a same-origin real worker. Report startup failure to the UI
    // instead of running the parser on the main thread.
    text = replaceOnce(text, /const worker = await import\([\s\S]*?this\.workerSrc\);\s*return worker\.WorkerMessageHandler;/,
      'throw new Error("Não foi possível iniciar o leitor de PDF.");');
  }
  await writeClassic(`${name}.min.js`, text, true);
}

await fs.copyFile(path.join(source, 'LICENSE'), new URL('LICENSE', output));
await fs.copyFile(path.join(coreJsPath, 'LICENSE'), new URL('LICENSE_CORE_JS', output));
for (const dir of ['standard_fonts', 'cmaps', 'iccs']) {
  await fs.cp(path.join(source, dir), new URL(`${dir}/`, output), { recursive: true });
}
await fs.mkdir(new URL('wasm/', output), { recursive: true });
for (const name of await fs.readdir(path.join(source, 'wasm'))) {
  if (/quickjs/i.test(name)) continue; // No embedded PDF scripting.
  if (name.endsWith('_nowasm_fallback.js')) {
    const text = await fs.readFile(path.join(source, 'wasm', name), 'utf8');
    await writeClassic(`wasm/${name}`, replaceOnce(text, /export default /, 'self.pdfjsImageDecoder = '));
  } else {
    await fs.copyFile(path.join(source, 'wasm', name), new URL(`wasm/${name}`, output));
  }
}
