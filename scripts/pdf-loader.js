// PDF text extraction and catalogue-driven test loading. No hand-maintained PDF list.
window.QUESTION_BANK = {};

const PDF_PARSE_CONFIG = {
  // Tək sütun/iki sütun ayrım həddi (pageWidth-in bu faizi)
  columnGapRatio: 0.25,

  // Y-tolerance: glyph hündürlüyünün bu faizi qədər fərq eyni sətir sayılır
  yToleranceRatio: 0.6,

  // Söz boşluğu: charWidth-in bu faizindən böyük gap = boşluq
  wordGapRatio: 0.3,
};

// ── Simvol regex-ləri ──────────────────────────────────────────
const LONE_SYMBOL   = /^[•∙·●◦‣▪◾■✓✔√☑\u2022\u221A\u25CF\u25AA\u25A0\u25C6]\s*$/;

// ============================================================
// 1. PDF-dən sətir çıxarma (yeni v4.0 motoru)
// ============================================================

/**
 * Sütun ayrımını aşkarlayır.
 * Geri qaytarır: splitX (mərkəz X koordinatı) və ya null.
 */
function _detectColumns(tagged, pageWidth) {
  if (!pageWidth || tagged.length < 6) return null;
  const xs = tagged.map(t => t.x).sort((a, b) => a - b);
  let maxGap = 0, splitX = -1;
  for (let i = 1; i < xs.length; i++) {
    const gap = xs[i] - xs[i - 1];
    if (gap > maxGap) { maxGap = gap; splitX = (xs[i - 1] + xs[i]) / 2; }
  }
  return maxGap > pageWidth * PDF_PARSE_CONFIG.columnGapRatio ? splitX : null;
}

/**
 * Tək simvoldan ibarət sətirləri növbəti sətirə birləşdirir.
 * "• " ayrı sətirdə gəldikdə sual yanlış bölünməsin deyə.
 */
function _mergeOrphanSymbols(lines) {
  const result = [];
  for (let i = 0; i < lines.length; i++) {
    if (LONE_SYMBOL.test(lines[i]) && i + 1 < lines.length) {
      result.push(lines[i].trim() + ' ' + lines[i + 1].trim());
      i++;
    } else {
      result.push(lines[i]);
    }
  }
  return result;
}

// The optional module loads once during quiz extraction. Never hold up a page
// while it downloads, and keep the original implementation for fallback.
let pdfLayoutLoad;
function _loadPdfLayout() {
  if (!pdfLayoutLoad) pdfLayoutLoad = (async () => {
    try {
      if (typeof WebAssembly === 'undefined') return null;
      const response = await fetch('/scripts/pdf-layout.wasm');
      if (!response.ok) return null;
      const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
      const wasm = instance.exports;
      return wasm.memory && wasm.prepare && wasm.layout ? wasm : null;
    } catch (_) { return null; }
  })();
  return pdfLayoutLoad;
}

// Process each page synchronously. Only geometry and UTF-16 lengths cross
// the boundary. The shared buffers may be reused by the next PDF immediately.
function _wasmPageLines(valid, pageWidth, wasm) {
  const ptr = wasm.prepare(valid.length);
  if (!ptr) return null;
  const input = new Float64Array(wasm.memory.buffer, ptr, valid.length * 5);
  let pos = 0;
  for (const it of valid) {
    const x = it.transform[4], y = it.transform[5];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    input[pos++] = x;
    input[pos++] = y;
    input[pos++] = it.width || 0;
    input[pos++] = it.height || Math.abs(it.transform[3]) || 10;
    input[pos++] = it.str.length;
  }
  const cfg = PDF_PARSE_CONFIG;
  const offset = wasm.layout(pageWidth ? pageWidth * cfg.columnGapRatio : Infinity, cfg.yToleranceRatio, cfg.wordGapRatio);
  // layout may have grown memory, so acquire a fresh view.
  const order = new Uint32Array(wasm.memory.buffer, offset, valid.length);
  const lines = [];
  let text = '';
  for (let i = 0; i < order.length; i++) {
    const code = order[i];
    const str = valid[code >>> 2].str;
    if (code & 2) {
      if (text) lines.push(text.replace(/[ \t]+/g, ' ').trim());
      text = '';
    } else if ((code & 1) && !/\s$/.test(text) && !/^\s/.test(str)) text += ' ';
    text += str;
  }
  if (text) lines.push(text.replace(/[ \t]+/g, ' ').trim());
  return lines;
}

