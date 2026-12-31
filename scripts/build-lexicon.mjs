#!/usr/bin/env node
// 生成 src/data/lexicon.js：自订文字练习用的「字 → 粤拼」字典。
// 用法：把下面三个文件放进 .cache/，然后 node scripts/build-lexicon.mjs
//   jyut6ping3.chars.dict.yaml、jyut6ping3.words.dict.yaml（rime-cantonese，CC BY 4.0）
//   STCharacters.txt（OpenCC，Apache-2.0）
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(`.cache/${f}`, root), 'utf8').split(/\r?\n/);
const dict = (f) => {
  const lines = read(f);
  return lines.slice(lines.indexOf('...') + 1).filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t'));
};
const toneless = (s) => s.replace(/[1-6]/g, '');
const weight = (w) => (w ? parseFloat(w) : 100); // 没标权重的是默认读音
const common = (s) => /^[\u4e00-\u9fff]+$/.test(s);

// 每个字的首选读音；声调不同但拼写相同的合并
const best = new Map();
for (const [zh, jp, w] of dict('jyut6ping3.chars.dict.yaml')) {
  if (!jp || [...zh].length !== 1 || !common(zh)) continue;
  const cur = best.get(zh);
  if (!cur || weight(w) > cur.w) best.set(zh, { syl: toneless(jp), w: weight(w) });
}
const bySyl = {};
for (const [zh, { syl }] of best) bySyl[syl] = (bySyl[syl] ?? '') + zh;

// 只收读音和逐字首选读音不同的词（多音字、变音），其余查单字就够
const words = new Map();
for (const [zh, jp, w] of dict('jyut6ping3.words.dict.yaml')) {
  const n = [...zh].length;
  if (!jp || n < 2 || n > 3 || !common(zh)) continue;
  const cur = words.get(zh);
  if (!cur || weight(w) > cur.w) words.set(zh, { jp: toneless(jp), w: weight(w) });
}
// 字典里几个读音并列、第一个又不是常用义的，手动指定
for (const [zh, jp] of [['行長', 'hong zoeng']]) words.set(zh, { jp, w: 100 });
const special = [...words].filter(([zh, { jp }]) => {
  const syls = jp.split(' ');
  return syls.length === [...zh].length && [...zh].some((c, i) => best.get(c)?.syl !== syls[i]);
});

// 简体 → 繁体（取第一个候选）；本身也是繁体字的（如「后」「里」）只在整段是简体时才换
const simp = read('STCharacters.txt').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t')).filter(([s, t]) => common(s) && t);
const only = [], both = [];
const KEEP = '吃'; // 繁体文本也这样写，不换成异体字
for (const [s, t] of simp) {
  if (KEEP.includes(s)) continue;
  const list = t.split(' ');
  if (list[0] !== s && common(list[0])) (list.includes(s) ? both : only).push(s + list[0]);
}

writeFileSync(new URL('src/data/lexicon.js', root), `// 由 scripts/build-lexicon.mjs 生成，不要手改。
// 读音来自 rime-cantonese（CanCLID，CC BY 4.0，已去声调并精简）；简繁对照来自 OpenCC（Apache-2.0）。
export const READINGS = ${JSON.stringify(bySyl)};
export const WORDS = ${JSON.stringify(special.map(([zh, { jp }]) => zh + jp).join('|'))};
export const SIMP_ONLY = ${JSON.stringify(only.join(''))};
export const SIMP_BOTH = ${JSON.stringify(both.join(''))};
`);
console.log(`单字 ${best.size}，特殊词 ${special.length}，简体 ${only.length} + ${both.length}`);
