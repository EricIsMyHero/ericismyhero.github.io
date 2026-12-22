import test from 'node:test';
import assert from 'node:assert/strict';
import {journey} from '../scripts/atlas-model.mjs';
const subjects=['Menecment','Mikroiqtisadiyyat','Makroiqtisadiyyat','Statistika','Maliyyə uçotu'];
const row={subject:'Statistika',score:0,total:10};
test('first island is open and completed subjects are always recognized',()=>{
  assert.deepEqual(journey(subjects,[]).islands.map(x=>x.open),[true,false,false,false,false]);
  const trip=journey(subjects,[row,{...row,format:'written',score:8}]);
  assert.deepEqual(trip.islands.map(x=>x.open),[true,true,false,true,false]);
  assert.equal(trip.islands[3].best,80);
  assert.equal(trip.islands[3].count,2);
  assert.equal(trip.islands[2].remaining,1);
});
test('private, unfinished, invalid and unrelated scores do not affect public subject coverage',()=>{
  const rows=[{personal:true},{incomplete:true},{score:null},{score:11},{total:0},{subject:'Unknown'}];
  assert.equal(journey(subjects,rows.map(x=>({...row,...x}))).opened,1);
});
test('repeat attempts open the next islands without losing the best score',()=>{
  const trip=journey(subjects,[{...row,score:10},...Array(6).fill(row)]);
  assert.equal(trip.opened,5);
  assert.equal(trip.islands[3].best,100);
  assert.equal(trip.attempts,7);
});
