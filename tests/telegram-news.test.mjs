import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../ai-vercel/api/telegram-news.js';

test('News keeps plain full text for the reader and a short card excerpt', () => {
  const body = 'Yeni dərs materialları. '.repeat(14).trim();
  const [post] = parse(`<div class="tgme_widget_message_wrap" data-post="hub/81">
    <div class="tgme_widget_message_text"><b>Test &amp; PDF</b><br>${body}</div></div>`, 'hub');
  assert.equal(post.fullText, 'Test & PDF\n' + body);
  assert.ok(post.text.endsWith('…') && post.text.length <= 221);
  assert.ok(post.fullText.startsWith(post.text.slice(0, -1)));
  assert.equal(post.url, 'https://t.me/hub/81');
});
