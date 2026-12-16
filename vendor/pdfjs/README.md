# PDF.js

Mozilla PDF.js (`pdfjs-dist` 6.5.438, Apache-2.0) is served from this directory so
that chord-sheet PDFs can be read locally. The app only loads the parser when a
PDF is chosen. It does not include the viewer, renderer worker, or PDF scripting
sandbox.

The checked-in JS uses the upstream legacy build, transpiled to ES2018 and
prefixed with `core-js-bundle` (MIT) for APIs missing on iOS 12. The parsing
worker and its image-decoder fallbacks are classic scripts because iOS 12 does
not support module workers. The other resources are upstream files, unchanged,
with their notices included. GitHub Pages does not need a bundler or a package
install.

To reproduce the vendor files with Node 22.24 or later:

```sh
npm install --prefix /tmp/cifra-pdf-tools --ignore-scripts \
  pdfjs-dist@6.5.438 @babel/core@8.1.8 @babel/preset-env@8.1.5 \
  @babel/plugin-transform-optional-catch-binding@8.1.5 \
  terser@5.51.4 acorn@8.19.2 core-js-bundle@3.51.0
node scripts/vendor-pdfjs.mjs /tmp/cifra-pdf-tools/node_modules/pdfjs-dist
```

When updating PDF.js, also update the versioned URL in `pdf-import.js` and run
the extraction tests, including a digital PDF and a scan. The generation script
fails if the upstream worker entry points it adapts have changed.
