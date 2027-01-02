// Operator only. Keep the account configuration outside the public repository.
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sha, username, bucketName, catalogVersion, fingerprint } from '../ai-vercel/lib/contributions.js';
import { sources } from '../ai-vercel/lib/contribution-sources.js';
import { setDoc } from '../ai-vercel/lib/firestore.js';

const [, , action, name, bucket] = process.argv;
if (action === 'issue') {
  const accounts = JSON.parse(process.env.COLLECT_ACCOUNTS || '{}');
  if (!username.test(name || '') || Object.hasOwn(accounts, name) ||
      (bucket !== '--admin' && (!bucketName.test(bucket || '') ||
      Object.values(accounts).some(a => a.bucket === bucket)))) throw Error('Check username and unique bucket name');
  const code = randomBytes(24).toString('base64url');
  accounts[name] = { hash: sha(code), ...(bucket === '--admin' ? { admin: true } : { bucket }) };
  console.error('Private access code for ' + name + ' (shown once): ' + code);
  console.log(JSON.stringify(accounts));
} else if (action === 'index') {
  const keys = [];
  for (const url of sources) {
    const path = decodeURIComponent(new URL(url).pathname.slice(1));
    console.log(path);
    let bytes;
    if (name) bytes = await readFile(join(name, path));
    else {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(60000) });
      if (!response.ok) throw Error('Catalog fetch failed: ' + response.status);
      bytes = Buffer.from(await response.arrayBuffer());
    }
    const { id, raw } = await fingerprint(bytes);
    keys.push(id, raw);
  }
  if (!sources.length) throw Error('Empty catalog');
  await setDoc('pdf_collection_config/catalog', { version: catalogVersion, count: sources.length,
    keys, indexedAt: new Date().toISOString() });
  console.log('Indexed', sources.length);
} else throw Error('Use issue USERNAME BUCKET|--admin or index [local catalog root]');
