import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { loadCompass } from '../tools/compass-build.mjs';

test('mobile catalog matches the published materials, plans and Compass sources', () => {
  const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const catalog = JSON.parse(read('data/mobile-catalog.json'));
  const source = { window: { addEventListener() {} } };
  vm.createContext(source);
  vm.runInContext(read('pdfs.js') + '\nthis.result = { data, extrasData, BASE, EXTRAS_BASE, PDF_TYPES };', source);
  vm.runInContext(read('scripts/curriculum-source.js'), source);
  vm.runInContext(read('data/curriculum-pdf.js'), source);
  assert.equal(Object.keys(catalog.curriculum.CURRICULUM_DATA).length, Object.keys(JSON.parse(read('data/curriculum-pdf.json')).plans).length);
  vm.runInContext(read('scripts/curriculum.js') + '\nthis.plans = { CURRICULUM_DATA, CURRICULUM_CODES };', source);
  vm.runInContext(read('data/material-identities.js') + '\nthis.identities = MATERIAL_IDENTITIES;', source);
  assert.equal(catalog.version, 1);
  for (const key of ['data', 'extrasData', 'BASE', 'EXTRAS_BASE', 'PDF_TYPES']) {
    assert.deepEqual(catalog.materials[key], JSON.parse(JSON.stringify(source.result[key])));
  }
  assert.deepEqual(catalog.materials.MATERIAL_IDENTITIES, JSON.parse(JSON.stringify(source.identities)));
  assert.deepEqual(catalog.curriculum, JSON.parse(JSON.stringify(source.plans)));
  assert.deepEqual(catalog.compass, loadCompass(new URL('..', import.meta.url).pathname));
});

test('startup uses only prebuilt plans and preserves the complete mobile curriculum', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(html, /src="scripts\/curriculum-ready\.js/);
  assert.doesNotMatch(html, /src="(?:data\/curriculum-pdf|scripts\/curriculum(?:-source)?)\.js/);
  const source = fs.readFileSync('scripts/curriculum-ready.js', 'utf8');
  const result = vm.runInNewContext(source + '\nJSON.stringify({CURRICULUM_DATA,CURRICULUM_CODES})',
    {window:{addEventListener(){}}});
  assert.deepEqual(JSON.parse(result), JSON.parse(fs.readFileSync('data/mobile-catalog.json')).curriculum);
});
