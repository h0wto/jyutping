import { db, fin, tails, mix, selectPractice, schedule } from './core/practice.js';
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js');
let confusions = {};
try {
  confusions = JSON.parse(localStorage.getItem('jyutping-daily:v1'))?.confusions ?? {};
} catch {}

const app = document.querySelector('#app'),
  notice = document.querySelector('#notice'),
  home = document.querySelector('#home');
const guide = `<div class="guide">
<div><b><code>oe</code> 组</b><p>直接收，或舌根收</p>
<div class="pair">靴 <small>直接停</small><code>h·oe</code></div>
<div class="pair">香 <small>舌根鼻音</small><code>h·oe·ng</code></div>
<div class="pair">腳 <small>舌根急停</small><code>g·oe·k</code></div></div>
<div><b><code>eo</code> 组</b><p>滑向 i，或舌尖收</p>
<div class="pair">去 <small>滑向 i</small><code>h·eo·i</code></div>
<div class="pair">春 <small>舌尖鼻音</small><code>c·eo·n</code></div>
<div class="pair">出 <small>舌尖急停</small><code>c·eo·t</code></div></div></div>`;
const contrasts = [
  ['aa', 'a', '茶 caa　家 gaa', '开口的「啊」直接收，写足两个 a。'],
  ['aan', 'an', '翻 faan　分 fan', '同样收 n，读「翻书」和「分开」，留意前面的元音。'],
  ['am', 'um', '音 jam　心 sam', '读「饮水」的「飲」，合唇收 m，前面写 a。'],
  ['ai', 'aai', '米 mai　買 maai', '连读「買米」，前一个写 aai，后一个写 ai。'],
  ['ung', 'ong', '工 gung　江 gong', '读「工人」和「江水」，两个都有 ng，留意中间的元音。'],
  ['ing', 'eng', '冰 bing　餅 beng', '读「冰」和「餅」，把两种韵母分开记。'],
];
const store = 'jyutping.practice06.independent.1';
let memo = {},
  writable = true;
try {
  memo = JSON.parse(localStorage.getItem(store) || '{}') || {};
  localStorage.setItem(store, JSON.stringify(memo));
} catch {
  writable = false;
}
function privacy() {
  notice.textContent =
    (writable ? '练习记录仅存于当前浏览器。' : '当前浏览器无法保存，记录只在本页有效。') +
    '专项复习单独记录，不改变关卡星级和打卡。';
}
function dateKey() {
  const d = new Date();
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}
const due = () =>
  Object.keys(db)
    .filter((c) => memo[c]?.due <= dateKey())
    .sort((a, b) => memo[a].due - memo[b].due);
