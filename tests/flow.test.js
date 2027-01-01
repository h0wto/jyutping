import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOPICS } from '../src/data/sentences.js';
import { emptyState } from '../src/core/progress.js';
import { parse, diagnose } from '../src/core/hint.js';
import { textToItems, toTraditional } from '../src/core/text.js';
import {
  toLine, allLines, pickLines, createFlow, submitFlow, flowDone, flowSummary, applyFlow, compareParts, currentLine, flowProgress, markHinted, timeLeft, endFlow, finalsOf, flowPrefs,
} from '../src/core/flow.js';

const A = ['a', '我 聽日 返工', 'ngo ting jat faan gung'];
const B = ['b', '好 攰', 'hou gui'];
const flow = () => createFlow([toLine(A), toLine(B)], 0);
const type = (s, text, now = 0) => text.split(' ').map((w) => submitFlow(s, w, now)).at(-1);

test('句库：id 唯一，字数等于音节数，每句都能打通', () => {
  const lines = allLines(TOPICS);
  assert.equal(new Set(lines.map((l) => l.id)).size, lines.length);
  for (const t of TOPICS) for (const [id, zh, jp] of t.items) assert.equal([...zh.replaceAll(' ', '')].length, jp.split(' ').length, id);
  const s = createFlow(lines, 0);
  for (const l of lines) for (const c of l.chars) assert.equal(submitFlow(s, c.syl, 0).type, 'correct');
  assert.ok(flowDone(s));
});

test('全对：直接结束，没有补考', () => {
  const s = flow();
  assert.equal(type(s, 'ngo ting jat faan gung').lineDone, true);
  assert.equal(type(s, 'hou gui', 60000).done, true);
  const sum = flowSummary(s);
  assert.equal(sum.accuracy, 1);
  assert.equal(sum.spm, 7);
  assert.equal(sum.missed.length, 0);
});

test('打错：留在原位，第二次揭晓答案，最后只补考那个词', () => {
  const s = flow();
  type(s, 'ngo ting');
  const w = submitFlow(s, 'yat', 0);
  assert.equal(w.type, 'wrong');
  assert.equal(w.trap, 'j-is-y');
  assert.deepEqual(w.parts, { initial: { text: 'y', ok: false }, final: { text: 'at', ok: true } });
  assert.equal(submitFlow(s, 'jak', 0).type, 'reveal');
  type(s, 'jat faan gung hou gui');
  assert.equal(flowDone(s), false);
  assert.equal(currentLine(s).retry, true);
  assert.deepEqual(currentLine(s).words, [{ zh: '聽日', jp: 'ting jat' }]);
  // 补考再错不会无限加题
  submitFlow(s, 'teng', 0);
  assert.equal(type(s, 'ting jat').done, true);
  const sum = flowSummary(s);
  assert.equal(sum.firstTry, 6);
  assert.equal(sum.total, 7);
  assert.deepEqual(sum.lines, [{ id: 'a', miss: 1, custom: false }, { id: 'b', miss: 0, custom: false }]);
  assert.equal(flowProgress(s), 1);
});

test('选句：偏向常错韵母，避开今天打过的', () => {
  const lines = ['x 去 heoi', 'y 好 hou', 'z 大 daai'].map((t) => { const [id, zh, jp] = t.split(' '); return toLine([id, zh, jp]); });
  const opt = { size: 1, today: '2026-01-02', random: () => 0 };
  assert.equal(pickLines({ ...emptyState(), confusions: { 'ui>eoi': 4 } }, lines, opt)[0].id, 'x');
  const seen = { x: { day: '2026-01-02', miss: 1 }, y: { day: '2026-01-02', miss: 0 } };
  assert.equal(pickLines({ ...emptyState(), confusions: { 'ui>eoi': 4 }, flow: seen }, lines, opt)[0].id, 'z');
});

