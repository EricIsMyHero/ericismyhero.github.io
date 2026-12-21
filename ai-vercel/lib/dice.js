import {randomInt} from 'node:crypto';
import {verifyIdToken} from './payments.js';
import * as firestore from './firestore.js';
import {period,rankFor} from './missions.js';

const failure=(status,error)=>({status,json:{error}});
export async function diceAction(input,{db=firestore,verify=verifyIdToken,now=Date.now(),face=()=>randomInt(1,7)}={}){
  if(!['status','roll'].includes(input.op))return failure(400,'invalid_action');
  const user=await verify(input.idToken);
  if(!user)return failure(401,'login_required');
  if(await db.getDoc('account_deletions/'+user.uid))return failure(409,'account_deleting');
  const path='users/'+user.uid+'/progress/main';
  const {day}=period(now);
  for(let retry=0;retry<4;retry++){
    const doc=await db.getDoc(path);
    if(!doc)return failure(409,'profile_pending');
    const {diceBonus, xp=0, badges=[]}=doc.data;
    if(diceBonus?.day>day)return failure(409,'refresh');
    const existing=diceBonus?.day===day?diceBonus.face:0;
    if(input.op==='status'||existing)return {status:200,json:{day,face:existing,gain:0,xp}};
    const result=face(),gain=result*5,total=xp+gain;
    const earned=new Set(badges);
    if(total>=500)earned.add('active_student');
    if(total>=2000)earned.add('unec_legend');
    try{
      await db.patchDoc(path,{xp:total,rank:rankFor(total),badges:[...earned],diceBonus:{day,face:result}},{ifUpdateTime:doc.updateTime});
      return {status:200,json:{day,face:result,gain,xp:total}};
    }catch(error){
      if(error.code!=='conflict')throw error;
    }
  }
  return failure(409,'refresh');
}