function save(c, ok) {
  memo[c] = schedule(memo[c], ok, dateKey());
  try {
    localStorage.setItem(store, JSON.stringify(memo));
  } catch {
    writable = false;
    privacy();
  }
}
function overview() {
  home.textContent = '我的易错点 ↓';
  home.onclick = () => {
    const el = document.querySelector('details');
    el.open = true;
    el.scrollIntoView({ block: 'start' });
  };
  privacy();
  app.innerHTML = `<h1>先听收尾，再拼出来</h1>
 <p>慢读「靴、香、去」。同一个 <code>h</code> 开头，注意最后一刻嘴里做了什么。</p>
 ${guide}
 <p class="sub">在这组音里，<code>eoi</code> 就是 <code>eo + i</code>。中点只用来拆音，打字时省略。</p>
 <div class="stack">
 ${due().length ? '<button class="go" data-mode="review">到期复习<span>' + Math.min(12, due().length) + ' 字 →</span></button>' : ''}
 <button class="go" data-mode="tail">① 读出声，选收尾<span>6 字 →</span></button>
 <button data-mode="type">② 第 06 单元盲打<span>12 字 →</span></button>
 <button data-mode="past">③ 六组易错音<span>12 字 →</span></button></div>
 <details class="card"><summary>看主线易错记录和对照字</summary>
 <p class="sub">箭头左边是正确韵母，右边是常见误拼。次数来自本机主线练习的规则手册。</p>
 ${contrasts.map(([right, typed, ex, tip]) => `<div class="ex"><div class="row"><b>${right} → ${typed}</b><small>${Number(confusions[typed + '>' + right]) || 0} 次</small></div><code>${ex}</code><p class="sub">${tip}</p></div>`).join('')}</details>
 <p class="sub">盲打答错后会再考一次。隔天回来先复习，连续在到期日答对后，复习间隔从 1 天延长到 3 天、7 天。选收尾只作热身。</p>`;
  app.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => start(b.dataset.mode)));
  scrollTo(0, 0);
}
const labels = {
  tail: '读出声，选收尾',
  type: '第 06 单元盲打',
  past: '六组易错音',
  review: '到期复习',
  retry: '错字复测',
};
let mode, queue, total, count, correct, wrong, card, phase;
function start(m, list) {
  mode = m;
  const chosen = list ?? (m === 'review' ? due().slice(0, 12) : selectPractice(m, memo));
  queue = mix(chosen).map((c) => ({ c }));
  total = queue.length;
  count = correct = 0;
  wrong = [];
  home.textContent = '返回专项';
  home.onclick = overview;
  next();
}
function next() {
  if (!queue.length) return finish();
  card = queue.shift();
  phase = 'answer';
  const { c, retry } = card,
    tail = mode === 'tail';
  const context = {
    鋸: '鋸木',
    雀: '麻雀',
    術: '技術',
    信: '信封',
    腳: '腳步',
    吹: '吹風',
    律: '法律',
    分: '分開',
    茶: '飲茶',
    飲: '飲水',
    翻: '翻書',
    飯: '食飯',
    準: '準時',
    餅: '月餅',
    花: '花朵',
    低: '低頭',
    東: '東方',
    衫: '恤衫',
    曬: '曬太陽',
    薑: '生薑',
  };
  app.innerHTML = `<div class="row"><h2>${labels[mode]}</h2><small>${retry ? '错字再练' : count + 1 + ' / ' + total}</small></div><progress max="${total}" value="${count}"></progress>
 <div class="card"><div class="center sub">${tail ? '用粤语读一遍，怎样收尾？' : '用英文键盘打出整个音节，不用声调'}</div>
 <div class="prompt" lang="zh-Hant-HK">${c}</div>
 <div class="center sub" style="margin-bottom:12px">${context[c] ? '「' + context[c] + '」的「' + c + '」' : retry ? '这次试着自己想起来' : '&nbsp;'}</div>
 <div id="actions">${
   tail
     ? `<div class="grid">${Object.entries(tails)
         .map(([f, [a, b]]) => `<button data-final="${f}">${a}<small>${b}</small></button>`)
         .join('')}</div>`
     : '<form class="row"><input aria-label="粤拼" placeholder="粵拼" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" maxlength="12" enterkeyhint="done"><button class="go">确认</button></form><div class="center"><button class="link" id="skip">想不起来，看看拆法</button></div>'
 }</div>
 <div aria-live="polite" id="answer"></div></div>
 <p class="sub center" id="score">首次答对 ${correct} / ${count}　·　回练不重复计分</p>`;
  if (tail) app.querySelectorAll('[data-final]').forEach((b) => (b.onclick = () => grade(b.dataset.final)));
  else {
    const form = app.querySelector('form'),
      box = form.querySelector('input');
    const send = () => {
      const txt = box.value.toLowerCase().replace(/[^a-z]/g, '');
      if (txt) grade(txt);
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      send();
    };
    box.oninput = (e) => {
      if (!e.isComposing && /\s$/.test(box.value)) send();
    };
    document.querySelector('#skip').onclick = () => grade('');
    box.focus({ preventScroll: true });
  }
  scrollTo(0, 0);
}
function tip(c, typed) {
  const f = fin(c);
  if (tails[f]) {
    let explanation = tails[f][2];
    const seen = mode === 'tail' ? typed : typed.slice(1);
    if (seen !== f && tails[seen]) explanation += ' 刚才的韵母收尾是「' + tails[seen][0] + '」。';
    else if (f !== seen && (seen.replace(/^eo/, 'oe') === f || seen.replace(/^oe/, 'eo') === f))
      explanation = '收尾对了，o 和 e 的顺序反了。' + explanation;
    return explanation;
  }
  const i = ['aa', 'aan', 'am', 'ai', 'ung', 'ing'].indexOf(f);
  return i >= 0
    ? contrasts[i][3]
    : {
        an: '像「分 fan」一样短收 n。对比「翻 faan」。',
        aam: '像「三 saam」一样，张口再合唇，写 aam。',
        aai: '像「買 maai」一样，前面写 aa。对比「米 mai」。',
        ong: '对比「江 gong」和「工 gung」，这里和「江」同韵。',
        eng: '和「餅 beng」同韵。对比「冰 bing」。',
      }[f];
}
function grade(typed) {
  if (phase !== 'answer') return;
  phase = 'feedback';
  const { c, retry } = card,
    f = fin(c),
    answer = db[c],
    tail = mode === 'tail',
    ok = typed === (tail ? f : answer);
  if (!retry) {
    count++;
    if (ok) correct++;
    else {
      wrong.push(c);
      queue.splice(Math.min(3, queue.length), 0, { c, retry: true });
    }
    if (!tail) save(c, ok);
  }
  let msg = tip(c, typed);
  if (!ok && !tail && typed && (typed.slice(1) === f || typed === f))
    msg = '韵母已经对了。只要把声母换成 ' + answer[0] + '。';
  const entered = tail ? tails[typed][0] : typed;
  document.querySelector('#actions').innerHTML = '';
  document.querySelector('#answer').innerHTML =
    `<div class="feedback ${ok ? '' : 'bad'}"><h2>${ok ? '✓ 答对了' : entered ? '刚才答了 ' + entered : '记住这个音'}　${c} <code>${answer}</code></h2>
 <p><code>${answer[0]} + ${f}</code>　${msg}</p>
 <button class="go" id="next">${queue.length ? '下一字' : '看结果'} →</button></div>`;
  app.querySelector('progress').value = count;
  document.querySelector('#score').textContent = '首次答对 ' + correct + ' / ' + count + '　·　回练不重复计分';
  document.querySelector('#next').onclick = next;
}
document.addEventListener('keydown', (e) => {
  const b = document.querySelector('#next');
  if (b && !e.repeat && ['Enter', ' '].includes(e.key) && document.activeElement === document.body) {
    e.preventDefault();
    b.click();
  }
});
function finish() {
  phase = 'done';
  app.innerHTML = `<div class="card"><h2>${labels[mode]} · 首次答对</h2><div class="stat">${correct} / ${total}</div>
 ${wrong.length ? '<p>再读一遍，留意收尾。</p>' + wrong.map((c) => '<span class="chip">' + c + ' <code>' + db[c] + '</code></span>').join('') : '<p>这一轮全部一次打对了。</p>'}
 <p class="sub">${mode === 'tail' ? '现在把提示收起来，试试完整拼写。' : '回练不计入首次成绩。隔天再试，看能不能一次想起。'}</p></div>
 <div class="stack">
 ${wrong.length ? '<button class="go" id="retry">只打刚才错的字 →</button>' : ''}
 <button id="more">${mode === 'tail' ? '开始第 06 单元盲打' : mode === 'type' ? '练六组易错音' : '再练第 06 单元'} →</button>
 <button id="back">回到收尾对照表</button></div>
 <h2>最后试一句「我想出去」</h2><p>先读，再把「想、出、去」连起来打。</p>
 <details><summary>核对拼写</summary><p>我 <code>ngo</code>　想 <code>soeng</code>　出 <code>ceot</code>　去 <code>heoi</code></p><p class="sub">想收 ng，出收 t，去滑向 i。</p></details>`;
  if (wrong.length) document.querySelector('#retry').onclick = () => start('retry', wrong.slice());
  document.querySelector('#more').onclick = () => start(mode === 'type' ? 'past' : 'type');
  document.querySelector('#back').onclick = overview;
  scrollTo(0, 0);
}
overview();
