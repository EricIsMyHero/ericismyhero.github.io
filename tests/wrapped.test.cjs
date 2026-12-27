const test = require('node:test');
const assert = require('node:assert/strict');
const {start,summarize} = require('../scripts/wrapped.js');
const row = (ms,fields) => ({timestamp:{toMillis:()=>ms},subject:'GPA',percent:90,...fields});

test('Wrapped observes both Baku year boundaries and counts distinct quiz days',()=>{
  const from = Date.parse('2025-12-31T20:00:00Z');
  assert.equal(start(2026),from);
  const result = summarize([row(from-1),row(from),row(from+1,{percent:0}),
    row(start(2027)-1,{percent:null,score:1,total:2,format:'written',subject:'B'}),
    row(start(2027))],2026);
  assert.deepEqual(result,{days:2,count:3,average:47,written:1,best:90,
    months:[2,0,0,0,0,0,0,0,0,0,0,1],top:['GPA',2]});
});
test('ungraded and invalid attempts do not become zero scores',()=>{
  const rows = [{incomplete:true},{percent:null,total:0,score:0},{percent:101},{percent:-1},{timestamp:null}];
  assert.equal(summarize(rows.map(r=>row(start(2026),r)),2026).average,null);
});
