import test from 'node:test';
import assert from 'node:assert/strict';
import {forest,plot,species} from '../scripts/forest-model.mjs';

test('only completed Pomodoros plant, full hours mature one plant and carry minutes',()=>{
  for(const [sessions,young,trees] of [[0,0,0],[1,1,0],[2,2,0],[3,2,1],[5,3,2],[12,7,5]]){
    const f=forest({pomodoroSessions:sessions});
    assert.deepEqual([f.minutes,f.young,f.trees],[sessions*25,young,trees]);
    assert.equal(f.toTree,60-sessions*25%60);
  }
  assert.equal(forest({pomodoroSessions:-1}).minutes,0);
});
test('each five hours unlock a species, streak rewards survive a reset',()=>{
  assert.equal(forest({pomodoroSessions:11,streak:6}).types,1);
  assert.equal(forest({pomodoroSessions:12,streak:7}).types,2);
  assert.equal(forest({pomodoroSessions:24}).types,3);
  assert.equal(forest({streak:7}).areas,2);
  assert.equal(forest({streak:1,aquariumBest:30}).areas,3);
  assert.equal(forest({streak:29}).areas,2);
  assert.equal(forest({pomodoroSessions:10000}).types,species.length);
});
test('all plants are represented in bounded plots and counts agree at every milestone',()=>{
  for(let n=0;n<=250;n++){
    const state=forest({pomodoroSessions:n});
    const plots=Array.from({length:state.plots},(_,i)=>plot(state,i));
    assert.ok(plots.every(p=>p.length<=24));
    const plants=plots.flat();
    assert.equal(plants.length,n);
    assert.equal(plants.filter(p=>p.mature).length,state.trees);
    assert.ok(plants.every(p=>p.type<state.types));
    if(n)assert.equal(new Set(plants.map(p=>p.type)).size,state.types);
    assert.deepEqual(plot(state,0),plot(forest({pomodoroSessions:n}),0));
  }
});
