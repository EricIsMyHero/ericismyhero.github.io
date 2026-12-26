// The offline attribute is a hard boundary, even after connectivity returns.
export async function runReview({mode,offline,online,signal,localAvailable,local,cloud}){
  signal.throwIfAborted();
  if(!['local','auto','cloud'].includes(mode))throw Error('invalid_mode');
  if(mode!=='cloud' && localAvailable){
    try{
      const feedback=await local();
      signal.throwIfAborted();
      if(!feedback?.trim())throw Error('empty_feedback');
      return {source:'local',feedback};
    }catch(error){
      signal.throwIfAborted();
      if(mode!=='auto'||offline||!online())throw error;
    }
  }
  if(offline||mode==='local')throw Error('local_unavailable');
  if(!online())throw Error('offline');
  signal.throwIfAborted();
  const {reply,usage}=await cloud();
  signal.throwIfAborted();
  if(!reply?.trim())throw Error('empty_feedback');
  return {source:'cloud',feedback:reply,remaining:usage?.remaining};
}

export async function requestFeedback({question,answer,lang},owner,signal){
  if(!owner?.uid)throw Error('login_required');
  const idToken=await owner.getIdToken();
  signal.throwIfAborted();
  if(window.getCurrentUser()?.uid!==owner.uid)throw Error('login_required');
  if(!navigator.onLine)throw Error('offline');
  const response=await fetch('https://ericismyhero-github-io.vercel.app/api/ask',{
    method:'POST',headers:{'Content-Type':'application/json'},
    signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),
    body:JSON.stringify({action:'draft-feedback',idToken,question,answer,lang})
  });
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'provider_unavailable');
  return data;
}
