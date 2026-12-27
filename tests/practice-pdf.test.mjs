import test from 'node:test';import assert from 'node:assert/strict';
import {practicePdfAction,privatePdfPath,PDF_MAX}from '../ai-vercel/lib/practice-pdf.js';
import {writtenAction}from '../ai-vercel/lib/written-exams.js';
import {usagePath}from '../ai-vercel/lib/ai.js';
function fixture(){
 let version=0,now=Date.parse('2026-11-14T12:00:00Z'),parses=0;const docs=new Map();
 const db={get:async p=>structuredClone(docs.get(p)),create:async(c,id,data)=>{const p=c+'/'+id;if(docs.has(p))throw Object.assign(new Error(),{code:'exists'});docs.set(p,{data:structuredClone(data),updateTime:String(++version)});},patch:async(p,data,o)=>{const doc=docs.get(p);if(o.ifUpdateTime!==doc?.updateTime)throw Object.assign(new Error(),{code:'conflict'});docs.set(p,{data:{...doc.data,...structuredClone(data)},updateTime:String(++version)});}};
 const questions=Array.from({length:6},(_,i)=>({id:'question'+i,number:i+1,page:i+1,title:'Explain this topic '+i,reference:('The reference describes the main facts about this topic in detail. ').repeat(8)}));
 const services={db,policy:async()=>({isPremium:false}),now:()=>now,parse:async()=>{parses++;return {questions,text:'1. Choose the correct option\nA) Wrong answer\nB) Correct answer ✓'};},grade:async q=>({score:9,feedback:'Accurate.',quote:q.reference.slice(0,60)})};
 const env={GROQ_API_KEY:'fixture'},body={file:'my-notes.pdf',requestId:'upload-request-00001',pdf:Buffer.from('%PDF-1.4 fixture bytes only').toString('base64')};
 const call=(action,b={},uid='alice')=>practicePdfAction({action:'practice-pdf-'+action,...b},uid,env,services);
 const written=(action,b={},uid='alice')=>writtenAction({action:'written-'+action,...b},uid,env,services);
 return {docs,db,services,env,body,call,written,questions,advance:n=>now+=n,setTime:t=>now=Date.parse(t),get parses(){return parses;}};
}
test('private imports require login, validate original PDF bytes and cannot accept a forged answer pool',async()=>{
 const f=fixture();assert.equal((await f.call('upload',f.body,'')).status,401);assert.equal((await f.call('upload',{...f.body,pdf:Buffer.from('not a PDF file').toString('base64'),questions:f.questions})).status,400);
 assert.equal((await f.call('upload',{...f.body,file:'../notes.pdf'})).status,400);
 assert.equal((await f.call('upload',{...f.body,pdf:'A'.repeat(Math.ceil(PDF_MAX/3)*4+4)})).status,413);assert.equal(f.parses,0);
});
test('one successful PDF per account per Baku day; retries do not consume a second slot',async()=>{
 const f=fixture(),r=await f.call('upload',f.body);assert.equal(r.status,200);assert.equal(r.json.source.mcq,1);assert.equal(r.json.source.written,6);
 assert(!JSON.stringify(r.json).includes('The reference'));assert.equal((await f.call('upload',f.body)).status,200);assert.equal(f.parses,1);
 const second=await f.call('upload',{...f.body,requestId:'second-upload-00001'});assert.equal(second.status,429);assert.equal(f.parses,1);
 const status=await f.call('status');assert.equal(status.json.usage.remaining,0);
 assert.equal((await f.call('upload',f.body,'bob')).status,200);
 f.setTime('2026-11-14T20:00:00Z');assert.equal((await f.call('status')).json.usage.remaining,1);assert.equal((await f.call('upload',{...f.body,requestId:'tomorrow-upload-001'})).status,200);
});
test('concurrent uploads cannot spend the daily slot twice or overwrite the winning source',async()=>{
 const f=fixture();const r=await Promise.all(Array.from({length:10},(_,i)=>f.call('upload',{...f.body,requestId:'concurrent-upload-'+i})));
 assert.equal(r.filter(r=>r.status===200).length,1);assert.equal(f.parses,1);assert.equal((await f.call('status')).json.usage.used,1);
});
test('a PDF with no usable questions does not consume the daily upload',async()=>{
 const f=fixture();f.services.parse=async()=>({questions:[],text:'a lecture with no questions'});
 assert.equal((await f.call('upload',f.body)).status,422);assert.equal((await f.call('status')).json.usage.used,0);
 f.services.parse=async()=>({questions:f.questions,text:''});assert.equal((await f.call('upload',f.body)).status,200);
});
test('private source access is owner-bound and resumes yesterday’s exam after midnight',async()=>{
 const f=fixture();const upload=await f.call('upload',f.body),id=upload.json.source.id;
 assert.equal((await f.call('get',{sourceId:id},'bob')).status,404);assert.equal((await f.call('get',{sourceId:id})).json.questions.length,1);
 const start=await f.written('start',{mode:'semester',sourceId:id,requestId:'private-exam-00001'});assert.equal(start.status,200);assert.equal(start.json.exam.questions.length,5);assert.equal(start.json.exam.source.private,true);assert(!JSON.stringify(start.json).includes('The reference'));
 f.setTime('2026-11-14T20:01:00Z');assert.equal((await f.call('get',{sourceId:id})).status,200);
 f.setTime('2026-11-15T20:01:00Z');assert.equal((await f.call('get',{sourceId:id})).status,410);
});
test('written imports are graded from the stored server reference and saved idempotently to Dashboard',async()=>{
 const f=fixture();const source=(await f.call('upload',f.body)).json.source;
 let exam=(await f.written('start',{mode:'midterm',sourceId:source.id,requestId:'graded-private-exam01'})).json.exam;
 const pointer={examId:exam.id,day:exam.day};await f.written('finish',{...pointer,index:0,rev:1,answer:'My response',reference:'forged text',score:30});
 let result;for(let i=0;i<3;i++)result=await f.written('grade',pointer);
 assert.equal(result.json.exam.total,9);assert.equal(result.json.dashboardSaved,true);
 const path='users/alice/quiz_results/written-'+exam.id,summary=f.docs.get(path).data;
 assert.equal(summary.score,9);assert.equal(summary.total,30);assert.equal(summary.personal,true);assert.equal(summary.format,'written');assert(summary.timestamp instanceof Date);
 await f.written('grade',pointer);assert.equal([...f.docs.keys()].filter(p=>p.startsWith('users/alice/quiz_results/')).length,1);
 // Raw PDF bytes are not persisted in any document.
 assert(!JSON.stringify([...f.docs.values()]).includes(f.body.pdf));
});
test('a failed Dashboard write is retryable without another exam or another AI grade',async()=>{
 const f=fixture();const id=(await f.call('upload',f.body)).json.source.id;let exam=(await f.written('start',{mode:'midterm',sourceId:id,requestId:'dashboard-retry-exam'})).json.exam;const p={examId:exam.id,day:exam.day};await f.written('finish',{...p,index:0,rev:1,answer:''});
 const create=f.db.create;let fail=true;f.db.create=async(c,id,data)=>{if(c.startsWith('users/')&&fail)throw new Error('network');return create(c,id,data);};
 for(let i=0;i<2;i++)assert.equal((await f.written('grade',p)).status,200);
 const failed=await f.written('grade',p);assert.equal(failed.status,503);assert.equal(failed.json.exam.status,'graded');fail=false;
 const retry=await f.written('grade',p);assert.equal(retry.status,200);assert.equal(retry.json.dashboardSaved,true);assert.equal(retry.json.usage.used,1);
});
test('two alternating private storage slots bound retained extracted data',async()=>{
 const f=fixture();for(let day=14;day<20;day++){f.setTime(`2026-11-${day}T12:00:00Z`);assert.equal((await f.call('upload',{...f.body,requestId:'daily-upload-'+String(day).padStart(5,'0')})).status,200);}
 assert.equal([...f.docs.keys()].filter(p=>p.includes('/practice_sources/')).length,2);
 assert.notEqual(privatePdfPath('alice','2026-11-14'),privatePdfPath('bob','2026-11-14'));assert(f.docs.has(usagePath('alice')));
});
test('actual private PDF bytes are parsed server-side into marked MCQ questions',async()=>{
 const f=fixture();delete f.services.parse;
 const rows=['1. Choose the correct option','A) Incorrect choice','B) Correct choice','Cavab: B'];
 const content=rows.map((line,i)=>`BT /F1 12 Tf 50 ${740-i*22} Td (${line.replace(/[()\\]/g,'\\$&')}) Tj ET\n`).join('');
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`];
 let pdf='%PDF-1.4\n';const offsets=[];for(const[i,o]of objects.entries()){offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${o}\nendobj\n`;}
 const xref=Buffer.byteLength(pdf);pdf+=`xref\n0 6\n0000000000 65535 f \n${offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
 const upload=await f.call('upload',{...f.body,pdf:Buffer.from(pdf).toString('base64')});assert.equal(upload.status,200);assert.equal(upload.json.source.mcq,1);
 const loaded=await f.call('get',{sourceId:upload.json.source.id});assert.equal(loaded.json.questions[0].answer,1);assert.equal(loaded.json.questions[0].question,'Choose the correct option');
});
test('account export includes only the authenticated owner’s private imported sources',async()=>{
 const {accountAction}=await import('../ai-vercel/lib/account.js');const f=fixture();await f.call('upload',f.body);let requested='';
 const db={getDoc:async p=>f.db.get(p),listCollections:async()=>[],listDocs:async p=>{requested=p;return {docs:[...f.docs].filter(([key])=>key.startsWith(p+'/')).map(([path,d])=>({path,data:d.data}))};}};
 const r=await accountAction('account-export',{idToken:'fixture'},{},{verify:async()=>({uid:'alice'}),db});assert.equal(r.status,200);assert.equal(requested,usagePath('alice')+'/practice_sources');assert.equal(r.json.privatePdfSources.length,1);assert.equal(r.json.privatePdfSources[0].file,'my-notes.pdf');
});
test('Premium imports three independently usable PDFs; old sources survive new uploads and expiry',async()=>{
 const f=fixture(),first=await f.call('upload',f.body),ids=[first.json.source.id];
 assert.equal((await f.call('upload',{...f.body,requestId:'forged-premium-upload',isPremium:true,limit:3})).status,429);
 f.services.policy=async()=>({isPremium:true});
 assert.equal((await f.call('status')).json.usage.remaining,2);
 for(let i=1;i<3;i++){
  const body={...f.body,file:'notes-'+i+'.pdf',requestId:'premium-upload-000'+i};
  const r=await f.call('upload',body);assert.equal(r.status,200);ids.push(r.json.source.id);
  assert.equal(r.json.usage.limit,3);assert.equal(r.json.usage.used,i+1);
  assert.equal((await f.call('upload',body)).json.usage.used,i+1);
 }
 assert.equal(new Set(ids).size,3);assert.equal(ids[0],'private:2026-11-14');
 const status=await f.call('status');assert.equal(status.json.sources.length,3);assert.equal(status.json.usage.remaining,0);
 assert.equal((await f.call('upload',{...f.body,requestId:'premium-upload-0004'})).status,429);
 for(const sourceId of ids){assert.equal((await f.call('get',{sourceId})).status,200);assert.equal((await f.call('get',{sourceId},'bob')).status,404);}
 let exam=(await f.written('start',{mode:'midterm',sourceId:ids[1],requestId:'second-private-exam'})).json.exam;
 assert.equal(exam.source.file,'notes-1.pdf');
 f.services.policy=async()=>({isPremium:false});
 assert.equal((await f.call('status')).json.usage.remaining,0);
 assert.equal((await f.written('finish',{examId:exam.id,day:exam.day,index:0,rev:1,answer:'Reference response'})).status,200);
 f.setTime('2026-11-14T20:01:00Z');await f.call('upload',{...f.body,requestId:'next-day-upload-01'});
 for(const sourceId of ids)assert.equal((await f.call('get',{sourceId})).status,200);
});
test('Premium concurrent uploads consume only the last slot and never overwrite earlier PDFs',async()=>{
 const f=fixture();f.services.policy=async()=>({isPremium:true});
 const first=await f.call('upload',f.body);await f.call('upload',{...f.body,requestId:'second-upload-001'});
 const replies=await Promise.all(Array.from({length:10},(_,i)=>f.call('upload',{...f.body,requestId:'last-slot-upload-'+i})));
 assert.equal(replies.filter(r=>r.status===200).length,1);assert.equal(f.parses,3);
 assert.equal((await f.call('status')).json.usage.used,3);
 assert.equal((await f.call('get',{sourceId:first.json.source.id})).json.source.file,f.body.file);
});
test('Premium retention stays bounded to six slots and failed parsing does not spend a slot',async()=>{
 const f=fixture();f.services.policy=async()=>({isPremium:true});
 const parse=f.services.parse;f.services.parse=async()=>({questions:[],text:''});
 assert.equal((await f.call('upload',f.body)).status,422);assert.equal((await f.call('status')).json.usage.used,0);f.services.parse=parse;
 for(let day=14;day<19;day++){
  f.setTime(`2026-11-${day}T12:00:00Z`);
  for(let slot=0;slot<3;slot++)assert.equal((await f.call('upload',{...f.body,requestId:`daily-import-${day}-${slot}`})).status,200);
 }
 assert.equal([...f.docs.keys()].filter(p=>p.includes('/practice_sources/')).length,6);
});
test('a lost final upload response is repaired by retry without another parse or upload charge',async()=>{
 const f=fixture();f.services.policy=async()=>({isPremium:true});const patch=f.db.patch;let fail=true;
 f.db.patch=async(...args)=>{if(args[1].practiceUpload?.status==='ready'&&fail){fail=false;throw new Error('network');}return patch(...args);};
 assert.equal((await f.call('upload',f.body)).status,503);
 const retry=await f.call('upload',f.body);assert.equal(retry.status,200);assert.equal(retry.json.usage.used,1);assert.equal(f.parses,1);
 assert.equal((await f.call('upload',{...f.body,requestId:'second-upload-0001'})).status,200);
});
test('an expired parser lease cannot overwrite a newer import in the same slot',async()=>{
 const f=fixture();f.services.policy=async()=>({isPremium:true});const parse=f.services.parse;let release,started;
 const ready=new Promise(resolve=>started=resolve),gate=new Promise(resolve=>release=resolve);
 let first=true;f.services.parse=async(...args)=>{if(first){first=false;started();await gate;}return parse(...args);};
 const slow=f.call('upload',{...f.body,file:'slow.pdf',requestId:'expired-lease-upload'});await ready;
 const pending=await f.call('status');assert.equal(pending.json.usage.used,1);assert.equal(pending.json.usage.remaining,2);
 f.advance(120001);
 const newer=await f.call('upload',{...f.body,file:'new.pdf',requestId:'new-lease-upload-01'});assert.equal(newer.status,200);
 release();assert.equal((await slow).status,409);
 const source=(await f.call('get',{sourceId:newer.json.source.id})).json.source;assert.equal(source.file,'new.pdf');
 assert.equal((await f.call('status')).json.usage.used,1);
});

function largeQuizPdf(columns=1){
 const pages=columns===2?100:140;
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids ['+Array.from({length:pages},(_,p)=>(4+p*2)+' 0 R').join(' ')+'] /Count '+pages+' >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 for(let p=0;p<pages;p++){
  let stream='';
  for(let col=0;col<columns;col++){
  const lines=[];
  for(let i=1;i<=5;i++){
   const n=(p*columns+col)*5+i;
   if(columns===2){
    lines.push(n+'. Question '+n+'?', 'A. First', 'B. Second', 'C. Third', 'D. Fourth', 'Answer: '+'ABCD'[n%4]);
    continue;
   }
   lines.push(n+'. Which answer is correct for example '+n+'?',
    ...['A','B','C','D'].map(l=>l+'. Long option for example '+n+' with detailed information on economic theory and trade '+l),
    'Cavab: B');
  }
  stream+=lines.map((s,i)=>'BT /F1 '+(i%6?10:14)+' Tf '+(40+col*290)+' '+(832-i*28)+' Td ('+s+') Tj ET\n').join('');
  }
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+p*2)+' 0 R >>',
   '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
 }
 let pdf='%PDF-1.4\n',xref='0000000000 65535 f \n';
 objects.forEach((obj,i)=>{xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
 const size=objects.length+1;
 pdf+='xref\n0 '+size+'\n'+xref+'trailer\n<< /Size '+size+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF';
 return Buffer.from(pdf).toString('base64');
}
test('700 marked questions survive PDF extraction, storage and retrieval without written duplicates',async()=>{
 const f=fixture();delete f.services.parse;
 const r=await f.call('upload',{...f.body,pdf:largeQuizPdf()});
 assert.equal(r.status,200);
 assert.deepEqual([r.json.source.mcq,r.json.source.written],[700,0]);
 const {source}= (await f.call('status')).json;
 assert.equal(source.mcq,700);
 const {questions}= (await f.call('get',{sourceId:source.id})).json;
 assert.ok(JSON.stringify(questions).length>200000);
 assert.deepEqual(questions.map(q=>[q.number,q.page,q.answer]),Array.from({length:700},(_,i)=>[i+1,1+Math.floor(i/5),1]));
});
test('mixed PDF separates compact headings, missing keys and conflicting keys from written work',async()=>{
 const f=fixture();
 f.services.parse=async()=>({questions:f.questions,text:[
  'Sual 1.Hansı variant doğrudur?', 'A) Bir', 'B) İki', 'Cavab: B',
  '2)Açar yoxdur?', 'A) Bir','B) İki',
  '3. İki cavab?', '√ Bir','√ İki',
  '4. Yazılı sualı izah edin', 'Cavab: Geniş izah'
 ].join('\n')});
 const {json:{source}}=await f.call('upload',f.body);
 assert.deepEqual([source.mcq,source.written,source.skippedChoices],[1,6,2]);
 assert.equal((await f.call('get',{sourceId:source.id})).json.questions[0].number,1);
});
test('oversized pools fail explicitly without charging or returning an incomplete bank',async()=>{
 const f=fixture();
 f.services.parse=async()=>({questions:[],text:Array.from({length:700},(_,i)=>(i+1)+'. Which?\n√ '+ 'a'.repeat(5100)+'\n• Other').join('\n')});
 assert.equal((await f.call('upload',f.body)).json.error,'pdf_question_bank_too_large');
 assert.equal((await f.call('status')).json.usage.used,0);
});
test('a centered checkmark starts its wrapped option, leaving the preceding choice intact',async()=>{
 const {privatePageItems,writtenPageLines}=await import('../ai-vercel/lib/written-pdf.js');
 const item=(str,x,y)=>({str,transform:[10,0,0,10,x,y],width:10,height:10,fontName:'A'});
 const items=[item('•',31,34),item('One',46,34),item('√',31,14),item('Two',46,19),item('continued',46,9),item('1',298,6)];
 assert.deepEqual(writtenPageLines(privatePageItems(items,1,595),1).map(l=>l.text),['• One','√ Two','continued']);
});

test('offline preparation respects private PDF ownership and omits reference answers',async()=>{
 const f=fixture(),source=(await f.call('upload',f.body)).json.source;
 const request={sourceId:source.id,mode:'midterm'};
 assert.equal((await f.written('offline',request,'bob')).status,404);
 const response=await f.written('offline',request);
 assert.equal(response.status,200);
 assert.equal(response.json.questions.length,3);
 assert.ok(!JSON.stringify(response.json).includes('The reference'));
 f.advance(2*86400000);
 assert.equal((await f.written('offline',request)).status,410);
});

test('1000 questions in two aligned columns preserve numbers, page breaks and rotating keys',async()=>{
 const f=fixture();delete f.services.parse;
 const r=await f.call('upload',{...f.body,pdf:largeQuizPdf(2)});
 assert.equal(r.status,200);
 assert.deepEqual([r.json.source.mcq,r.json.source.written],[1000,0]);
 const {questions}=(await f.call('get',{sourceId:r.json.source.id})).json;
 for(const [i,q] of questions.entries()){
  assert.equal(q.number,i+1);
  assert.equal(q.page,1+Math.floor(i/10));
  assert.equal(q.answer,(i+1)%4);
  assert.deepEqual(q.options,['First','Second','Third','Fourth']);
 }
});

test('numbering notices survive upload and status refresh without losing repeated numbers',async()=>{
 const f=fixture();
 f.services.parse=async()=>({questions:[],text:[1,3,3].map((n,i)=>n+'. Question '+i+'?\n(A) One\n(B) Two\nAnswer: A').join('\n')});
 const {json:{source}}=await f.call('upload',f.body);
 assert.equal(source.mcq,3);
 assert.deepEqual(source.numbering,{gapCount:1,gaps:[2],repeatCount:1,repeats:[3]});
 assert.deepEqual((await f.call('status')).json.source.numbering,source.numbering);
});
