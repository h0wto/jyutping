import test from 'node:test';
import assert from 'node:assert/strict';
import { fin, schedule, selectPractice } from '../src/core/practice.js';

test('第六单元专项：收尾热身各一次，首局和换题后各韵母均衡出现', () => {
  const finals = ['oe', 'oeng', 'oek', 'eoi', 'eon', 'eot'].sort();
  assert.deepEqual(selectPractice('tail', {}).map(fin).sort(), finals);
  for (const memo of [{}, { 靴: { stage: 1, due: 5 } }]) {
    const round = selectPractice('type', memo);
    assert.equal(new Set(round).size, 12);
    assert.deepEqual(round.map(fin).sort(), [...finals, ...finals].sort());
  }
});

test('易错音混练覆盖六组对照，题目不重复', () => {
  const round = selectPractice('past', {});
  assert.equal(new Set(round).size, 12);
  assert.deepEqual(round.map(fin).sort(), 'aa aa aan an am aam ai aai ung ong ing eng'.split(' ').sort());
});

test('专项复习：错题翌日再练，同日重打不提前升级，到期答对后间隔逐步延长', () => {
  const miss = schedule(undefined, false, 10);
  assert.deepEqual(miss, { stage: 0, due: 11 });
  assert.deepEqual(schedule(miss, true, 10), miss);
  const one = schedule(miss, true, 11);
  assert.deepEqual(one, { stage: 1, due: 12 });
  const three = schedule(one, true, 12);
  assert.deepEqual(three, { stage: 2, due: 15 });
  const seven = schedule(three, true, 15);
  assert.deepEqual(seven, { stage: 3, due: 22 });
  assert.deepEqual(schedule(seven, true, 22), { stage: 3, due: 29 });
  assert.deepEqual(schedule(seven, false, 22), { stage: 0, due: 23 });
});
