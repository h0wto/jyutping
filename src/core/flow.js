// 整句连打：一局连着打几句，中间不停顿；打错只补考那个词，不用整句重来。
// 纯逻辑，不碰 DOM。选句会偏向你最近常混淆的韵母和上次打错过的句子。
import { parse, FINALS } from './hint.js';
import { findTrap } from './traps.js';
import { normalize } from './session.js';
import { addDays, dayKey, streak, DAILY_GOAL_XP } from './progress.js';

// 回合设置，存在 state.settings.flow 里，下次开局直接沿用
export const DEFAULT_PREFS = {
  round: 'n8',      // n5 / n8 / n15 = 固定句数；t60 / t180 = 限时秒数
  v: 2,             // 设置版本：2 起默认字上注音
  hint: 'show',     // show = 每个字上面一直有注音；stuck = 卡住几秒先出；off = 连错两次才出
  source: 'auto',   // auto = 自动针对弱项；finals = 指定韵母；text = 自订文字
  finals: [],
  text: '',
  voice: 'off',     // off / word = 每个词打完读 / line = 整句打完读
};
export const ROUNDS = [['n5', '5 句'], ['n8', '8 句'], ['n15', '15 句'], ['t60', '1 分钟'], ['t180', '3 分钟']];
export function flowPrefs(state) {
  const saved = state.settings.flow;
  const prefs = { ...DEFAULT_PREFS, ...saved };
  // 旧设置里的「卡住先出」多半只是当时的默认值，升级时统一换成注音，之后再改会记住
  return saved && saved.v !== 2 ? { ...prefs, v: 2, hint: 'show' } : prefs;
}
export const roundLimit = (round) => (round[0] === 't' ? Number(round.slice(1)) * 1000 : 0);
export const roundSize = (round) => (round[0] === 't' ? 60 : Number(round.slice(1)));

const RETRY_LINE = 8; // 补考行每行最多几个音节

// [id, '我 啱啱 起身', 'ngo ngaam ngaam hei san'] → 带词分界的字列表
export function toLine([id, zh, jp], topic = '', extra = {}) {
  const syls = jp.split(' ');
  const words = [];
  const chars = [];
  for (const w of zh.split(' ')) {
    const list = [...w];
    const from = chars.length;
    list.forEach((ch) => chars.push({ ch, syl: syls[chars.length], word: words.length }));
    words.push({ zh: w, jp: syls.slice(from, from + list.length).join(' ') });
  }
  return { id, topic, words, chars, retry: false, ...extra };
}

export function allLines(topics) {
  return topics.flatMap((t) => t.items.map((it) => toLine(it, t.title)));
}

export const finalsOf = (line) => new Set(line.chars.map((c) => parse(c.syl).final));

// 从「打的韵母>正确韵母」的统计里，找出你最常打错的正确韵母。
export function weakFinals(state) {
  const out = {};
  for (const [pair, n] of Object.entries(state.confusions ?? {})) {
    const right = pair.split('>')[1];
    if (FINALS.has(right)) out[right] = (out[right] ?? 0) + n;
  }
  return out;
}

export function pickLines(state, lines, { size = 8, focus = [], today = dayKey(), random = Math.random } = {}) {
  const weak = weakFinals(state);
  const score = (line) => {
    const rec = state.flow?.[line.id];
    let v = random() * 1.5;
    if (!rec) v += 3 - line.chars.length * 0.25; // 没打过的优先，短句先出
    else {
      v += Math.min(rec.miss, 4) * 1.2;
      if (rec.day === today) v -= 8; // 今天打过的尽量不重复
    }
    let hit = 0;
    const finals = finalsOf(line);
    for (const f of finals) hit += Math.min(weak[f] ?? 0, 3);
    v += Math.min(hit, 6) * 0.6;
    return v + focus.filter((f) => finals.has(f)).length * 20; // 指定了韵母就先出有这些音的句子
  };
  return lines
    .map((line) => ({ line, v: score(line) }))
    .sort((a, b) => b.v - a.v)
    .slice(0, size)
    .map(({ line }) => line)
    .sort((a, b) => a.chars.length - b.chars.length); // 由短到长，先热手
}

