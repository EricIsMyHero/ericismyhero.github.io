const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const B = require('../scripts/test-bank.js');
const review = JSON.parse(fs.readFileSync('data/material-metadata-review.json'));
function load(detailBox = null) {
  const c = { UNECLearning: require('../scripts/learning.js'), window: { addEventListener() {} }, document: { addEventListener() {} }, getFavorites:()=>[] };
  c.window.UNEC = { $:selector=>selector === '#view-material' ? detailBox : null,$$:()=>[],esc:String,ic:()=>'',enc:encodeURIComponent,tr:s=>s,normAz:String };
  vm.createContext(c);
  for (const file of ['pdfs.js','data/material-identities.js','data/curriculum-pdf.js','scripts/curriculum-source.js','scripts/curriculum.js','scripts/ui.js','scripts/app-materials.js']) vm.runInContext(fs.readFileSync(file,'utf8'),c);
  vm.runInContext('this.catalog=data.Materiallar.subjects;this.identities=MATERIAL_IDENTITIES;this.plans=CURRICULUM_CODES;this.tests=UNECTestBank.catalog(data,BASE)',Object.assign(c,{UNECTestBank:B}));
  return c;
}
test('completed subject codes have a unique curriculum match or an explicit original PDF header', () => {
  const c=load();
  assert(review.assignments.length>=13);
  for(const row of review.assignments){
    assert.equal(c.catalog[row.subject].code,row.code,row.subject);
    if(row.evidence==='pdf-header') {
      assert(row.pdfHeaders.some(pdf=>pdf.header.includes(row.code)),row.subject);
      continue;
    }
    const matches=[];
    for(const plan of Object.values(c.plans)) for(const group of ['general','major','practice','generalElectives','majorElectives']) for(const item of plan[group]||[]) for(const option of item.subjects||[item]) if(c.canonSubjectName(option.name)===c.canonSubjectName(row.subject)) matches.push(option.code);
    if(row.pdfHeaders.length) assert(matches.includes(row.code),row.subject);
    else assert.deepEqual([...new Set(matches)],[row.code],row.subject);
  }
});
test('corrected metadata reaches cards and aliases without changing legacy rating identities', () => {
  const c=load(),U=c.window.UNEC;
  const m=U.getIndex().find(m=>m.file==='idareetme1.pdf');
  assert.equal(m.code,'00382');
  assert(m.aliases.every(a=>a.code==='00382'));
  for(const row of review.assignments) for(const file of row.files) for(const old of c.identities['pdf/'+file]||[]){
    const resolved=U.resolveEntry({course:old.course,subject:old.subject,file});
    assert.equal(resolved.course,old.course);assert.equal(resolved.subject,old.subject);
    assert.equal(resolved.code,row.code,file);
  }
});
test('closed-answer PDFs are classified consistently by the library and practice sources', async () => {
  const c=load(),U=c.window.UNEC;
  const {CLOSED_SOURCES}=await import('../ai-vercel/lib/closed-sources.js');
  const {WRITTEN_SOURCES}=await import('../ai-vercel/lib/written-sources.js');
  for(const row of review.formatCorrections){
    assert.equal(U.getIndex().find(m=>m.file===row.file).format,'test');
    const source=c.tests[row.subject].find(p=>p.file===row.file);assert(source,row.file);
    assert(CLOSED_SOURCES.includes(source.url));assert(!WRITTEN_SOURCES.some(p=>p.file===row.file));
  }
});
test('ambiguous or different-course codes are not silently assigned by similar titles', () => {
  const c=load();
  assert.equal(c.catalog['Maliyyə risklərinin idarə edilməsi'].code,undefined);
  assert.deepEqual(Array.from(c.catalog['Maliyyə risklərinin idarə edilməsi'].codes),['00528','00966']);
  assert.equal(c.catalog['Mühəndis qrafikası'].code,'00032');
  assert.equal(c.catalog['Tətbiqi riyaziyyat'].code,'00892');
  assert.equal(c.catalog['Tətbiqi riyaziyyat'].pdfs.find(p=>p.file==='tetbiqiriyaziyyatkollek25-26.pdf').code,'00891');
  for(const row of review.unplacedSubjects) if(row.code) for(const plan of Object.values(c.plans)) for(const group of ['general','major','practice','generalElectives','majorElectives']) for(const item of plan[group]||[]) for(const option of item.subjects||[item]) assert.notEqual(option.code,row.code,row.subject);
});
test('multiple verified curriculum codes remain searchable without inventing a single PDF code', () => {
  const c=load(),U=c.window.UNEC,m=U.getIndex().find(m=>m.file==='mrie1.pdf');
  for(const row of review.multipleCodes){
    const subject=c.catalog[row.subject];
    assert.equal(subject.code,undefined);
    assert.deepEqual(Array.from(subject.codes),row.codes,row.subject);
    for(const reference of row.curriculumReferences){
      assert(c.subjectMatchesMajor(row.subject,subject,reference.major,Math.ceil(reference.semester/2)));
      assert(c.materialSubjectSemesters(row.subject,subject,reference.major).includes(reference.semester));
    }
    for(const pdf of subject.pdfs){
      const material=U.getIndex().find(m=>m.file===pdf.file);
      assert.equal(material.code,'');
      assert(row.codes.every(code=>material.search.includes(code)),pdf.file);
    }
  }
  assert.equal(m.code,'');assert.deepEqual(Array.from(m.codes),['00528','00966']);
  assert(m.search.includes('00528')&&m.search.includes('00966'));
  assert(c.subjectMatchesMajor('Maliyyə risklərinin idarə edilməsi',c.catalog['Maliyyə risklərinin idarə edilməsi'],'finance',2));
  assert(c.subjectMatchesMajor('Maliyyə risklərinin idarə edilməsi',c.catalog['Maliyyə risklərinin idarə edilməsi'],'tourism',3));
  assert.deepEqual(Array.from(c.materialSubjectSemesters('Maliyyə risklərinin idarə edilməsi',c.catalog['Maliyyə risklərinin idarə edilməsi'],'finance')),[4]);
  assert.deepEqual(Array.from(c.materialSubjectSemesters('Maliyyə risklərinin idarə edilməsi',c.catalog['Maliyyə risklərinin idarə edilməsi'],'tourism')),[5]);
});

