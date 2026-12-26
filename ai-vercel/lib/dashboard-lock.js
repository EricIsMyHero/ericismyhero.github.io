// The authenticated caller comes from Firebase in ask.js. This protects entry
// to the Dashboard screen; study tools retain their existing Firebase access.
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {generateRegistrationOptions,generateAuthenticationOptions,
  verifyRegistrationResponse,verifyAuthenticationResponse} from '@simplewebauthn/server';
import * as firestore from './firestore.js';
import {usagePath} from './ai.js';
import {recentLogin} from './account.js';

const rpID='unecstudentshub.com';
const origins=['https://'+rpID,'https://www.'+rpID];
const digest=value=>createHash('sha256').update(value).digest();
const failure=(status,error)=>({status,json:{error}});
const denied=()=>failure(403,'verification_failed');
const stale=()=>failure(409,'lock_changed');

export async function dashboardLock(b,user,origin,{db=firestore,now=Date.now}={}){
  if(!user?.uid || !origins.includes(origin))return denied();
  const collection=usagePath(user.uid)+'/security', path=collection+'/dashboard';
  const doc=await db.getDoc(path);
  const {key,pending}=doc?.data||{};
  const status=current=>({status:200,json:{enabled:!!current,minutes:current?.minutes||5}});
  async function save(key,pending=null){
    try{
      if(doc)await db.patchDoc(path,{key,pending},{ifUpdateTime:doc.updateTime});
      else await db.createDoc(collection,'dashboard',{key,pending});
      return true;
    }catch(e){
      if(['exists','conflict'].includes(e.code))return false;
      throw e;
    }
  }
  if(b.action==='dashboard-status')return status(key);
  if(b.action==='dashboard-recover'){
    if(!key || typeof b.code!=='string' || b.code.length>80)return denied();
    const code=b.code.replace(/[-\s]/g,'').toLowerCase();
    if(!timingSafeEqual(digest(code),Buffer.from(key.recovery,'hex')))return denied();
    return await save(null)?status(null):stale();
  }
  const purpose=b.purpose;
  if(b.action==='dashboard-begin'){
    if(key?!['unlock','disable','timer','export'].includes(purpose):purpose!=='enable')return stale();
    const minutes=['enable','timer'].includes(purpose)?b.minutes:key.minutes;
    if(![1,5,15].includes(minutes))return denied();
    let options,code;
    if(!key){
      if(!recentLogin(b.idToken,user.uid,now()))return failure(403,'recent_login_required');
      options=await generateRegistrationOptions({
        rpName:'UNEC Students Hub',rpID,userID:digest(user.uid),
        userName:user.email||'UNEC '+digest(user.uid).toString('hex').slice(0,10),
        attestationType:'none',authenticatorSelection:{
          authenticatorAttachment:'platform',residentKey:'preferred',userVerification:'required'
        }
      });
      code=randomBytes(16).toString('hex');
    }else{
      options=await generateAuthenticationOptions({
        rpID,userVerification:'required',allowCredentials:[{id:key.id}]
      });
    }
    // One outstanding operation per account. Completing it consumes the
    // challenge atomically, including on authenticators with zero counters.
    const next={origin,purpose,minutes,challenge:options.challenge,expires:now()+180000,
      recovery:code?digest(code).toString('hex'):null};
    if(!await save(key||null,next))return stale();
    return {status:200,json:{options,...(code?{code}:{})}};
  }
  if(b.action!=='dashboard-finish'||!pending||pending.origin!==origin||
    pending.expires<=now()||pending.purpose!==purpose)return stale();
  const expected={response:b.response,expectedOrigin:origin,expectedRPID:rpID,
    expectedChallenge:pending.challenge,requireUserVerification:true};
  let updated;
  try{
    if(purpose==='enable'&&!key){
      const result=await verifyRegistrationResponse(expected);
      if(!result.verified)return denied();
      const {id,publicKey,counter}=result.registrationInfo.credential;
      updated={id,publicKey:Buffer.from(publicKey).toString('base64url'),counter,
        recovery:pending.recovery,minutes:pending.minutes};
    }else{
      if(!key||b.response?.id!==key.id)return denied();
      const result=await verifyAuthenticationResponse({...expected,credential:{
        id:key.id,publicKey:Buffer.from(key.publicKey,'base64url'),counter:key.counter
      }});
      if(!result.verified)return denied();
      updated=purpose==='disable'?null:{...key,counter:result.authenticationInfo.newCounter,minutes:pending.minutes};
    }
  }catch{return denied();}
  return await save(updated)?status(updated):stale();
}
