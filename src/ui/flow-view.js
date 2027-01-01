// 整句连打的界面：开局设置、打字画面、结算。存档和跳转由 app.js 通过 ctx 传进来。
import { TRAPS } from '../core/traps.js';
import { diagnose } from '../core/hint.js';
import {
  createFlow, submitFlow, flowSummary, flowProgress, flowDone, currentLine, currentChar,
  beginFlow, endFlow, markHinted, timeLeft, ROUNDS,
} from '../core/flow.js';
import { createScene } from './scene.js';
import { sfx, speak, vibrate } from './fx.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const STUCK_MS = 3500; // 「卡住先提示」：停这么久没动就先出声母，再过一会出全部

// ctx: { app, settings, prefs, limitMs, examples, resume, onPersist(run), onQuit(), onConfusion(pair) => 次数, onFinish({ sum, trapHits }) }
export function playFlow(lines, ctx) {
  const { app, prefs, resume = null } = ctx;
  const s = resume ? resume.s : createFlow(lines, Date.now(), { limitMs: ctx.limitMs, hint: prefs.hint });
  const trapHits = resume?.trapHits ?? [];
  if (resume) {
    s.startedAt = Date.now() - resume.elapsed; // 离开的时间不算进速度
    s.attempts = 0;
  }
  let slip = null;    // 刚打错的那次 { initial, final }，一开始重打就清掉
  let ghost = s.hint === 'show' ? 2 : 0; // 淡色提示：0 没有，1 只出声母，2 全部
  let coach = '';
  let typedLen = 0;   // 上一次画的字母数，用来只给新字母加动画
  let stuckTimer = 0;
  let clock = 0;
  let slipTimer = 0;

  const persist = () => {
    if (!flowDone(s)) ctx.onPersist({ kind: 'flow', levelId: null, s, trapHits, elapsed: s.started ? Date.now() - s.startedAt : 0, savedAt: Date.now() });
  };

  app.innerHTML = `
    <div class="ride">
      <div class="ride-scene"></div>
      <div class="ride-top">
        <button class="icon-btn" data-quit aria-label="退出">✕</button>
        <div class="ride-bar"><i></i></div>
        <div class="ride-combo"></div>
      </div>
      <div class="ride-panel" id="stage">
        <div class="ride-tag"></div>
        <div class="line-box"></div>
        <div class="coach" aria-live="polite"></div>
        <p class="upnext"></p>
        <input class="kbd" id="kbd" type="text" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="next" aria-label="粤拼输入">
        <p class="tap-hint">打完一个音节按空格。键盘没出来就点一下这里</p>
      </div>
    </div>`;
  const $ = (sel) => app.querySelector(sel);
  const input = $('#kbd'), box = $('.line-box'), combo = $('.ride-combo'), bar = $('.ride-bar i');
  const scene = createScene($('.ride-scene'), { from: s.sylCount });
  const focus = () => input.focus({ preventScroll: true });

  // ---------- 画面 ----------
  // fx: { stamp: 刚打对的位置, enter: 换了新句子, shake: 刚打错 }
  function letters(fx) {
    const { syl } = currentChar(s);
    const buf = input.value.toLowerCase();
    if (!buf && slip) {
      const part = (p) => (p.text ? `<span class="${p.ok ? 'right' : 'miss'}">${esc(p.text)}</span>` : '');
      return { cls: `bad ${fx.shake ? 'shake' : ''}`, html: part(slip.initial) + part(slip.final) };
    }
    const typed = [...buf].map((c, k) => {
      const off = s.hint === 'show' && c !== syl[k]; // 跟打模式逐个字母对，其余模式按空格才判
      return `<span class="k ${off ? 'miss' : ''} ${k >= typedLen ? 'new' : ''}">${esc(c)}</span>`;
    }).join('');
    const shown = ghost === 2 ? syl : ghost === 1 ? syl.match(/^(ng|gw|kw|[^aeiouy])?/)[0] || syl[0] : '';
    return { cls: 'active', html: `${typed}<i class="caret"></i><span class="ghost">${esc(shown.slice(buf.length))}</span>` };
  }

  function draw(fx = {}) {
    const line = currentLine(s);
    if (!line) return;
    if (!s.limitMs) bar.style.width = `${flowProgress(s) * 100}%`;
    combo.innerHTML = s.combo >= 2 ? `<b class="${fx.stamp !== undefined || fx.enter ? 'bump' : ''}">${s.combo}</b> 连击` : '';
    const main = s.lines.filter((l) => !l.retry).length;
    $('.ride-tag').textContent = line.retry ? '补考 · 只打刚才错的词' : s.limitMs ? line.topic : `${line.topic} · 第 ${s.line + 1}/${main} 句`;
    scene.sign(line.retry ? '補考' : line.topic);

    // 同一个词的字放在一组里，换行时不会拆开
    let i = 0;
    const html = line.words.map((w) => `<div class="word">${[...w.zh].map((ch) => {
      const at = i;
      i += 1;
      const { syl } = line.chars[at];
      const now = at === s.at ? letters(fx) : at < s.at ? { cls: 'ok', html: esc(syl) }
        : s.hint === 'show' ? { cls: 'ruby', html: esc(syl) } : { cls: 'blank', html: '' };
      const dots = ctx.settings.lengthHint && at >= s.at && !ghost
        ? `<span class="dots">${[...syl].map((_, k) => `<i class="${at === s.at && k < input.value.length ? 'on' : ''}"></i>`).join('')}</span>` : '';
      const state = at === s.at ? 'here' : at < s.at ? 'past' : '';
      return `<div class="col ${state} ${fx.stamp === at ? 'stamp' : ''}"><div class="slot ${now.cls}">${now.html}${dots}</div><div class="han">${esc(ch)}</div></div>`;
    }).join('')}</div>`).join('');

    if (fx.enter) {
      const old = box.querySelector('.line:not(.leave)');
      if (old) {
        // 旧句子全部变绿往左开走，新句子同时从右边进来，不用等
        old.querySelectorAll('.col').forEach((c, k) => {
          c.className = 'col past';
          c.querySelector('.slot').className = 'slot ok';
          c.querySelector('.slot').textContent = fx.enter.chars[k].syl;
        });
        old.className = 'line leave';
        setTimeout(() => old.remove(), 220);
      }
      box.insertAdjacentHTML('beforeend', `<div class="line enter">${html}</div>`);
    } else {
      const cur = box.querySelector('.line:not(.leave)');
      if (cur) cur.innerHTML = html;
      else box.innerHTML = `<div class="line">${html}</div>`;
    }
    typedLen = input.value.length;

    $('.coach').innerHTML = coach;
    const next = s.lines[s.line + 1];
    $('.upnext').innerHTML = next && !coach ? `下一句 <b>${esc(next.words.map((w) => w.zh).join(''))}</b>` : '';
  }

  // ---------- 卡住先提示 ----------
  function armHint(ms = STUCK_MS) {
    clearTimeout(stuckTimer);
    if (s.hint !== 'stuck' || !s.started || ghost === 2 || flowDone(s)) return;
    stuckTimer = setTimeout(() => {
      if (!input.isConnected || document.hidden) return;
      markHinted(s);
      ghost += 1;
      draw();
      persist();
      armHint(2000);
    }, ms);
  }

  // ---------- 判题 ----------
  function finish() {
    clearInterval(clock);
    clearTimeout(stuckTimer);
    input.blur();
    bar.style.width = '100%';
    setTimeout(() => ctx.onFinish({ sum: flowSummary(s), trapHits }), 520);
  }

  function onCorrect(ev) {
    slip = null;
    ghost = s.hint === 'show' ? 2 : 0;
    coach = '';
    typedLen = 0;
    scene.drive(ev.combo);
    if (ev.lineDone) {
      sfx.word(ev.combo);
      vibrate(15);
      scene.hop();
    } else sfx.syllable(ev.combo || 1);
    if (prefs.voice === 'word' && ev.wordDone) speak(ev.word.zh);
    if (prefs.voice === 'line' && ev.lineDone) speak(ev.line.words.map((w) => w.zh).join(''));
  }

  function onWrong(ev) {
    sfx.wrong();
    vibrate([30, 40, 30]);
    scene.brake();
    if (ev.trap) trapHits.push(ev.trap);
    slip = ev.parts;
    typedLen = 0;
    clearTimeout(slipTimer);
    // 注音模式：红色停一下就换回正确注音，方便照着重打
    if (s.hint === 'show') slipTimer = setTimeout(() => { if (slip && input.isConnected && !flowDone(s)) { slip = null; draw(); } }, 900);
    const d = diagnose(ev.typed, ev.answer, ctx.examples, ev.ch);
    const times = ev.type === 'wrong' && d.pair ? ctx.onConfusion(d.pair) : 0;
    const rule = ev.trap ? `<p class="rule-line">${esc(TRAPS[ev.trap].title)}</p>` : '';
    if (ev.type === 'reveal') {
      ghost = 2;
      coach = `<p class="note">正确是 <b>${esc(ev.answer)}</b></p><p class="note sub">${esc(d.reveal)}</p>`;
    } else {
      coach = `<p class="note">${esc(d.line)}</p>${rule}${times >= 2 ? `<p class="note mine">同一个错第 ${times} 次</p>` : ''}`;
    }
  }

  // 返回这次输入引起的动画
  function send(word) {
    const at = s.at;
    const ev = submitFlow(s, word);
    if (ev.type === 'ignored') return {};
    if (ev.type === 'correct') onCorrect(ev);
    else onWrong(ev);
    persist();
    if (ev.type !== 'correct') return { shake: true };
    if (ev.done) {
      const cols = box.querySelectorAll('.line:not(.leave) .col');
      const slot = cols[at]?.querySelector('.slot');
      if (slot) { slot.className = 'slot ok'; slot.textContent = ev.line.chars[at].syl; cols[at].className = 'col past stamp'; }
      finish();
    }
    return ev.lineDone ? { enter: ev.line } : { stamp: at };
  }

  input.addEventListener('input', () => {
    if (flowDone(s)) { input.value = ''; return; }
    if (input.value.trim()) beginFlow(s);
    // 打得快时一次 input 可能带几个音节，逐个判；打错了后面的就不算
    const parts = input.value.split(/\s+/);
    const rest = parts.pop();
    input.value = rest;
    let fx = {};
    for (const w of parts) {
      if (!w) continue;
      const leaving = fx.enter;
      fx = send(w);
      if (leaving && !fx.enter) fx.enter = leaving;
      if (flowDone(s)) return;
      if (fx.shake) { input.value = ''; break; }
    }
    if (input.value) slip = null;
    draw(fx);
    armHint();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (input.value) { input.value += ' '; input.dispatchEvent(new Event('input')); }
  });
  $('#stage').addEventListener('click', focus);
  $('.ride-scene').addEventListener('click', focus);
  $('[data-quit]').onclick = () => { clearInterval(clock); clearTimeout(stuckTimer); input.blur(); persist(); ctx.onQuit(); };

  if (s.limitMs) {
    const tick = () => {
      if (!input.isConnected) return clearInterval(clock);
      const left = timeLeft(s);
      bar.style.width = `${(left / s.limitMs) * 100}%`;
      bar.classList.toggle('low', left < 10000);
      if (left <= 0 && !flowDone(s)) { endFlow(s); finish(); }
    };
    clock = setInterval(tick, 200);
    tick();
  }
  persist();
  draw();
  focus();
}

