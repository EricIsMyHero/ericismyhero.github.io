import test from 'node:test';
import assert from 'node:assert/strict';
import { pilotSource, pageContains, explanationMessages, explanationResult } from '../ai-vercel/lib/reader-explain.js';

const sources = [{ file: 'reviewed.pdf', sha256: 'a'.repeat(64) }];
const input = { file: 'reviewed.pdf', excerpt: 'The cost of a product', page: 7 };

test('only reviewed public selections with bounded text and a page are eligible', () => {
  assert.equal(pilotSource(input, sources), sources[0]);
  for (const patch of [{file:'local.pdf'}, {page:0}, {page:1.5}, {page:'1'}, {excerpt:'   '},
    {excerpt:'1234'}, {excerpt:'a'.repeat(1201)}]) {
    assert.equal(pilotSource({...input,...patch}, sources), null);
  }
  assert.equal(pilotSource(input, []), null);
});

test('changed PDF bytes fail closed before extraction', async () => {
  assert.equal(await pageContains(sources[0], 7, input.excerpt, async () => Buffer.from('changed')), false);
});

test('only user-selected text and page go to the provider', () => {
  const messages = explanationMessages({...input, lang:'en', context:'notes', question:'other', idToken:'credential'});
  assert.equal(messages.length, 2);
  assert.deepEqual(JSON.parse(messages[1].content), { excerpt: input.excerpt, page: input.page });
  assert.match(messages[0].content,/English/);
  assert.match(explanationMessages(input)[0].content,/Azerbaijani/);
});

test('model cannot supply the source address or invent a supporting quote', () => {
  const reply = {explanation:'Product cost',quote:'The cost',source:{file:'fake.pdf',page:9}};
  const result = explanationResult(JSON.stringify(reply), input);
  assert.deepEqual(result.source, {file:input.file, page:7});
  for (const patch of [{unsupported:true}, {quote:'Missing text'}, {quote:''}, {explanation:'Page 15'},
    {explanation:'https://example.org'}]) {
    assert.deepEqual(explanationResult(JSON.stringify({...reply,...patch}), input), {unsupported:true});
  }
  assert.throws(() => explanationResult('not JSON', input));
});
