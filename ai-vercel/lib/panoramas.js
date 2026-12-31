import {readFile} from 'node:fs/promises';
import {premiumDeadline,premiumReceipts} from './ai.js';

const collections = new Map([
  ['france-panorama', ['paris','montsaintmichel','nice','chambord','etretat','provence','strasbourg','chamonix','marseille']],
  ['britain-panorama', ['westminster','edinburgh','brighton','tower','eryri','bath','skye','oxford','cornwall']]
]);

// One purchase check per collection, never one per animation frame or slide.
export async function premiumPanorama(action,uid,small,receipts=premiumReceipts) {
  const places = collections.get(action);
  if (!places) return {status:400,json:{error:'invalid_collection'}};
  const folder = action === 'france-panorama' ? '_france' : '_britain';
  const end = premiumDeadline(await receipts(uid));
  const denied = {status:403,json:{error:'premium_required'}};
  if (end <= Date.now()) return denied;
  const pictures = await Promise.all(places.map(async place => {
    const file = new URL('./'+folder+'/'+place+(small?'-small':'')+'.webp',import.meta.url);
    return [place,await readFile(file,'base64')];
  }));
  const now = Date.now();
  if (end <= now) return denied;
  return {status:200,json:{remainingMs:end===Infinity?null:end-now,images:Object.fromEntries(pictures)}};
}