// 声母、韵母分开判断，界面用来只标红打错的那一半。
export function compareParts(typed, answer) {
  const t = parse(typed), a = parse(answer);
  return {
    initial: { text: t.initial, ok: t.initial === a.initial },
    final: { text: t.final, ok: t.final === a.final },
  };
}

// limitMs > 0 是限时局：时间到就停，不补考。计时从第一次按键（startFlow）开始。
export function createFlow(lines, now = Date.now(), { limitMs = 0, hint = 'off' } = {}) {
  return {
    lines,
    limitMs,
    hint,
    started: false,
    ended: false,
    line: 0,
    at: 0,
    attempts: 0,
    combo: 0,
    maxCombo: 0,
    total: 0,     // 第一轮已经打完的音节数
    firstTry: 0,
    sylCount: 0,
    missed: [],   // [{ line, at }]：第一轮打错的音节
    startedAt: now,
    finishedAt: null,
  };
}

export const currentLine = (s) => s.lines[s.line] ?? null;
export const currentChar = (s) => currentLine(s)?.chars[s.at] ?? null;
export const flowDone = (s) => s.ended || s.line >= s.lines.length;

export function beginFlow(s, now = Date.now()) {
  if (s.started) return;
  s.started = true;
  s.startedAt = now;
}

export function timeLeft(s, now = Date.now()) {
  return s.started ? Math.max(0, s.limitMs - (now - s.startedAt)) : s.limitMs;
}

export function endFlow(s, now = Date.now()) {
  s.ended = true;
  s.finishedAt = now;
}

// 卡住要看提示的音节也算没掌握，要补考
export function markHinted(s) {
  if (s.attempts > 0 || !currentChar(s)) return;
  s.attempts = 1;
  s.combo = 0;
  if (!currentLine(s).retry) s.missed.push({ line: s.line, at: s.at });
}

export function flowProgress(s, now = Date.now()) {
  if (s.limitMs) return 1 - timeLeft(s, now) / s.limitMs;
  const all = s.lines.reduce((n, l) => n + l.chars.length, 0);
  const done = s.lines.slice(0, s.line).reduce((n, l) => n + l.chars.length, 0) + s.at;
  return all ? done / all : 0;
}

export function missedWords(s) {
  const seen = new Map();
  for (const { line, at } of s.missed) {
    const l = s.lines[line];
    const w = l.words[l.chars[at].word];
    seen.set(w.zh, w);
  }
  return [...seen.values()];
}

// 把打错的词拼成一两行补考，排在最后。
function retryLines(s) {
  const out = [];
  let zh = [], jp = [], n = 0;
  const push = () => {
    if (n) out.push({ ...toLine([`retry-${out.length + 1}`, zh.join(' '), jp.join(' ')], '補考'), retry: true });
    zh = []; jp = []; n = 0;
  };
  for (const w of missedWords(s)) {
    const len = [...w.zh].length;
    if (n + len > RETRY_LINE) push();
    zh.push(w.zh); jp.push(w.jp); n += len;
  }
  push();
  return out;
}