/**
 * Bir PDF səhifəsinin items massivindən sətirləri qayıdır.
 * Sütun aşkarlanırsa: sol → sağ sıra.
 *
 * @param {Array}  items
 * @param {number} pageWidth
 * @param {WebAssembly.Exports|null} [wasm]
 * @returns {string[]}
 */
function _rebuildPageLines(items, pageWidth, wasm = null) {
  const valid  = items.filter(it => it.str && it.str.trim());
  if (!valid.length) return [];

  if (wasm) {
    try {
      const lines = _wasmPageLines(valid, pageWidth, wasm);
      if (lines) return lines;
    } catch (_) { /* A WASM trap must not lose a page. */ }
  }

  const tagged = valid.map(it => ({
    str:   it.str,
    x:     it.transform[4],
    y:     it.transform[5],
    w:     it.width || 0,
    h:     it.height || Math.abs(it.transform[3]) || 10,
  }));

  const splitX = _detectColumns(tagged, pageWidth);

  let lineObjs;
  if (splitX !== null) {
    // Sütun aşkarlandı: hər sütundan ayrı sətir çıxar, sonra birləşdir
    const leftItems  = tagged.filter(t => t.x < splitX);
    const rightItems = tagged.filter(t => t.x >= splitX);
    lineObjs = [
      ..._itemsToLinesFromTagged(leftItems),
      ..._itemsToLinesFromTagged(rightItems),
    ];
  } else {
    lineObjs = _itemsToLinesFromTagged(tagged);
  }

  return lineObjs.map(l => l.text);
}

/**
 * Artıq tagged (x,y,w,h,str) formatında olan massivdən sətir obyektləri qayıdır.
 * _itemsToLines()-in daxili məntiqi ilə eynidir, amma tam items yerinə tagged alır.
 */
function _itemsToLinesFromTagged(tagged) {
  if (!tagged.length) return [];
  const cfg = PDF_PARSE_CONFIG;

  const sorted = tagged.toSorted((a, b) => (b.y - a.y) || (a.x - b.x));

  const lineGroups = [];
  let group = [];
  let lineY = null;
  let tol   = 0;

  const flush = () => {
    if (!group.length) return;
    group.sort((a, b) => a.x - b.x);
    let text = '';
    let prev = null;
    for (const e of group) {
      if (prev) {
        const gap   = e.x - (prev.x + prev.w);
        const charW = prev.w / Math.max(prev.str.length, 1);
        const needSp = gap > Math.max(charW * cfg.wordGapRatio, 0.5);
        if (needSp && !/\s$/.test(text) && !/^\s/.test(e.str)) text += ' ';
      }
      text += e.str;
      prev = e;
    }
    text = text.replace(/[ \t]+/g, ' ').trim();
    if (text) lineGroups.push({ text, x: group[0].x, y: group[0].y });
    group = [];
  };

  for (const e of sorted) {
    if (lineY === null) {
      lineY = e.y;
      tol   = Math.max((e.h || 10) * cfg.yToleranceRatio, 3);
    } else if (Math.abs(e.y - lineY) > tol) {
      flush();
      lineY = e.y;
      tol   = Math.max((e.h || 10) * cfg.yToleranceRatio, 3);
    }
    group.push(e);
  }
  flush();

  return lineGroups;
}