test('summary goes straight to the cards, and the favorite follows Download for files and extras', () => {
  const detail = {};
  const c = load(detail);
  Object.assign(c, {
    t: key => key, goTo() {}, requestAnimationFrame() {}, getSelectedMajor: () => 'all',
    getTypeBadgeHTML: () => '', getPdfTypeBadgeHTML: () => ''
  });
  const U = c.window.UNEC;
  for (const file of ['iktQ26.pdf', 'adiaktest1.pdf', 'mrie1.pdf']) {
    const item = U.getIndex().find(m => m.file === file);
    U.showCoursesRoute({ view:'material', subject:item.subject, file, extra:item.kind === 'extra' });
    const html = detail.innerHTML.split('<aside')[0];
    assert.match(html, /<h3>mdShortInfo<\/h3>\s*<dl class="md-facts"/);
    assert.doesNotMatch(html.split('class="md-actions')[0], /class="fav-btn/);
    assert.match(html, /data-action="download"[^>]*>.*?<\/button>\s*<button [^>]*class="fav-btn/);
    if (file === 'iktQ26.pdf') {
      assert.match(html, /<dt>mdCourse<\/dt><dd>currYear1<\/dd>/);
      assert.match(html, /<dt>mdSemester<\/dt><dd>semFall<\/dd>/);
    }
    if (file === 'mrie1.pdf') assert.match(html, /00528 · 00966/);
  }
});

test('semester lookups reuse each plan and prefer exact names over shared codes per major', () => {
  const c = load();
  vm.runInContext(`
    CURRICULUM_DATA.testOne = {semester1:[{name:'Dil A1',code:'same'}],semester2:[{name:'Dil A2',code:'same'}]};
    CURRICULUM_DATA.testTwo = {semester4:[{name:'Digər dil',codes:['same']}]};
    CURRICULUM_CODES.testTwo = {majorElectives:[{semester:5, subjects:[{name:'Başqa dil',codes:['second']}]}]};
  `, c);
  const subject = {code:'same',pdfs:[{code:'second'}]};
  const terms = major => Array.from(c.materialSubjectSemesters('Dil A1', subject, major));
  assert.deepEqual(terms('testOne'), [1]);
  assert.deepEqual(terms('testTwo'), [4,5]);
  assert.deepEqual(terms('all'), [1,4,5]);
  const canon = c.canonSubjectName;
  const names = [];
  c.canonSubjectName = name => { names.push(name); return canon(name); };
  assert.deepEqual(terms('all'), [1,4,5]);
  assert(names.every(name => name === 'Dil A1'), 'cached plans should not be normalized again');
});
