// 自订文字：把贴进来的一段中文切成练习句，并自动标粤拼（不带声调）。
import { READINGS, WORDS, SIMP_ONLY, SIMP_BOTH } from '../data/lexicon.js';

const MAX_LEN = 10; // 每句最多几个字，太长就在词的分界处断开
export const MAX_LINES = 40;

const charMap = new Map();
for (const [syl, list] of Object.entries(READINGS)) for (const ch of list) charMap.set(ch, syl);
const wordMap = new Map(WORDS.split('|').map((s) => {
  const i = s.search(/[a-z]/);
  return [s.slice(0, i), s.slice(i)];
}));
const pairs = (s) => new Map(s.match(/../gu).map((p) => [...p]));
const simpOnly = pairs(SIMP_ONLY), simpBoth = pairs(SIMP_BOTH);

export function toTraditional(text) {
  if (![...text].some((c) => simpOnly.has(c))) return text;
  return [...text].map((c) => simpOnly.get(c) ?? simpBoth.get(c) ?? c).join('');
}

// 一句话 → [{ zh, jp }]，优先匹配读音特殊的词，其余逐字查
export function annotate(text) {
  const cs = [...text];
  const out = [];
  for (let i = 0; i < cs.length;) {
    let hit = 0;
    for (const n of [3, 2]) {
      const w = cs.slice(i, i + n).join('');
      if (i + n <= cs.length && wordMap.has(w)) { out.push({ zh: w, jp: wordMap.get(w) }); hit = n; break; }
    }
    if (hit) { i += hit; continue; }
    if (charMap.has(cs[i])) out.push({ zh: cs[i], jp: charMap.get(cs[i]) });
    i += 1;
  }
  return out;
}

// 返回 { items: [[id, '词 词', 'jp jp']], skipped: 查不到读音的字 }
export function textToItems(raw) {
  const text = toTraditional(raw);
  const skipped = [...new Set([...text].filter((c) => /\p{Script=Han}/u.test(c) && !charMap.has(c)))];
  const items = [];
  for (const part of text.split(/[^\p{Script=Han}]+/u)) {
    let line = [], n = 0;
    const push = () => {
      if (n) items.push([`text-${items.length + 1}`, line.map((w) => w.zh).join(' '), line.map((w) => w.jp).join(' ')]);
      line = []; n = 0;
    };
    for (const w of annotate(part)) {
      const len = [...w.zh].length;
      if (n + len > MAX_LEN) push();
      line.push(w); n += len;
    }
    push();
  }
  return { items: items.slice(0, MAX_LINES), skipped };
}