// PDF.js is only needed after an explicit read/import. Share concurrent loads,
// and allow a fresh attempt after an offline or failed CDN request.
let pdfLibraryLoad;
function _loadPdfLibrary() {
  if (!pdfLibraryLoad) {
    const load = window.pdfjsLib ? Promise.resolve() : new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/vendor/pdfjs-3.11.174/pdf.min.js';
      script.integrity = 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e';
      script.crossOrigin = 'anonymous';
      script.referrerPolicy = 'no-referrer';
      const timer = setTimeout(fail, 20000);
      function fail() {
        clearTimeout(timer);
        script.remove();
        reject(new Error('pdf_library_unavailable'));
      }
      script.onload = () => { clearTimeout(timer); resolve(); };
      script.onerror = fail;
      document.head.append(script);
    });
    pdfLibraryLoad = load.then(() => {
      const pdf = window.pdfjsLib;
      if (!pdf?.getDocument) throw new Error('pdf_library_unavailable');
      pdf.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs-3.11.174/pdf.worker.min.js';
      return pdf;
    }).catch(error => {
      pdfLibraryLoad = null;
      throw error;
    });
  }
  return pdfLibraryLoad;
}

// Shared with the AI material context. Keep page boundaries for question provenance.
async function extractPdfText(input, { markImages = false } = {}) {
  if (markImages) void _loadPdfLayout(); // Compile while PDF.js and the document load.
  const library = await _loadPdfLibrary();
  const source = typeof input === 'string' ? {url:input} :
    (ArrayBuffer.isView(input) || input instanceof ArrayBuffer) ? {data:input} : input;
  const task = library.getDocument({ ...source, isEvalSupported:false });
  const timer = setTimeout(() => task.destroy(), 120000);
  try { return await _pdfToText(await task.promise, markImages); }
  finally { clearTimeout(timer); await task.destroy(); }
}
async function extractPdfTextFromBuffer(buffer, onProgress) {
  return extractPdfText({ data: buffer }, { markImages: true }).then(text => { if (onProgress) onProgress(1); return text; });
}
async function _pdfToText(pdf, markImages) {
  let layout = null;
  if (markImages) _loadPdfLayout().then(wasm => { layout = wasm; });
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    try {
      const content = await page.getTextContent();
      // Bare page numbers at the bottom are layout, not option continuations.
      const width = page.getViewport({ scale: 1 }).width;
      const footer = new RegExp('^' + n + '(?:\\s*/\\s*\\d+)?$');
      const items = content.items.filter(it => !(it.transform?.[5] < 35 && Math.abs(it.transform[4] - width / 2) < 35 && footer.test(it.str.trim())));
      const operators = markImages ? await page.getOperatorList() : null;
      const radios = operators ? _pdfRadioMarkers(operators) : [];
      if (radios.length >= 2) {
        const left = Math.min(...radios.map(item => item.transform[4]));
        // Radio-button exports number questions without a trailing dot. Only
        // normalize the question column; numeric answer options keep their text.
        for (let i = 0; i < items.length; i++) if (items[i].transform?.[4] < left - 1) {
          const str = items[i].str.replace(/^(\d{1,4})(?:\s+\.\s*|\s+|$)/, '$1. ');
          if (str !== items[i].str) items[i] = { ...items[i], str };
        }
        items.push(...radios);
      }
      // Mark image-only formulas/diagrams instead of silently importing incomplete questions.
      // These markers travel with the text to the parser; they are never shown in a quiz.
      if (markImages) items.push(...await _pdfImageMarkers(page, operators));
      pages.push(_mergeOrphanSymbols(_rebuildPageLines(items, width, layout)).join('\n'));
    } finally { page.cleanup(); }
    if (n % 5 === 0 && n < pdf.numPages) {
      if (globalThis.scheduler?.yield) await scheduler.yield();
      else await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
  return pages.join('\n\f\n');
}
function _pdfRadioMarkers(list) {
  const ops = pdfjsLib.OPS;
  if (!Number.isInteger(ops.constructPath) || !Number.isInteger(ops.curveTo)) return [];
  const circles = [], edges = [], dots = [], stack = [];
  let matrix = [1,0,0,1,0,0], color = [0,0,0], path = null;
  const multiply = (a,b) => [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
  const fills = new Set([ops.fill,ops.eoFill,ops.fillStroke,ops.eoFillStroke,ops.closeFillStroke,ops.closeEOFillStroke].filter(Number.isInteger));
  for (let i = 0; i < list.fnArray.length; i++) {
    const op = list.fnArray[i], args = list.argsArray[i];
    if (op === ops.save || op === ops.paintFormXObjectBegin) {
      stack.push({ matrix:[...matrix], color:[...color] });
      if (op === ops.paintFormXObjectBegin && args[0]) matrix = multiply(matrix,args[0]);
    } else if (op === ops.restore || op === ops.paintFormXObjectEnd) {
      const state=stack.pop(); if(state){matrix=state.matrix;color=state.color;}
    } else if (op === ops.transform) matrix = multiply(matrix,args);
    else if (op === ops.setFillRGBColor) color = Array.from(args);
    else if (op === ops.setFillGray) color = Array(3).fill(args[0] <= 1 ? args[0]*255 : args[0]);
    else if (op === ops.constructPath) {
      const curves=Array.from(args[0]).filter(command=>command===ops.curveTo).length;
      path=null;
      if (![2,4].includes(curves)) continue;
      const points=[];
      for(let j=0;j<args[1].length;j+=2){const x=args[1][j],y=args[1][j+1];points.push([matrix[0]*x+matrix[2]*y+matrix[4],matrix[1]*x+matrix[3]*y+matrix[5]]);}
      if(!points.length)continue;
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
      if(w>0&&h>0&&w<10&&h<10)path={x,y,w,h,cx:x+w/2,cy:y+h/2,curves};
    } else if (fills.has(op)) {
      if(path){
        const white=color.every(v=>v>=250),black=color.every(v=>v<=5),gray=color.every(v=>Math.abs(v-128)<=3);
        const round=Math.abs(path.w-path.h)<0.15;
        if(path.curves===4&&round&&white&&path.w>=3.5&&path.w<=7.5)circles.push(path);
        if(path.curves===4&&round&&black&&path.w>=1&&path.w<=3)dots.push(path);
        if(path.curves===2&&gray&&path.w>=4&&path.h>=4)edges.push(path);
      }
      path=null;
    } else if ([ops.stroke,ops.closeStroke,ops.endPath,ops.clip,ops.eoClip].includes(op)) path=null;
  }
  // A plain dot is not an answer marker. Require the export's white circular
  // control and its grey border at the same position before reading its state.
  return circles.filter(circle=>edges.some(edge=>Math.abs(edge.cx-circle.cx)<1.5&&Math.abs(edge.cy-circle.cy)<1.5)).map(circle=>({
    str:dots.some(dot=>Math.abs(dot.cx-circle.cx)<0.4&&Math.abs(dot.cy-circle.cy)<0.4)?'√':'•',
    width:1,height:8,transform:[1,0,0,8,circle.x,circle.cy-3]
  }));
}
async function _pdfImageMarkers(page, operators) {
  const list = operators || await page.getOperatorList(), ops = pdfjsLib.OPS;
  const images = [], stack = [];
  let matrix = [1, 0, 0, 1, 0, 0];
  const multiply = (a, b) => [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];
  function add(m) {
    const height = Math.max(Math.abs(m[1]) + Math.abs(m[3]), 1);
    images.push({ str: UNECTestBank.IMAGE, width: 1, height: 8, transform: [1,0,0,8,m[4], Math.max(m[5], m[5]+m[3]) - Math.min(6,height/2)] });
  }
  for (let i = 0; i < list.fnArray.length; i++) {
    const op = list.fnArray[i], args = list.argsArray[i];
    if (op === ops.save || op === ops.paintFormXObjectBegin) {
      stack.push([...matrix]);
      if (op === ops.paintFormXObjectBegin && args[0]) matrix = multiply(matrix, args[0]);
    }
    else if (op === ops.restore || op === ops.paintFormXObjectEnd) matrix = stack.pop() || [1,0,0,1,0,0];
    else if (op === ops.transform) matrix = multiply(matrix, args);
    else if ([ops.paintImageXObject, ops.paintInlineImageXObject, ops.paintJpegXObject, ops.paintImageMaskXObject].includes(op)) add(matrix);
    else if (op === ops.paintInlineImageXObjectGroup) {
      for (const item of args[1]) add(multiply(matrix, item.transform));
    }
    else if (op === ops.paintImageXObjectRepeat) {
      const [, sx, sy, positions] = args;
      for (let j = 0; j < positions.length; j += 2) add(multiply(matrix, [sx,0,0,sy,positions[j],positions[j+1]]));
    }
  }
  return images;
}
function parseQuestionsFromText(text) { return UNECTestBank.parse(text).questions; }
class PDFParser {
  async parse(buffer, onProgress) {
    return parseQuestionsFromText(await extractPdfTextFromBuffer(buffer, onProgress)).map(q => ({
      number: q.number, text: q.question,
      options: Object.fromEntries(q.options.map((opt, i) => ['ABCDEFGHIJ'[i], opt])),
      correct: 'ABCDEFGHIJ'[q.answer]
    }));
  }
}

(function () {
  'use strict';
  const MAX_AGE = 7 * 86400000;
  const memory = new Map(), pending = new Map(), subjects = new Map();
  // Keep recent alternate PDFs hot without retaining every bank opened
  // this session. IndexedDB and active subject pools remain independent.
  const MAX_RECENT_FILES = 4;
  function remember(key, entry) {
    memory.delete(key);
    memory.set(key, entry);
    if (memory.size > MAX_RECENT_FILES) memory.delete(memory.keys().next().value);
  }
  const queue = [];
  let active = 0;
  function limited(work) {
    return new Promise((resolve, reject) => { queue.push({ work, resolve, reject }); drain(); });
  }
  function drain() {
    while (active < 2 && queue.length) {
      const job = queue.pop(); active++;
      Promise.resolve().then(job.work).then(job.resolve, job.reject).finally(() => { active--; drain(); });
    }
  }
  let dbPromise;
  function database() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(resolve => {
      if (!window.indexedDB) { resolve(null); return; }
      let request;
      try { request = indexedDB.open('unec-test-pdfs', 1); } catch (_) { resolve(null); return; }
      const timer = setTimeout(() => resolve(null), 2000);
      request.onupgradeneeded = () => request.result.createObjectStore('questions');
      request.onsuccess = () => { clearTimeout(timer); resolve(request.result); };
      request.onerror = request.onblocked = () => { clearTimeout(timer); resolve(null); };
    });
    return dbPromise;
  }
  async function stored(key, value) {
    const db = await database(); if (!db) return null;
    return new Promise(resolve => {
      try {
        const tx = db.transaction('questions', value ? 'readwrite' : 'readonly');
        const store = tx.objectStore('questions');
        const request = value ? store.put(value, key) : store.get(key);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      } catch (_) { resolve(null); }
    });
  }
  const cacheKey = source => UNECTestBank.VERSION + '|' + source.url + '|' + source.addedAt;
  async function file(source, refresh) {
    const key = cacheKey(source);
    if (pending.has(key)) return pending.get(key);
    const promise = (async () => {
      if (!refresh) {
        const hit = memory.get(key) || await stored(key);
        if (hit && Date.now() - hit.time < MAX_AGE && Array.isArray(hit.questions) && hit.questions.every(q => q.question && Array.isArray(q.options) && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length)) { remember(key, hit); return { ...hit, source, cached: true }; }
      }
      return limited(async () => { try {
        const result = UNECTestBank.parse(await extractPdfText(source.url, { markImages: true }));
        const entry = { ...result, time: Date.now() };
        remember(key, entry); await stored(key, entry);
        return { ...entry, source, cached: false };
      } catch (error) {
        console.warn('[tests] PDF could not be read:', source.file, error.message);
        return { source, questions: [], error: true, stats: { rejected: 0 } };
      } });
    })();
    pending.set(key, promise);
    try { return await promise; } finally { pending.delete(key); }
  }
  function init() {
    window.TEST_CATALOG = UNECTestBank.catalog(typeof data === 'undefined' ? {} : data, typeof BASE === 'undefined' ? '' : BASE);
    for (const name of Object.keys(TEST_CATALOG)) if (!QUESTION_BANK[name]) QUESTION_BANK[name] = [];
    renderTestSubjects();
  }
  async function load(name, { sourceUrl, refresh = false, onProgress = () => {} } = {}) {
    const cachedPrivate=subjects.get(name);
    if(cachedPrivate?.private)return cachedPrivate.result;
    const sources = window.TEST_CATALOG?.[name] || [];
    const source = sourceUrl ? sources.find(s => s.url === sourceUrl) : sources[0];
    if (!source) throw new Error('invalid_test_source');
    const previous = subjects.get(name);
    if (previous?.sourceUrl === source.url && previous.pending) return previous.pending;
    if (!refresh && previous?.sourceUrl === source.url && previous.result && !previous.result.failed && Date.now() - previous.time < MAX_AGE) {
      QUESTION_BANK[name] = previous.result.questions;
      return previous.result;
    }
    QUESTION_BANK[name] = [];
    const work = (async () => {
      const files = [await file(source, refresh)];
      onProgress(1, 1);
      const result = { ...UNECTestBank.merge(files), files,
        failed: files.filter(f => f.error).length,
        rejected: files.reduce((sum, f) => sum + (f.stats?.rejected || 0), 0) };
      // A slow response from a previously selected PDF must not replace the current pool.
      if (subjects.get(name)?.pending === work) {
        QUESTION_BANK[name] = result.questions;
        subjects.set(name, { sourceUrl: source.url, result, time: Date.now() });
      }
      return result;
    })();
    subjects.set(name, { sourceUrl: source.url, pending: work });
    try { return await work; } finally { if (subjects.get(name)?.pending === work) subjects.delete(name); }
  }
  function installPrivate(source,questions){
    init();const name=(typeof lang!=='undefined'&&lang==='en'?'My PDF: ':'Şəxsi PDF: ')+source.file;
    const origin={...source,url:source.id,subject:name};
    const result={questions,files:[{source:origin,questions}],failed:0,rejected:0,conflicts:0};
    TEST_CATALOG[name]=[origin];QUESTION_BANK[name]=questions;subjects.set(name,{private:true,sourceUrl:source.id,result,time:Date.now()});return name;
  }
  function clearPrivate(){for(const[name,row]of subjects)if(row.private){subjects.delete(name);delete QUESTION_BANK[name];if(window.TEST_CATALOG)delete TEST_CATALOG[name];}renderTestSubjects();}
  async function reviewQuestion(source, number, page, matches) {
    if (!source?.url.startsWith("https://") || !window.TEST_CATALOG?.[source.subject]?.includes(source)) return null;
    const result = await file(source, false);
    return result.questions.find(q => q.number === number && q.page === page && matches(q));
  }
  window.UNECTests = { init, load, reviewQuestion, installPrivate, clearPrivate, status: name => subjects.get(name), sources: name => window.TEST_CATALOG?.[name] || [] };
})();

// Compatibility for the console; the production catalogue comes only from pdfs.js.
async function autoLoadAllSubjects() { UNECTests.init(); }
window.testParse = async url => UNECTestBank.parse(await extractPdfText(url, { markImages: true }));
