// Server-owned PDF extraction. Browser-supplied questions/references are never trusted.
import { readFileSync } from 'node:fs';
import bank from './test-bank.cjs';
import crypto from 'node:crypto';
import { setImmediate as yieldToEventLoop } from 'node:timers/promises';
export const REFERENCE_MAX = 6500;
const normalize = s => String(s || '').normalize('NFC').replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim();
const numbered = s => /^\s*\*?(?:Sual\s*)?(\d{1,4})[.)](?!\d)\s*(.+)$/iu.exec(s);
const directive = /(?:izah edin|əsaslandırın|açıqlayın|fərqləndirin|sadalayın|hesablayın|nədir|hansıdır|\?|\(\d+\s*bal\))/iu;
const answer = /^(?:cavab|answer)\s*:/iu;
const leader = /(?:\.\s*){4,}/;

function wasmHeadings(lines, matches, wasm) {
  const ptr = wasm.prepare_headings(lines.length);
  if (!ptr) return null;
  // Mirrors Line in headings.rs. Keep PDF text and font names in JS.
  const input = new Float64Array(wasm.memory.buffer, ptr, lines.length * 5);
  const styles = new Map();
  let offset = 0, lastNumber = -Infinity;
  for (let i = 0; i < lines.length; i++) {
    const {size, font, text, page} = lines[i], match = matches[i];
    if (!Number.isFinite(size) || !Number.isInteger(page) || page < 1 || page > 250) return null;
    let style = 0, flags = text.length > 60 ? 1 : 0;
    if (match) {
      lastNumber = i;
      const key = font + ':' + size;
      if (!styles.has(key)) styles.set(key, styles.size + 1);
      style = styles.get(key);
      if (leader.test(text)) flags |= 2;
      else if (directive.test(match[2])) flags |= 4;
    } else if (i - lastNumber <= 4 && answer.test(text)) flags |= 8;
    input[offset++] = size;
    input[offset++] = style;
    input[offset++] = match ? Number(match[1]) : 0;
    input[offset++] = page;
    input[offset++] = flags;
  }
  const result = wasm.select_headings();
  if (!result) return null;
  const mask = new Uint8Array(wasm.memory.buffer, result, lines.length);
  const starts = [];
  for (let i = 0; i < mask.length; i++) if (mask[i]) starts.push(i);
  return starts;
}

function jsHeadings(lines, matches) {
  const sizes = lines.filter(l => l.text.length > 60).map(l => l.size).sort((a,b) => a-b);
  const bodySize = sizes[Math.floor(sizes.length / 2)] || 11;
  const styles = new Map();
  for (let i = 0; i < lines.length; i++) {
    if (!matches[i]) continue;
    const line = lines[i], key = line.font + ':' + line.size;
    if (!styles.has(key)) styles.set(key, {nums: new Set(), pages: new Set(), size: line.size});
    const group = styles.get(key);
    group.nums.add(Number(matches[i][1]));
    group.pages.add(line.page);
  }
  let primary, best = -Infinity;
  for (const [key, group] of styles) {
    const score = 2 * (group.nums.size + group.pages.size) + group.size;
    if (group.nums.size >= 3 && score > best) {
      primary = key;
      best = score;
    }
  }
  const starts = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], match = matches[i];
    if (!match || leader.test(line.text)) continue;
    let answerSoon = false;
    for (let j = i + 1; j < Math.min(i + 5, lines.length) && !matches[j]; j++) {
      if (answer.test(lines[j].text)) { answerSoon = true; break; }
    }
    if (line.font + ':' + line.size === primary || line.size >= Math.max(12, bodySize * 1.25) ||
        answerSoon || directive.test(match[2])) starts.push(i);
  }
  return starts;
}

// Stop at the acceptance threshold instead of allocating every letter of a long answer.
function enoughLetters(text) {
  const letter = /\p{L}/gu;
  for (let i = 0; i < 80; i++) if (!letter.test(text)) return false;
  return true;
}