test('结算：错词明天复习，到期的词打对就移除，关卡星级不变', () => {
  const s = flow();
  type(s, 'ngo ting yat jat faan gung hou gui ting jat');
  const state = { ...emptyState(), stars: { 'u1-1': 2 }, review: { 返工: { due: '2026-01-01', jp: 'faan gung' } } };
  const { state: next, gained } = applyFlow(state, flowSummary(s), ['j-is-y'], '2026-01-02');
  assert.deepEqual(next.review, { 聽日: { due: '2026-01-03', jp: 'ting jat' } });
  assert.deepEqual(next.stars, { 'u1-1': 2 });
  assert.deepEqual(next.flow, { a: { day: '2026-01-02', miss: 1 }, b: { day: '2026-01-02', miss: 0 } });
  assert.equal(next.trapHits['j-is-y'], 1);
  assert.equal(next.xpByDay['2026-01-02'], gained.xp);
  assert.equal(gained.streakStarted, true);
});

test('普通话声母：只算声母错，韵母照样判对', () => {
  assert.equal(parse('yat').initial, 'y');
  assert.equal(compareParts('zhi', 'zi').final.ok, true);
  assert.match(diagnose('yat', 'jat').line, /韵母 -at 啱咗/);
  assert.equal(parse('yu').final, 'yu');
});

test('指定韵母：优先出有这个音的句子', () => {
  const picked = pickLines(emptyState(), allLines(TOPICS), { size: 5, focus: ['oeng'], random: () => 0.5 });
  assert.ok(picked.every((l) => finalsOf(l).has('oeng')));
});

test('卡住看了提示：不算一次打对，要补考', () => {
  const s = flow();
  type(s, 'ngo');
  markHinted(s);
  markHinted(s); // 重复触发只记一次
  assert.equal(submitFlow(s, 'ting', 0).clean, false);
  type(s, 'jat faan gung hou gui');
  assert.deepEqual(currentLine(s).words, [{ zh: '聽日', jp: 'ting jat' }]);
});

test('限时局：第一次按键才开始计时，到点就结束，只统计打过的', () => {
  const s = createFlow([toLine(A), toLine(B)], 0, { limitMs: 60000 });
  assert.equal(timeLeft(s, 99999), 60000);
  submitFlow(s, 'ngo', 100000);
  submitFlow(s, 'teng', 100000);
  assert.equal(timeLeft(s, 130000), 30000);
  endFlow(s, 160000);
  assert.equal(submitFlow(s, 'ting', 160000).type, 'ignored');
  const sum = flowSummary(s);
  assert.equal(sum.total, 1);
  assert.equal(sum.spm, 1);
  assert.deepEqual(sum.lines, [{ id: 'a', miss: 1, custom: false }]);
});

test('自订文字：简体转繁体，按标点断句，多音字按词取音，不写进错题本', () => {
  assert.equal(toTraditional('聽日去里斯本'), '聽日去里斯本');
  const { items, skipped } = textToItems('我们去银行，行长 hello 出嚟喇！');
  assert.deepEqual(items.map(([, zh]) => zh.replaceAll(' ', '')), ['我們去銀行', '行長', '出嚟喇']);
  assert.equal(items[1][2], 'hong zoeng');
  assert.deepEqual(skipped, []);
  assert.deepEqual(textToItems('hello 123').items, []);

  const s = createFlow(items.map((it) => toLine(it, '自订', { custom: true })), 0);
  submitFlow(s, 'o', 0);
  for (const l of [...s.lines]) for (const c of l.chars) submitFlow(s, c.syl, 0);
  type(s, 'ngo');
  assert.ok(flowDone(s));
  const { state } = applyFlow(emptyState(), flowSummary(s), [], '2026-01-02');
  assert.deepEqual(state.review, {});
  assert.deepEqual(state.flow, {});
  assert.ok(state.xpByDay['2026-01-02'] > 0);
});

test('练法设置：默认字上注音，旧设置升级一次，之后自己改的会保留', () => {
  const withFlow = (flow) => ({ settings: { flow } });
  assert.equal(flowPrefs(withFlow(undefined)).hint, 'show');
  const up = flowPrefs(withFlow({ hint: 'stuck', round: 't60' }));
  assert.deepEqual([up.hint, up.round], ['show', 't60']);
  assert.equal(flowPrefs(withFlow({ ...up, hint: 'off' })).hint, 'off');
});
