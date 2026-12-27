import {test} from 'node:test';
import assert from 'node:assert/strict';
import {studentProfile} from '../ai-vercel/lib/student-profile.js';

const viewer = {uid:'viewer'};
const view = {action:'student-profile-view',kind:'subject',room:'1__maliyyə',message:'abc',uid:'spoof'};
function fixture() {
  const docs = {
    'users/viewer':{name:'Me'},
    'users/student':{name:'Private',email:'secret',major:'Economics',faculty:'UNEC',year:'3',gpa:92},
    'users/student/progress/main':{rank:'Expert',xp:980},
    'subject_chats/1__maliyy%C9%99/messages/abc':{uid:'student',name:'Chat name'},
    'material_requests/post':{uid:'student',name:'Author'},
    'material_requests/post/messages/abc':{uid:'student',name:'Reply'}
  };
  return {docs,getDoc:async key=>docs[key] && {data:docs[key]},patchDoc:async (key,value)=>Object.assign(docs[key],value)};
}
test('profiles resolve discussion authors and expose no private defaults',async()=>{
  const db = fixture();
  for(const [kind,room,name] of [['subject',view.room,'Chat name'],['request','post','Author'],['reply','post','Reply']]) {
    const result = await studentProfile({...view,kind,room},viewer,db);
    assert.deepEqual(result,{status:200,json:{name,bio:'',mine:false}});
  }
});
test('only the caller can publish or clear their selection and only allowlisted fields leave the server',async()=>{
  const db = fixture(), owner = {uid:'student'};
  const settings = {bio:' Student ',faculty:false,major:true,year:false,rank:true,email:true};
  const save = {action:'student-profile-save',uid:'viewer',settings};
  await studentProfile(save,owner,db);
  assert.deepEqual(db.docs['users/viewer'],{name:'Me'});
  assert.deepEqual((await studentProfile(view,viewer,db)).json,
    {name:'Chat name',bio:'Student',major:'Economics',rank:'Expert',mine:false});
  assert.equal((await studentProfile({action:'student-profile-settings',uid:'student'},viewer,db)).json.major,false);
  settings.bio='';settings.major=settings.rank=false;
  await studentProfile(save,owner,db);
  assert.deepEqual((await studentProfile(view,viewer,db)).json,{name:'Chat name',bio:'',mine:false});
  settings.bio='a'.repeat(161);
  assert.equal((await studentProfile(save,owner,db)).status,400);
});
test('reject guests, invalid sources, deleted authors and missing records',async()=>{
  const db = fixture();
  assert.equal((await studentProfile(view,null,db)).status,401);
  for (const message of ['../secret','a?mask','%2F',null]) {
    assert.equal((await studentProfile({...view,message},viewer,db)).status,400);
  }
  delete db.docs['users/student'];
  assert.equal((await studentProfile(view,viewer,db)).status,404);
  db.docs['material_requests/post'].uid=null;
  assert.equal((await studentProfile({...view,kind:'request',room:'post'},viewer,db)).status,404);
});
