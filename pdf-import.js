(function (root) {
  'use strict';

  var PDF_ENGINE = './vendor/pdfjs/6.5.438/';
  var MAX_FILE_BYTES = 25 * 1024 * 1024;
  var MAX_CANVAS_SIDE = 2200;
  var enginePromise;

  function loadEngine() {
    if (!enginePromise) {
      enginePromise = new Promise(function (resolve, reject) {
        var script = document.createElement('script');
        script.src = PDF_ENGINE + 'pdf.min.js';
        script.onload = function () {
          if (root.pdfjsLib) {
            resolve(root.pdfjsLib);
          } else {
            reject(new Error('Não foi possível iniciar o leitor de PDF'));
          }
        };
        script.onerror = function () {
          reject(new Error('Não foi possível carregar o leitor de PDF. Tenta novamente com ligação à internet'));
        };
        document.head.appendChild(script);
      }).catch(function (error) {
        enginePromise = null;
        throw error;
      });
    }
    return enginePromise;
  }

  function median(values) {
    values.sort(function (a, b) { return a - b; });
    return values[Math.floor(values.length / 2)];
  }

  /* PDF text runs are positioned independently. Use a shared horizontal origin
     for each page so leading spaces and the gaps between chords survive. */
  function layoutText(items, matrix) {
    var runs = [];
    var left = Infinity;
    var heights = [];
    var widths = [];
    items.forEach(function (item) {
      if (!item.str || !item.str.trim() || !item.transform) {
        return;
      }
      var t = item.transform;
      var x = matrix[0] * t[4] + matrix[2] * t[5] + matrix[4];
      var y = matrix[1] * t[4] + matrix[3] * t[5] + matrix[5];
      var height = item.height || Math.sqrt(t[2] * t[2] + t[3] * t[3]) || 10;
      if (!isFinite(x) || !isFinite(y) || !isFinite(height)) {
        return;
      }
      runs.push({ text: item.str, x: x, y: y, height: height, width: item.width || 0 });
      left = Math.min(left, x);
      heights.push(height);
      if (item.width > 0) {
        widths.push(item.width / item.str.length);
      }
    });
    if (!runs.length) {
      return '';
    }
    var unit = Math.max(1, median(widths) || median(heights) * 0.55);
    var lineHeight = median(heights);
    var rows = [];
    runs.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    runs.forEach(function (run) {
      var row = rows[rows.length - 1];
      if (!row || run.y - row.y > Math.max(1, Math.min(row.height, run.height) * 0.3)) {
        row = { y: run.y, height: run.height, runs: [] };
        rows.push(row);
      }
      row.runs.push(run);
    });

    return rows.map(function (row, index) {
      var line = '';
      var right = left;
      row.runs.sort(function (a, b) { return a.x - b.x; }).forEach(function (run) {
        var start = Math.round((run.x - left) / unit);
        var spaces = !line || run.x - right >= unit * 0.45
          ? Math.max(line ? 1 : 0, start - line.length) : 0;
        // Avoid allocating an oversized string for text far outside the page.
        line += ' '.repeat(Math.min(spaces, 300)) + run.text;
        right = Math.max(right, run.x + run.width);
      });
      var paragraph = index > 0 && row.y - rows[index - 1].y > lineHeight * 1.8;
      return (paragraph ? '\n' : '') + line.replace(/\s+$/, '');
    }).join('\n');
  }

  function extract(file, options) {
    var reader;
    var task;
    var rendering;
    var cancelled = false;
    var base = new URL(PDF_ENGINE, document.baseURI).href;
    var texts = [];
    var failedPages = [];

    function checkCancelled() {
      if (cancelled) {
        throw new Error('Importação cancelada');
      }
    }

    function close() {
      if (task) {
        var loading = task;
        task = null;
        return loading.destroy().catch(function () {});
      }
    }

    function readFile() {
      return new Promise(function (resolve, reject) {
        reader = new FileReader();
        reader.onload = function () { resolve(new Uint8Array(reader.result)); };
        reader.onerror = function () { reject(new Error('Não foi possível ler o ficheiro')); };
        reader.onabort = function () { reject(new Error('Importação cancelada')); };
        reader.readAsArrayBuffer(file);
      });
    }

    function recognizePage(page, annotationMode) {
      checkCancelled();
      var size = page.getViewport({ scale: 1 });
      var viewport = page.getViewport({ scale: MAX_CANVAS_SIDE / Math.max(size.width, size.height) });
      var canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      return Promise.resolve().then(function () {
        rendering = page.render({ canvas: canvas, viewport: viewport, annotationMode: annotationMode });
        return rendering.promise;
      }).then(function () {
        checkCancelled();
        return options.recognize(canvas);
      }).finally(function () {
        rendering = null;
        canvas.width = 0;
        canvas.height = 0;
      });
    }

    function extractPage(pdf, number, annotationMode) {
      checkCancelled();
      if (number > pdf.numPages) {
        return { text: texts.join('\n\n'), failedPages: failedPages };
      }
      options.progress(number, pdf.numPages, false);
      return pdf.getPage(number).then(function (page) {
        checkCancelled();
        return page.getTextContent().then(function (content) {
          return layoutText(content.items, page.getViewport({ scale: 1 }).transform);
        }, function () {
          return ''; // If the text layer cannot be read, try OCR.
        }).then(function (text) {
          checkCancelled();
          // A printed page number alone is not a usable text layer.
          if (text && !/^\s*\d+\s*$/.test(text)) {
            return text;
          }
          options.progress(number, pdf.numPages, true);
          return recognizePage(page, annotationMode);
        }).finally(function () {
          page.cleanup();
        });
      }).then(function (text) {
        if (text && text.trim()) {
          texts.push(text);
        }
      }).catch(function (error) {
        checkCancelled();
        console.warn('Falha ao extrair a página ' + number + ':', error);
        failedPages.push(number);
      }).then(function () {
        return extractPage(pdf, number + 1, annotationMode);
      });
    }

    var result = Promise.resolve().then(function () {
      checkCancelled();
      if (!file.size) {
        throw new Error('O ficheiro PDF está vazio');
      }
      if (file.size > MAX_FILE_BYTES) {
        throw new Error('Escolhe um PDF até 25 MB');
      }
      return loadEngine();
    }).then(function (engine) {
      checkCancelled();
      return readFile().then(function (data) {
        checkCancelled();
        engine.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
        task = engine.getDocument({
          data: data,
          enableXfa: false,
          cMapUrl: base + 'cmaps/',
          standardFontDataUrl: base + 'standard_fonts/',
          iccUrl: base + 'iccs/',
          wasmUrl: base + 'wasm/',
          useWorkerFetch: false
        });
        return task.promise.then(function (pdf) {
          return extractPage(pdf, 1, engine.AnnotationMode.DISABLE);
        });
      });
    }).finally(close);

    return {
      result: result,
      cancel: function () {
        cancelled = true;
        if (reader && reader.readyState === 1) {
          reader.abort();
        }
        if (rendering) {
          rendering.cancel();
        }
        close();
      }
    };
  }

  var api = { extract: extract, layoutText: layoutText };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CifrasPdfImport = api;
  }
}(typeof window !== 'undefined' ? window : this));