export function writtenQuestions(lines, wasm = writtenLayout(), mixed = false) {
  const visible = lines.filter(l => l.text && !l.toc && !/^(?:\d+(?:\s*\/\s*\d+)?|Mövzu\s*\d+\s*\/\s*Sual\s*\d+.*)$/iu.test(l.text));
  const matches = visible.map(line => numbered(line.text));
  let starts;
  if (wasm) {
    try { starts = wasmHeadings(visible, matches, wasm); } catch { /* Fall back on a WASM trap. */ }
  }
  starts ??= jsHeadings(visible, matches);
  const questions=[], seen=new Set();let skipped=0;
  for(let n=0;n<starts.length;n++) {
    const start=starts[n], end=starts[n+1]??visible.length, first=visible[start], match=matches[start];
    if(mixed && bank.hasChoices(visible.slice(start+1,end).map(line=>line.text))){skipped++;continue;}
    let title=match[2], cursor=start+1;
    while(cursor<end && visible[cursor].size>=first.size*.95 && visible[cursor].font===first.font && !answer.test(visible[cursor].text) && title.length<500)title+=' '+visible[cursor++].text;
    const reference=normalize(visible.slice(cursor,end).map(l=>l.text).join('\n').replace(answer,''));
    title=normalize(title);
    if(title.length<5 || title.length>600 || reference.length<140 || reference.length>REFERENCE_MAX || !enoughLetters(reference) || /(?:qrafiki|şəkli|sxemi)\s*(?:çəkin|qurun)/iu.test(title)){skipped++;continue;}
    const key=title.toLocaleLowerCase('az');if(seen.has(key))continue;seen.add(key);
    questions.push({id:crypto.createHash('sha256').update(title+'\n'+reference).digest('hex').slice(0,24),number:Number(match[1]),title,reference,page:first.page});
  }
  return {questions,detected:starts.length,skipped};
}

// Only numeric line metadata and geometry enter WASM. Read the local bundle once per Node
// process and finish each page synchronously before reusing its buffers.
let layoutModule;
function writtenLayout() {
  if (layoutModule === undefined) {
    try {
      const bytes = readFileSync(new URL('./pdf-layout.wasm', import.meta.url));
      layoutModule = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
    } catch { layoutModule = null; }
  }
  return layoutModule;
}

function writtenOrder(items, wasm, width = 0) {
  const ptr = wasm.prepare(items.length);
  if (!ptr) return null;
  const input = new Float64Array(wasm.memory.buffer, ptr, items.length * 5);
  let i = 0;
  for (const item of items) {
    const t = item.transform;
    if (!Number.isFinite(t[4]) || !Number.isFinite(t[5])) return null;
    input[i++] = t[4];
    input[i++] = t[5];
    input[i++] = item.width;
    input[i++] = Math.abs(t[3]) || item.height || 10;
    input[i++] = item.str.length;
  }
  if (width) return wasm.quiz_gutter(width);
  const offset = wasm.layout_written();
  return new Uint32Array(wasm.memory.buffer, offset, items.length);
}

export function writtenPageLines(items, page, wasm = writtenLayout()) {
  const lines = [];
  let text = '', dominant;
  function append(item, newLine, space) {
    if (newLine && dominant) {
      lines.push({text:normalize(text), page, size:Math.round(Math.abs(dominant.transform[3])*10)/10, font:dominant.fontName});
      text = '';
      dominant = null;
    }
    if (!item) return;
    if (space && !/\s$/.test(text) && !/^\s/.test(item.str)) text += ' ';
    text += item.str;
    if (!dominant || item.str.length > dominant.str.length) dominant = item;
  }

  let order;
  if (wasm) {
    try { order = writtenOrder(items, wasm); } catch { /* Preserve JS extraction on a WASM trap. */ }
  }
  if (order) {
    for (const code of order) append(items[code >>> 2], code & 2, code & 1);
  } else {
    const sorted = items.slice().sort((a,b) => b.transform[5]-a.transform[5] || a.transform[4]-b.transform[4]);
    const grouped = [];
    for (const item of sorted) {
      const y = item.transform[5], h = Math.abs(item.transform[3]) || item.height || 10;
      let line = grouped.at(-1);
      if (!line || Math.abs(line.y-y) > Math.max(2,h*.4)) {
        line = {y, items:[]};
        grouped.push(line);
      }
      line.items.push(item);
    }
    for (const line of grouped) {
      let prev;
      for (const item of line.items.sort((a,b) => a.transform[4]-b.transform[4])) {
        append(item, !prev, prev && item.transform[4] - (prev.transform[4]+prev.width) > 1);
        prev = item;
      }
    }
  }
  append(null, true);
  return lines;
}

// UNEC exports use the entire page. Only discard centered page counters.
export function privatePageItems(items,page,width){
  const counter=new RegExp('^'+page+'(?:\\s*/\\s*\\d+)?$');
  const visible=items.filter(i=>i.str?.trim() && !(i.transform[5]<35 &&
    Math.abs(i.transform[4]-width/2)<35 && counter.test(i.str.trim())));
  return visible.map((item,i)=>{
    // A bullet may be vertically centered between two lines of a wrapped option.
    const next=visible[i+1];
    if(!next || !/^[•∙·●◦‣▪◾■◆✓✔√☑\uf0b7\uf0fc]$/u.test(item.str.trim()))return item;
    const dx=next.transform[4]-item.transform[4],dy=next.transform[5]-item.transform[5];
    const height=next.height||Math.abs(next.transform[3])||10;
    if(dx<=0||dx>4*height||dy<=0||dy>height)return item;
    const transform=item.transform.slice();
    transform[5]=next.transform[5];
    return {...item,transform};
  });
}

