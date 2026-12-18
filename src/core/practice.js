import { parse } from './hint.js';
export const tails = {
  oe: ['直接停', '不加尾音', '像「靴」那样直接收住，写 oe。'],
  oeng: ['ng', '舌根鼻音', '舌根抬起，鼻音可以延续。像「香」，写 oe 加 ng。'],
  oek: ['k', '舌根急停', '舌根一挡就停，像「腳」，写 oe 加 k。'],
  eoi: ['i', '滑向 i', '像「去、水」那样，尾音滑向 i，写 eo 加 i。'],
  eon: ['n', '舌尖鼻音', '舌尖抵上齿龈，鼻音可以延续。像「春」，写 eo 加 n。'],
  eot: ['t', '舌尖急停', '舌尖一挡就停，像「出」，写 eo 加 t。'],
};
const words = `靴hoe 鋸goe 香hoeng 窗coeng 想soeng 薑goeng 兩loeng 常soeng 陽joeng 腳goek 藥joek 雀zoek 約joek 去heoi 水seoi 吹ceoi 居geoi 嘴zeoi 女neoi 對deoi 春ceon 信seon 準zeon 順seon 出ceot 術seot 律leot
茶caa 家gaa 花faa 媽maa 飯faan 翻faan 山saan 班baan 分fan 新san 身san 音jam 飲jam 心sam 金gam 三saam 衫saam 米mai 雞gai 細sai 低dai 買maai 街gaai 曬saai 帶daai 工gung 風fung 東dung 江gong 房fong 湯tong 冰bing 明ming 升sing 餅beng 鏡geng`;
export const db = Object.fromEntries(words.split(/\s+/).map((s) => [s[0], s.slice(1)]));
export const fin = (c) => parse(db[c]).final;
export function mix(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function schedule(last, ok, now) {
  if (!ok) return { stage: 0, due: now + 1 };
  if (last && last.due > now) return last;
  const stage = Math.min((last?.stage ?? 0) + 1, 3);
  return { stage, due: now + [0, 1, 3, 7][stage] };
}
export function selectPractice(mode, memo) {
  if (mode === 'tail') return [...'靴去香春腳出'];
  const group = (f, n = 1) =>
    mix(Object.keys(db).filter((c) => fin(c) === f))
      .sort((a, b) => (memo[a]?.due ?? 0) - (memo[b]?.due ?? 0))
      .slice(0, n);
  if (mode === 'past')
    return [
      ...group('aa', 2),
      ...['aan', 'an', 'am', 'aam', 'ai', 'aai', 'ung', 'ong', 'ing', 'eng'].flatMap((f) => group(f)),
    ];
  const first = !Object.keys(memo).some((c) => db[c] && tails[fin(c)]);
  if (first) return [...'靴香去鋸藥腳窗吹春出信術'];
  return Object.keys(tails).flatMap((f) => group(f, 2));
}