// 返回 { type: 'correct' | 'wrong' | 'reveal' | 'ignored', ... }
export function submitFlow(s, raw, now = Date.now()) {
  const line = currentLine(s), cur = currentChar(s);
  const typed = normalize(raw);
  if (flowDone(s) || !cur || !typed) return { type: 'ignored' };
  beginFlow(s, now);

  if (typed === cur.syl) {
    const clean = s.attempts === 0;
    s.combo = clean ? s.combo + 1 : 0;
    s.maxCombo = Math.max(s.maxCombo, s.combo);
    s.sylCount += 1;
    if (!line.retry) s.total += 1;
    if (clean && !line.retry) s.firstTry += 1;
    s.attempts = 0;
    const word = line.words[line.chars[s.at].word];
    const wordDone = line.chars[s.at + 1]?.word !== line.chars[s.at].word;
    s.at += 1;
    const lineDone = s.at >= line.chars.length;
    if (lineDone) {
      s.line += 1;
      s.at = 0;
      if (flowDone(s) && !line.retry && !s.limitMs) s.lines.push(...retryLines(s));
      if (flowDone(s)) s.finishedAt = now;
    }
    return { type: 'correct', clean, combo: s.combo, word, wordDone, lineDone, line, done: flowDone(s) };
  }

  s.attempts += 1;
  s.combo = 0;
  if (s.attempts === 1 && !line.retry) s.missed.push({ line: s.line, at: s.at });
  return {
    type: s.attempts >= 2 ? 'reveal' : 'wrong',
    typed,
    answer: cur.syl,
    ch: cur.ch,
    trap: findTrap(typed, cur.syl),
    parts: compareParts(typed, cur.syl),
  };
}

export function flowSummary(s) {
  const ms = (s.finishedAt ?? Date.now()) - s.startedAt;
  const missPerLine = {};
  for (const { line } of s.missed) {
    const { id } = s.lines[line];
    missPerLine[id] = (missPerLine[id] ?? 0) + 1;
  }
  // 限时局没打到的句子不算；打到一半的算
  const visited = s.lines.filter((l, i) => !l.retry && (i < s.line || (i === s.line && s.at > 0)));
  return {
    guided: s.hint === 'show',
    timed: s.limitMs > 0,
    total: s.total,
    firstTry: s.firstTry,
    accuracy: s.total ? s.firstTry / s.total : 0,
    maxCombo: s.maxCombo,
    spm: Math.round(s.sylCount / Math.max(ms / 60000, 1 / 60)),
    seconds: Math.round(ms / 1000),
    lines: visited.map((l) => ({ id: l.id, miss: missPerLine[l.id] ?? 0, custom: Boolean(l.custom) })),
    missed: missedWords(s),
    typedWords: s.lines.filter((l, i) => !l.retry && i < s.line).flatMap((l) => l.words.map((w) => w.zh)),
  };
}

// 每 4 个一次打对的音节 1 分，每 10 连击 1 分，打完再加 5。
export function flowXp(sum) {
  return Math.floor(sum.firstTry / 4) + Math.floor(sum.maxCombo / 10) + 5;
}

// 合并一局结果。打错的词进错题本，明天混进关卡练习；到期的词在句子里一次打对就移除。
// 关卡的星级和「掌握」不受影响。
export function applyFlow(state, sum, trapHits = [], today = dayKey()) {
  const next = structuredClone(state);
  next.flow ??= {};
  for (const { id, miss, custom } of sum.lines) if (!custom) next.flow[id] = { day: today, miss };

  const missed = new Set(sum.missed.map((w) => w.zh));
  const custom = sum.lines.some((l) => l.custom); // 自动标的读音可能有误，不写进错题本
  // 一直看着答案跟打的，不能当作记住了
  for (const zh of sum.guided || custom ? [] : sum.typedWords) {
    if (!missed.has(zh) && next.review[zh]?.due <= today) delete next.review[zh];
  }
  for (const w of custom ? [] : sum.missed) {
    if (next.mastered[w.zh]) continue; // 和关卡一致：掌握过的词偶尔手滑不算
    next.review[w.zh] = { due: addDays(today, 1), jp: w.jp };
  }
  for (const id of trapHits) next.trapHits[id] = (next.trapHits[id] ?? 0) + 1;

  const xp = flowXp(sum);
  const before = next.xpByDay[today] ?? 0;
  next.xpByDay[today] = before + xp;
  const prevSpm = next.flowBest ?? 0;
  next.flowBest = Math.max(prevSpm, sum.spm);

  return {
    state: next,
    gained: {
      xp,
      newSpmRecord: prevSpm > 0 && sum.spm > prevSpm,
      streakStarted: !before,
      streak: streak(next, today),
      goalReached: before < DAILY_GOAL_XP && next.xpByDay[today] >= DAILY_GOAL_XP,
    },
  };
}
