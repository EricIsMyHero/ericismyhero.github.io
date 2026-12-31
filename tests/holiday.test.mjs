import test from 'node:test';
import assert from 'node:assert/strict';
import {holiday} from '../scripts/holiday.mjs';

test('holiday intro switches at midnight in Baku, not UTC',()=>{
  assert.equal(holiday(new Date('2026-12-30T19:59:59Z')),null);
  const eve=holiday(new Date('2026-12-30T20:00:00Z'));
  assert.equal(eve.day,'2026-12-31');
  assert.equal(eve.cards[0][0],'31 DEKABR');
  assert.match(eve.cards[1].join(' '),/Həmrəyliyi/);
  assert.deepEqual(eve.cards[2],['Yeni iliniz mübarək!','2027']);
  const morning=holiday(new Date('2026-12-31T20:00:00Z'),true);
  assert.equal(morning.cards[0][0],'1 JANUARY');
  assert.deepEqual(morning.cards[1],['Happy New Year!','2027']);
  assert.equal(holiday(new Date('2027-01-02T20:00:00Z')),null);
});

test('coinciding holidays share an intro and ordinary days stay clear',()=>{
  const cards=holiday(new Date('2026-03-20')).cards.flat();
  assert.ok(cards.includes('Novruz bayramı'));
  assert.ok(cards.includes('Ramazan bayramı'));
  assert.equal(holiday(new Date('2027-03-24')).cards[1][0],'Novruz bayramı');
  assert.equal(holiday(new Date('2027-03-25')),null);
  assert.equal(holiday(new Date('2027-01-20')),null);
  assert.equal(holiday(new Date('2027-11-08')).cards[1][0],'Zəfər Günü');
});
