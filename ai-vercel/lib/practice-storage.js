import {gzipSync,gunzipSync} from 'node:zlib';

// Leave room for the API envelope and Firestore document metadata respectively.
const MAX_RESPONSE_BYTES=3_500_000, MAX_POOL_BYTES=900_000;
export function packChoices(questions,written){
  const json=Buffer.from(JSON.stringify(questions));
  if(json.length>MAX_RESPONSE_BYTES)return null;
  if(json.length<=200_000 && questions.length<=200)return questions;
  const gzip=gzipSync(json).toString('base64');
  if(gzip.length+Buffer.byteLength(JSON.stringify(written))>MAX_POOL_BYTES)return null;
  return {count:questions.length,gzip};
}

export function unpackSource(data){
  if(!data.mcq?.gzip)return data;
  const json=gunzipSync(Buffer.from(data.mcq.gzip,'base64'),{maxOutputLength:MAX_RESPONSE_BYTES});
  const mcq=JSON.parse(json.toString('utf8'));
  if(!Array.isArray(mcq)||mcq.length!==data.mcq.count)throw new Error('invalid_question_pool');
  return {...data,mcq};
}