// ---------- 结算 ----------
export function renderFlowResult({ app, sum, gained, weak, onAgain, onSetup, onHome }) {
  const badges = [];
  if (gained.goalReached) badges.push(['🎯', '今日目标完成！']);
  if (gained.streakStarted) badges.push(['🔥', gained.streak > 1 ? `连续 ${gained.streak} 日！` : '连胜开始！明天再嚟']);
  if (gained.newSpmRecord) badges.push(['⚡', `整句速度新纪录：每分钟 ${sum.spm} 个音节`]);
  const perfect = sum.total > 0 && sum.missed.length === 0;
  const custom = sum.lines.some((l) => l.custom);
  const time = `${Math.floor(sum.seconds / 60)} 分 ${sum.seconds % 60} 秒`;
  app.innerHTML = `
    <div class="ride-result">
      <div class="ride-scene"></div>
      <h1>${perfect ? '一个都冇错！' : sum.timed ? '夠鐘！' : '到站！'}</h1>
      <p class="lead">${sum.timed ? '' : `${sum.lines.length} 句 · `}${sum.total} 个音节 · ${time}</p>
      <div class="stats">
        <div class="stat"><b>${Math.round(sum.accuracy * 100)}%</b><small>一次打对</small></div>
        <div class="stat"><b>${sum.spm}</b><small>音节/分钟</small></div>
        <div class="stat xp"><b>+${gained.xp}</b><small>XP</small></div>
      </div>
      <div class="badges">${badges.map(([em, t]) => `<div class="badge gold"><span class="em">${em}</span>${esc(t)}</div>`).join('')}</div>
      ${sum.missed.length ? `<div class="missed"><h4>打错或者睇过提示嘅词${custom ? '' : '（未掌握嘅，明天会混入关卡练习）'}</h4><div class="ex">${sum.missed.map((w) => `<span>${esc(w.zh)}<code>${esc(w.jp)}</code></span>`).join('')}</div></div>` : ''}
      <div class="actions">
        <button class="btn" data-again>再来一局${weak.length ? ` <small>· 多练 ${weak.map((f) => `-${esc(f)}`).join(' ')}</small>` : ''}</button>
        <button class="btn ghost" data-setup>改练法</button>
        <button class="btn ghost" data-home>返回路线图</button>
      </div>
    </div>`;
  createScene(app.querySelector('.ride-scene')).sign(perfect ? '滿分' : '到站');
  app.querySelector('[data-again]').onclick = onAgain;
  app.querySelector('[data-setup]').onclick = onSetup;
  app.querySelector('[data-home]').onclick = onHome;
  sfx.finish(perfect ? 3 : 1);
  scrollTo(0, 0);
}

