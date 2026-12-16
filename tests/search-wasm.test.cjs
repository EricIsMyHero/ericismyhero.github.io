const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function site(fetch = async url => new Response(fs.readFileSync('.' + url))) {
  const c = vm.createContext({history:{},document:{addEventListener(){}}, addEventListener(){}, fetch,
    getSubjectCode:s=>s.code||'', getFavorites:()=>[], URL, URLSearchParams});
  c.window = c;
  for (const file of ['pdfs.js','data/material-identities.js','data/compass-catalog.js','scripts/app-core.js',
                      'scripts/search-index.js','scripts/app-materials.js','scripts/compass.js']) {
    vm.runInContext(fs.readFileSync(file,'utf8'),c);
  }
  return c;
}

test('candidate index preserves UTF-16 substrings, ordering, short tokens and exact matching across bit boundaries', async () => {
  const {UNEC:U} = site();
  assert.equal(typeof U.createSearchIndex,'function');
  const rows = Array.from({length:167}, (_,i) => i%31===0 ? 'abc bcd 00966' : 'Müəllim 😀 00528');
  const index = U.createSearchIndex(rows, U.normAz);
  assert.equal(await index.ready,true);
  for (const terms of [['muellim','005'],['abcd'],['bcd','009'],['😀'],['im','😀','0'],['a'],[],['x'.repeat(10000)]]) {
    const expected = rows.filter(row=>terms.every(term=>U.normAz(row).includes(term)));
    assert.deepEqual(Array.from(index.find(terms)),expected);
  }
});

test('materials and Compass share a module but keep independent results and filters', async () => {
  let requests=0;
  const {UNEC:U} = site(async url=>{requests++;return new Response(fs.readFileSync('.'+url));});
  const ready = [], create = U.createSearchIndex;
  U.createSearchIndex = (...args) => {
    const index = create(...args);
    ready.push(index.ready);
    return index;
  };
  assert.equal(typeof U.filterMaterials, 'function');
  const ids = () => Array.from(U.filterMaterials(), row=>row.file);
  U.matState.q='İKT Q26';
  const expected = ids();
  assert.ok(expected.includes('iktQ26.pdf'));
  const compass = () => Array.from(U.searchCompass('herbi mohlet'),a=>a.id);
  const matches = compass();
  assert.ok(matches.includes('tehsil-ve-herbi-mohlet'));
  assert.deepEqual(await Promise.all(ready), [true,true]);
  assert.equal(requests,1);
  assert.deepEqual(ids(),expected);
  U.matState.format.add('yazili');
  assert.ok(!ids().includes('iktQ26.pdf'));
  assert.deepEqual(compass(),matches);
});

test('unavailable WASM leaves exact JS search working and normalized text is reused', async () => {
  const {UNEC:U} = site(async ()=>{throw new Error('offline');});
  assert.equal(typeof U.createSearchIndex,'function');
  let calls=0;
  const index = U.createSearchIndex(['Ödəniş','Təqaüd'],v=>{calls++;return U.normAz(v);});
  assert.equal(await index.ready,false);
  assert.deepEqual(Array.from(index.find(['odenis'])),['Ödəniş']);
  assert.deepEqual(Array.from(index.find(['teqaud'])),['Təqaüd']);
  assert.equal(calls,2);
});