function jsGutter(items, width) {
  let edge = width * .38, best = width * .02, split = 0;
  for (const item of items.slice().sort((a,b)=>a.transform[4]-b.transform[4])) {
    const x = item.transform[4], right = Math.min(x, width * .62);
    if (right - edge > best) {
      best = right - edge;
      split = (right + edge) / 2;
    }
    edge = Math.max(edge, x + Math.max(0, item.width));
    if (edge >= width * .62) break;
  }
  return split;
}

export function privatePageLines(items, page, width, wasm = writtenLayout()) {
  const single = () => writtenPageLines(items, page, wasm);
  if (!(width > 0) || items.length < 6 ||
      !items.some(i => i.transform[4] >= width * .38)) return single();
  let split;
  if (wasm?.quiz_gutter) {
    try { split = writtenOrder(items, wasm, width); } catch { /* JS fallback below */ }
  }
  split ??= jsGutter(items, width);
  if (!split) return single();
  const sides = [[], []];
  for (const item of items) sides[Number(item.transform[4] >= split)].push(item);
  const columns = sides.map(side => writtenPageLines(side, page, wasm));
  // A wide gap alone can be a table or an indented written answer.
  if (!columns.every(lines => lines.some(l => numbered(l.text)) &&
      bank.hasChoices(lines.map(l => l.text)))) return single();
  return columns.flat();
}

export async function parseWrittenPdf(bytes, {includeText=false}={}) {
  const {getDocumentProxy,getResolvedPDFJS}=await import('unpdf');
  const ops=includeText?(await getResolvedPDFJS()).OPS:null;
  const pdf=await getDocumentProxy(new Uint8Array(bytes),{isEvalSupported:false,maxImageSize:16_777_216});
  const lines=[], textPages=[], deadline=Date.now()+25000;
  try {
    if(pdf.numPages>250)throw new Error('source_too_large');
    for(let n=1;n<=pdf.numPages;n++) {
      if(Date.now()>deadline)throw new Error('source_timeout');
      const page=await pdf.getPage(n), viewport=page.getViewport({scale:1}), content=await page.getTextContent();
      const items=includeText?privatePageItems(content.items,n,viewport.width):content.items.filter(i=>i.str?.trim()&&i.transform[5]>40&&i.transform[5]<viewport.height-18);
      const pageLines = includeText ? privatePageLines(items,n,viewport.width) : writtenPageLines(items,n);
      const toc=pageLines.some(l=>/^(?:mündəricat|sual xəritəsi|contents|table of contents)/iu.test(l.text)) || pageLines.filter(l=>/(?:\.\s*){6,}/.test(l.text)).length>=3;
      for (const line of pageLines) { line.toc = toc; lines.push(line); }
      if(includeText){
        const operators=await page.getOperatorList();
        const images=operators.fnArray.some(op=>[ops.paintImageXObject,ops.paintInlineImageXObject,ops.paintImageMaskXObject,ops.paintImageXObjectRepeat,ops.paintInlineImageXObjectGroup].includes(op));
        textPages.push(images?'[UNEC_PDF_IMAGE]':pageLines.map(l=>l.text).join('\n'));
      }
      page.cleanup();
      if (n % 5 === 0) await yieldToEventLoop();
    }
    return {...writtenQuestions(lines,undefined,includeText),...(includeText?{text:textPages.join('\n\f\n')}:{}),pages:pdf.numPages,sha:crypto.createHash('sha256').update(bytes).digest('hex')};
  } finally {await pdf.loadingTask.destroy();}
}
export async function downloadPublicPdf(source) {
    const response=await fetch(source.url,{signal:AbortSignal.timeout(15000),redirect:'error',headers:{Accept:'application/pdf'}});
    if(!response.ok)throw new Error('source_unavailable');
    if(Number(response.headers.get('content-length'))>20*1024*1024)throw new Error('source_too_large');
    const reader=response.body.getReader(),chunks=[];let size=0;
    while(true){const{done,value}=await reader.read();if(done)break;size+=value.length;if(size>20*1024*1024){await reader.cancel();throw new Error('source_too_large');}chunks.push(value);}
    const bytes=Buffer.concat(chunks);
    if(!bytes.subarray(0,5).equals(Buffer.from('%PDF-')))throw new Error('source_unavailable');
    return bytes;
}
const cache=new Map();
export async function loadWrittenPool(source) {
  const key=source.url+'|'+source.addedAt;
  const hit=cache.get(key);if(hit&&Date.now()-hit.time<3600000)return hit.work;
  const work=(async()=>{
    const bytes = await downloadPublicPdf(source);
    return parseWrittenPdf(bytes);
  })();
  cache.set(key,{time:Date.now(),work});while(cache.size>8)cache.delete(cache.keys().next().value);
  try{return await work;}catch(e){cache.delete(key);throw e;}
}