// ---------- 开局设置 ----------
// finals: [{ final, lines, miss, eg }]；onStart(prefs) 收到选好的练法
export function renderFlowSetup({ app, prefs: saved, finals, onSave, onStart, onHome }) {
  const p = { ...saved, finals: [...saved.finals] };
  const seg = (key, opts) => `<div class="seg" role="radiogroup">${opts.map(([v, t]) => `<button role="radio" aria-checked="${p[key] === v}" data-seg="${key}" data-v="${v}">${t}</button>`).join('')}</div>`;
  const HINTS = { stuck: '停低几秒，先淡淡出声母，再出全部。睇过提示嘅词会补考。', show: '每个字上面都有粤拼，照住打，错一个字母即刻变红。', off: '连错两次先会出答案。' };

  function draw() {
    app.innerHTML = `
      <div class="page-head"><button class="icon-btn" data-back aria-label="返回">←</button><h2>整句连打</h2></div>
      <div class="opt"><h3>练乜嘢</h3>${seg('source', [['auto', '自动'], ['finals', '指定韵母'], ['text', '自订文字']])}
        ${p.source === 'auto' ? '<p class="fine">优先出你最近常错的韵母、上次打错过的句子和未打过的句子。</p>' : ''}
        ${p.source === 'finals' ? `<p class="fine">最多拣 4 个。红色数字系你打错过嘅次数。</p><div class="finals">${finals.map((f) => `<button aria-pressed="${p.finals.includes(f.final)}" data-final="${f.final}"><b>-${f.final}</b><span>${esc(f.eg)}</span>${f.miss ? `<em>${f.miss}</em>` : ''}</button>`).join('')}</div>` : ''}
        ${p.source === 'text' ? `<textarea rows="5" placeholder="贴一段中文，简体繁体都得" aria-label="自订文字">${esc(p.text)}</textarea><p class="fine text-info">读音由字典自动标注，多音字可能有误，所以打错嘅词唔会写入错题本。</p>` : ''}</div>
      <div class="opt"><h3>一局几长</h3>${seg('round', ROUNDS)}${p.source === 'text' ? '<p class="fine">自订文字拣句数时，会由头打到尾。</p>' : ''}</div>
      <div class="opt"><h3>粤拼提示</h3>${seg('hint', [['show', '字上注音'], ['stuck', '卡住先出'], ['off', '唔提示']])}<p class="fine">${HINTS[p.hint]}</p></div>
      <div class="opt"><h3>朗读</h3>${seg('voice', [['off', '唔读'], ['word', '逐个词'], ['line', '整句']])}</div>
      <p class="fine err" role="alert"></p>
      <button class="btn" data-start>开始</button>`;
    app.querySelector('[data-back]').onclick = () => { onSave(p); onHome(); };
    app.querySelectorAll('[data-seg]').forEach((b) => (b.onclick = () => { p[b.dataset.seg] = b.dataset.v; onSave(p); draw(); }));
    app.querySelectorAll('[data-final]').forEach((b) => (b.onclick = () => {
      const f = b.dataset.final;
      p.finals = p.finals.includes(f) ? p.finals.filter((x) => x !== f) : [...p.finals, f].slice(-4);
      onSave(p);
      app.querySelectorAll('[data-final]').forEach((x) => x.setAttribute('aria-pressed', p.finals.includes(x.dataset.final)));
    }));
    const err = app.querySelector('.err');
    const area = app.querySelector('textarea');
    if (area) {
      // 字典较大，选了自订文字才载入；边输入边标音，按「开始」时就不用等（iOS 要在点击当下叫出键盘）
      const parse = async () => {
        p.text = area.value;
        try {
          const { textToItems } = await import('../core/text.js');
          if (p.text !== area.value) return;
          const { items, skipped } = textToItems(p.text);
          p.items = items;
          const info = app.querySelector('.text-info');
          if (items.length && info) info.textContent = `已拆成 ${items.length} 句${skipped.length ? `，查唔到读音要跳过：${skipped.join('')}` : ''}。读音由字典自动标注，多音字可能有误，所以打错嘅词唔会写入错题本。`;
          err.textContent = '';
          onSave(p);
        } catch { err.textContent = '字典载入唔到，请连上网络再试一次。'; }
      };
      area.addEventListener('input', parse);
      parse();
    }
    app.querySelector('[data-start]').onclick = () => {
      if (p.source === 'finals' && !p.finals.length) { err.textContent = '先拣最少一个韵母。'; return; }
      if (p.source === 'text' && !p.items?.length) { err.textContent = '先贴一段有中文嘅文字。'; return; }
      onSave(p);
      onStart();
    };
  }
  draw();
  scrollTo(0, 0);
}
