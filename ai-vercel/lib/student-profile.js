import * as firestore from './firestore.js';

const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
const fields = ['faculty','major','year','rank'];
const clean = value => typeof value === 'string' ? value.trim().slice(0,160) : '';
function settings(raw) {
  return {
    bio:clean(raw?.bio),
    ...Object.fromEntries(fields.map(key=>[key,raw?.[key] === true]))
  };
}
const error = (status,code) => ({status,json:{error:code}});

// Resolve the author from the discussion record, never from a client-supplied user ID.
function recordPath({kind,room,message}) {
  if (kind === 'subject' && typeof room === 'string' && /^[a-z0-9əğıöşüç-]{0,60}__[a-z0-9əğıöşüç-]{1,60}$/i.test(room) && validId(message))
    return 'subject_chats/'+encodeURIComponent(room)+'/messages/'+message;
  if (!validId(room)) return null;
  if (kind === 'request') return 'material_requests/'+room;
  if (kind === 'reply' && validId(message)) return 'material_requests/'+room+'/messages/'+message;
  return null;
}

export async function studentProfile(body,user,db=firestore) {
  if (!validId(user?.uid)) return error(401,'login_required');
  const own = 'users/'+user.uid;
  if (body.action === 'student-profile-settings') {
    const doc = await db.getDoc(own,process.env,['studentProfile']);
    return {status:200,json:settings(doc?.data.studentProfile)};
  }
  if (body.action === 'student-profile-save') {
    const raw = body.settings;
    if (typeof raw?.bio !== 'string' || raw.bio.length > 160 ||
        fields.some(key=>typeof raw[key] !== 'boolean')) return error(400,'invalid_settings');
    const studentProfile = settings(raw);
    await db.patchDoc(own,{studentProfile});
    return {status:200,json:studentProfile};
  }
  const path = recordPath(body);
  if (body.action !== 'student-profile-view' || !path) return error(400,'invalid_source');
  const post = await db.getDoc(path,process.env,['uid','name']);
  const uid = post?.data.uid;
  if (!validId(uid)) return error(404,'unavailable');
  const doc = await db.getDoc('users/'+uid,process.env,['studentProfile','faculty','major','year']);
  if (!doc) return error(404,'unavailable');
  const options = settings(doc.data.studentProfile);
  const json = {name:clean(post.data.name),bio:options.bio,mine:uid===user.uid};
  for (const key of ['faculty','major','year']) {
    if (options[key]) json[key] = clean(doc.data[key]);
  }
  if (options.rank) {
    const progress = await db.getDoc('users/'+uid+'/progress/main',process.env,['rank']);
    json.rank = clean(progress?.data.rank);
  }
  return {status:200,json};
}
