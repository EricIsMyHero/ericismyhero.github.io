import { verifyIdToken } from './payments.js';
import * as firestore from './firestore.js';

const prices = { showa:100, ogon:250 };
const failure = (status,error) => ({status,json:{error}});
const amount = value => Number.isSafeInteger(value) && value > 0 ? value : 0;

export async function aquariumAction(input, {db=firestore,verify=verifyIdToken}={}) {
  const user = await verify(input.idToken);
  if (!user) return failure(401,'login_required');
  const {uid} = user;
  const home = 'users/' + uid;
  if (await db.getDoc('account_deletions/' + uid)) return failure(409,'account_deleting');
  const [profile,tests,doc] = await Promise.all([
    db.getDoc(home+'/progress/main'), db.countScoredTests(uid), db.getDoc(home+'/aquarium/main')
  ]);
  const p = profile?.data || {};
  const pond = doc?.data || {fish:[{id:'kohaku',name:''}], fed:0, spent:0, best:0, revision:0};
  const {op,id,revision} = input;
  if (op !== 'load' && revision !== pond.revision) return failure(409,'refresh');
  const best = Math.max(pond.best,amount(p.streak),amount(p.aquariumBest));
  const earned = amount(p.pomodoroSessions)*10 + tests*5;
  if (best >= 7 && !pond.fish.some(f=>f.id==='platinum')) pond.fish.push({id:'platinum',name:''});
  const owned = pond.fish.find(f=>f.id===id);
  switch (op) {
    case 'feed':
      if (pond.fed >= earned) return failure(400,'no_food');
      pond.fed++;
      break;
    case 'buy':
      if (owned || typeof id !== 'string' || !Object.hasOwn(prices,id) ||
          pond.spent + prices[id] > amount(p.xp)) return failure(400,'cannot_buy');
      pond.spent += prices[id];
      pond.fish.push({id,name:''});
      break;
    case 'rename': {
      const name = typeof input.name === 'string' && input.name.trim();
      if (!owned || !name || name.length>24 || /[\u0000-\u001f\u202a-\u202e]/u.test(name)) return failure(400,'invalid_name');
      owned.name = name;
      break;
    }
    case 'load': break;
    default: return failure(400,'invalid_action');
  }
  if (!doc || op !== 'load' || best > pond.best) {
    pond.best = best;
    pond.revision++;
    try {
      if (doc) await db.patchDoc(home+'/aquarium/main',pond,{ifUpdateTime:doc.updateTime});
      else await db.createDoc(home+'/aquarium','main',pond);
    } catch (error) {
      if (['conflict','exists'].includes(error.code)) return failure(409,'refresh');
      throw error;
    }
  }
  return {status:200,json:{fish:pond.fish,revision:pond.revision,prices,
    balance:Math.max(0,amount(p.xp)-pond.spent),food:Math.max(0,earned-pond.fed),
    fed:pond.fed,streak:amount(p.streak),special:best>=30}};
}
