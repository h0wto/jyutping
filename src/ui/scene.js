// 整句连打的街景：夜晚的唐楼街，一架小巴随着打字往前开。全部用 SVG 现画，没有图片素材。
// 三层景物按不同速度移动（远处慢、马路快），只在需要移动时才跑动画帧。

const TILE = 640;   // 每层一块景的宽度，画两块首尾相接循环
const GROUND = 122; // 马路上沿
const STEP = 46;    // 打对一个音节往前开多远

// 固定种子的伪随机，保证每次画出来的街景一样
function seeded(seed) {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
}

function skyline() {
  const rnd = seeded(7);
  let out = '', x = 0;
  while (x < TILE) {
    const w = Math.min(26 + rnd() * 34, TILE - x), h = 34 + rnd() * 50, top = GROUND - h;
    out += `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="#3b3157"/>`;
    for (let wy = top + 6; wy < GROUND - 30; wy += 8) {
      for (let wx = x + 5; wx < x + w - 6; wx += 8) if (rnd() > 0.62) out += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="3" height="4" fill="#f0c987" opacity=".55"/>`;
    }
    x += w;
  }
  return out;
}

// 直排招牌：[字, 颜色]
const sign = (x, y, text, color) => {
  const cs = [...text], h = cs.length * 13 + 7;
  return `<g class="neon"><path d="M${x + 9} ${y - 5}v5" stroke="#221c33" stroke-width="2"/>
    <rect x="${x}" y="${y}" width="18" height="${h}" rx="3" fill="#1d182b" stroke="${color}" stroke-width="1.8"/>
    ${cs.map((c, i) => `<text x="${x + 9}" y="${y + 14 + i * 13}" text-anchor="middle" font-size="11" font-weight="700" fill="${color}">${c}</text>`).join('')}</g>`;
};

function shops() {
  const rnd = seeded(23);
  const rows = [
    // x, 宽, 高, 墙色, 雨篷色, 店面灯光
    [0, 104, 84, '#8d5a5a', '#c8483a', '#ffd98f'],
    [104, 88, 70, '#5d7c78', '#e0a63a', '#ffe7b8'],
    [192, 118, 92, '#a07a4f', '#1f7f62', '#ffd98f'],
    [310, 92, 74, '#6d638f', '#c8483a', '#ffe7b8'],
    [402, 126, 88, '#7b8a5e', '#d9782f', '#ffd98f'],
    [528, 112, 78, '#94606f', '#1f7f62', '#ffe7b8'],
  ];
  const body = rows.map(([x, w, h, wall, awning, glow]) => {
    const top = GROUND - h;
    let g = `<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="${wall}"/><rect x="${x}" y="${top}" width="${w}" height="4" fill="#000" opacity=".22"/>`;
    for (let wy = top + 11; wy < GROUND - 42; wy += 21) {
      for (let wx = x + 9; wx < x + w - 16; wx += 22) {
        const lit = rnd() > 0.45;
        g += `<rect x="${wx}" y="${wy}" width="14" height="13" rx="1.5" fill="${lit ? '#ffdf9c' : '#2d2840'}"/><path d="M${wx + 7} ${wy}v13M${wx} ${wy + 6}h14" stroke="${wall}" stroke-width="1.2"/>`;
        if (rnd() > 0.7) g += `<rect x="${wx + 1}" y="${wy + 14}" width="9" height="5" rx="1" fill="#d9d3c4"/>`;
      }
    }
    g += `<rect x="${x + 6}" y="${GROUND - 26}" width="${w - 12}" height="26" fill="${glow}"/><rect x="${x + 6}" y="${GROUND - 9}" width="${w - 12}" height="9" fill="#5a3b2c"/>`;
    const n = Math.round((w - 4) / 10), sw = (w - 4) / n;
    for (let i = 0; i < n; i += 1) g += `<path d="M${(x + 2 + i * sw).toFixed(1)} ${GROUND - 33}h${sw.toFixed(1)}v8a${(sw / 2).toFixed(1)} 4 0 0 1 -${sw.toFixed(1)} 0z" fill="${i % 2 ? '#fff3dc' : awning}"/>`;
    return g;
  }).join('');
  const signs = sign(90, 46, '茶記', '#ff7a6b') + sign(178, 60, '文具', '#5fe3b2') + sign(296, 38, '日日粥', '#ffc94d')
    + sign(390, 56, '唱片', '#8fc7ff') + sign(514, 42, '士多', '#ff7a6b') + sign(622, 52, '剪髮', '#5fe3b2');
  return body + signs;
}

function road() {
  let out = `<rect y="${GROUND}" width="${TILE}" height="5" fill="#8c8697"/><rect y="${GROUND + 5}" width="${TILE}" height="30" fill="#2b2738"/>`;
  for (let x = 10; x < TILE; x += 64) out += `<rect x="${x}" y="${GROUND + 24}" width="32" height="3" rx="1.5" fill="#f3e3b5" opacity=".75"/>`;
  for (const x of [60, 380]) {
    out += `<path d="M${x} ${GROUND + 2}V66q0-8 8-8h12" fill="none" stroke="#1d182b" stroke-width="3"/><circle cx="${x + 21}" cy="60" r="4" fill="#ffe9ae"/><path d="M${x + 21} 62L${x + 2} ${GROUND + 4}h42z" fill="#ffe9ae" opacity=".12"/>`;
  }
  return out;
}

const BUS = `<svg class="bus" viewBox="0 0 104 54" width="104" height="54">
  <path class="beam" d="M99 34L150 24V48L99 40z" fill="#fff0b8"/>
  <g class="bus-body">
    <path d="M6 14Q6 6 14 6H78Q88 6 93 15L100 28Q101 30 101 33V41Q101 45 97 45H9Q6 45 6 42z" fill="#fff4dc"/>
    <path d="M6 15Q6 6 14 6H78Q86 6 91 12L92.500 15z" fill="#c8362a"/>
    <path d="M6 32H101V37H6z" fill="#0f8a58"/>
    <path d="M12 18H28V29H12zM32 18H48V29H32zM52 18H68V29H52z" fill="#ffd98f"/>
    <path d="M73 18H90L96 29H73z" fill="#bfe3ee"/>
    <circle cx="20" cy="25" r="3.400" fill="#4a3350"/><circle cx="59" cy="25" r="3.400" fill="#4a3350"/><circle cx="84" cy="25" r="3.400" fill="#3a2a40"/>
    <rect x="30" y="-1" width="38" height="13" rx="3" fill="#1d182b"/><text class="bus-sign" x="49" y="9" text-anchor="middle" font-size="9.500" font-weight="700" fill="#ffc94d"></text>
    <circle cx="98.500" cy="37" r="2.600" fill="#ffe9ae"/><rect class="brake" x="5" y="34" width="4" height="7" rx="1.500" fill="#ff4b3a"/>
  </g>
  ${[24, 80].map((x) => `<g transform="translate(${x} 45)"><circle r="8" fill="#17131f"/><g class="wheel"><circle r="4" fill="#cfc8bb"/><path d="M-4 0H4M0-4V4" stroke="#6f6878" stroke-width="1.400"/></g></g>`).join('')}
</svg>`;

const strip = (cls, art) => `<svg class="strip ${cls}" viewBox="0 0 ${TILE * 2} 152" width="${TILE * 2}" height="152"><g>${art}</g><g transform="translate(${TILE})">${art}</g></svg>`;

export function createScene(el, { from = 0 } = {}) {
  el.classList.add('scene');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<i class="moon"></i>${strip('far', skyline())}${strip('mid', shops())}${strip('near', road())}<i class="streaks"></i>${BUS}`;
  const layers = [['.far', 0.12], ['.mid', 0.45], ['.near', 1]].map(([sel, k]) => [el.querySelector(sel), k]);
  const wheels = [...el.querySelectorAll('.wheel')];
  const sign = el.querySelector('.bus-sign');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pos = from * STEP, target = pos, raf = 0;

  function paint() {
    for (const [layer, k] of layers) layer.style.transform = `translate3d(${-((pos * k) % TILE)}px,0,0)`;
    for (const w of wheels) w.style.transform = `rotate(${(pos * 7) % 360}deg)`;
  }
  function frame() {
    pos += (target - pos) * 0.09; // 起步快、停得软
    if (target - pos < 0.4) { pos = target; raf = 0; } else raf = requestAnimationFrame(frame);
    paint();
  }
  const pulse = (cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  paint();
  return {
    drive(combo = 0) {
      target += STEP;
      el.classList.toggle('fast', combo >= 10);
      if (still) { pos = target; paint(); return; }
      if (!raf) raf = requestAnimationFrame(frame);
    },
    hop() { pulse('hop'); },
    brake() { el.classList.remove('fast'); pulse('halt'); },
    sign(text) { sign.textContent = text; },
  };
}
