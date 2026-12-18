import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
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

const UNEC = {};
runInNewContext(readFileSync(new URL('../scripts/news-cover.js', import.meta.url), 'utf8'), { window: { UNEC } });

test('The first supported hashtag selects existing local artwork regardless of case', () => {
  for (const [tag, expected] of Object.entries({
    game: 'games', games: 'games', oyun: 'games', PDF: 'pdf', SneekPeek: 'sneakpeek',
    sneakpeek: 'sneakpeek', teaser: 'sneakpeek', maintenance: 'maintenance', texniki: 'maintenance',
    quiz: 'quiz', test: 'quiz', endirim: 'plus', plus: 'plus',
    UpDaTe: 'update', announcement: 'announcement', event: 'event'
  })) {
    const text = 'Başlıq\n\nOyunlar bölməsi\n#unec (#' + tag + '), #game #pdf';
    assert.equal(UNEC.newsCover({ text }), expected, tag);
    assert.ok(existsSync(new URL('../images/news-' + expected + '.webp', import.meta.url)));
  }
});

test('Telegram tags after the card excerpt still select the cover', () => {
  const [post] = parse('<div class="tgme_widget_message_wrap" data-post="hub/82">' +
    '<div class="tgme_widget_message_text">Başlıq<br><br>' + 'Fənn. '.repeat(60) +
    '<br><a href="?q=%23pdf">#pdf</a></div></div>', 'hub');
  assert.ok(!post.text.includes('#pdf'));
  assert.equal(UNEC.newsCover(post), 'pdf');
});

test('Old posts keep their covers and unknown or embedded tags are ignored', () => {
  assert.equal(UNEC.newsCover({ text: 'Xəbər\n\nOyunlar bölməsi' }), 'games');
  assert.equal(UNEC.newsCover({ text: 'Xəbər\n\nTələbə+ üçün endirim' }), 'plus');
  for (const text of ['#gameplay', '#updates', 'https://example.com/#update', '#pdf_lər', '#game2', '#pdfə', '#constructor',
    'https://example.com/#maintenance', 'söz#game', '#unec']) {
    assert.equal(UNEC.newsCover({ text }), 'quiz', text);
  }
});
