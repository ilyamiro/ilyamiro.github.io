import { GLYPHS, layout, sample, tex, num, piFrac, D2R } from './glyphs.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const COLORS = ['#e5625c', '#4d9ae6', '#5cbd6c', '#9a7ae6', '#f39c4a', '#40c3c0'];
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ASC = 9.6, DESC = 4.4; // text-unit padding above the baseline / below the last baseline
const mobile = () => innerWidth < 900;

// unit = px per font unit, sw = stroke px, ls = letter spacing, lh = line height (units)
// total/s0/s1 = glyph stagger budget, base/per = stroke duration (ms, ms per unit), camW = graph zoom
const SIZES = {
  hero:  { unit: 13,   mob: 1,   sw: 3,  ls: 2,   lh: 15, fit: true, total: 1500, s0: 90, s1: 200, base: 140, per: 30, camW: 64 },
  h:     { unit: 5,    mob: .8,  sw: 1.9,  ls: 1.9, lh: 15, total: 800,  s0: 60, s1: 140, base: 90, per: 16, camW: 44 },
  h3:    { unit: 3.1,  mob: .9,  sw: 1.6,  ls: 1.8, lh: 15, total: 800,  s0: 40, s1: 110, base: 70, per: 12, camW: 38 },
  body:  { unit: 2.2,  mob: .95, sw: 1.35, ls: 1.7, lh: 16, total: 3400, s0: 9,  s1: 60,  base: 60, per: 8,  camW: 34 },
  small: { unit: 1.75, mob: 1,   sw: 1.15, ls: 1.7, lh: 16, total: 1700, s0: 12, s1: 60,  base: 50, per: 7,  camW: 34 },
};

// ---------- glyph helpers for small drawn labels (svg + canvas) ----------
const gcache = {};
function glyphLines(ch) {
  if (!(ch in gcache)) gcache[ch] = GLYPHS[ch] ? { w: GLYPHS[ch][0], lines: GLYPHS[ch][1].map(sample) } : null;
  return gcache[ch];
}
function textLines(str, ls = 1.8) {
  const out = [];
  let x = 0;
  for (const ch of str) {
    if (ch === ' ') { x += 4.4; continue; }
    const g = glyphLines(ch);
    if (!g) { x += 2; continue; }
    for (const l of g.lines) out.push(l.map(([a, b]) => [a + x, b]));
    x += g.w + ls;
  }
  return { lines: out, w: x - ls };
}
// svg path for a label with its baseline at (x, y) in px
function labelPath(str, x, y, u) {
  return textLines(str).lines.map((l) => l.map(([a, b], i) => `${i ? 'L' : 'M'}${(x + a * u).toFixed(1)} ${(y - b * u).toFixed(1)}`).join('')).join('');
}
const strokeCount = (s) => layout(s, Infinity, 1, 1).strokes.length;

// ---------- text blocks ----------
const blocks = [...document.querySelectorAll('.tb')].map((el, i) => ({
  el, i, text: el.textContent.replace(/\s+/g, ' ').trim(), size: el.dataset.size || 'body', state: 'idle',
}));
const sections = [...document.querySelectorAll('section[id]')];

function build(b) {
  const S = SIZES[b.size];
  const avail = b.el.clientWidth || 300;
  let unit = S.unit * (mobile() ? S.mob : 1);
  if (S.fit) unit = Math.min(unit, (avail - 8) / (layout(b.text, Infinity, S.ls, S.lh).widths[0] + 2));
  const pad = 2 * unit;
  const lo = layout(b.text, (avail - pad) / unit, S.ls, S.lh);
  const wMax = Math.max(...lo.widths);
  const W = Math.ceil(wMax * unit + pad * 2), H = Math.ceil((ASC + (lo.lines - 1) * S.lh + DESC) * unit);
  const X = (x) => (pad + x * unit).toFixed(1), Y = (y) => ((ASC - y) * unit).toFixed(1);

  let paths = '';
  b.strokes = lo.strokes.map((s, j) => {
    const pts = sample(s.prim), cum = [0];
    let len = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(([x, y], q) => {
      if (q) cum.push((len += Math.hypot(x - pts[q - 1][0], y - pts[q - 1][1])));
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    });
    const c = COLORS[(b.i * 5 + j) % COLORS.length];
    let d, w = S.sw;
    if (s.prim.k === 'P') { // a dot: a tiny circle whose stroke fills it in
      const rd = S.sw * 1.05, r = rd / 2, cx = +X(s.prim.x), cy = +Y(s.prim.y);
      d = `M${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}`;
      w = rd;
    } else d = pts.map(([x, y], q) => `${q ? 'L' : 'M'}${X(x)} ${Y(y)}`).join('');
    paths += `<path d="${d}" pathLength="1" stroke-width="${w}" style="--c:${c}"/>`;
    return { pts, cum, len: Math.max(len, 0.5), gi: s.gi, c, bb: [x0, y0, x1, y1], html: tex(s.prim) };
  });
  if (b.el.tagName === 'A') paths += `<path class="ul" d="M${X(0)} ${Y(-2.2)}L${X(wMax)} ${Y(-2.2)}" pathLength="1" stroke-width="${S.sw}"/>`;

  const ml = b.el.classList.contains('right') ? `margin-right:${-pad}px` : `margin-left:${-pad}px`;
  const sr = document.createElement('span');
  sr.className = 'sr';
  sr.textContent = b.text;
  b.el.replaceChildren(sr);
  b.el.insertAdjacentHTML('beforeend', `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" style="${ml}">${paths}</svg>`);
  b.paths = [...b.el.querySelectorAll('svg path:not(.ul)')];
  b.glyphs = lo.glyphCount;
  const bot = -(lo.lines - 1) * S.lh - 3.5;
  b.bbox = { x: 0, y: bot, w: wMax, h: 8 - bot };
}

let nextFree = 0;
function start(b, now = performance.now()) {
  if (!b || b.state !== 'idle') return;
  const S = SIZES[b.size];
  b.state = 'drawing';
  let t0 = Math.max(now + 60, nextFree - 350);
  if (t0 - now > 1400) t0 = now + 60; // don't make people wait if they scroll fast
  b.t0 = t0;
  const stag = clamp(S.total / Math.max(1, b.glyphs), S.s0, S.s1);
  let end = 0, g = -1, off = 0;
  b.strokes.forEach((s, j) => {
    if (s.gi !== g) { g = s.gi; off = 0; }
    s.t = g * stag + off;
    s.d = S.base + s.len * S.per;
    off += s.d * 0.7;
    end = Math.max(end, s.t + s.d);
    const delay = t0 - now + s.t;
    if (!REDUCE) b.paths[j].style.animation = `draw ${s.d}ms cubic-bezier(.5,.1,.3,1) ${delay}ms forwards, ink 1800ms ease-out ${delay}ms both`;
  });
  b.end = end;
  b.emit = 0;
  nextFree = t0 + end;
  if (REDUCE) return finish(b);
  b.timer = setTimeout(() => finish(b), t0 - now + end + 1900);
}
function finish(b) {
  clearTimeout(b.timer);
  b.state = 'done';
  b.el.classList.add('done');
  b.paths?.forEach((p) => (p.style.animation = ''));
}

// ---------- the integral ----------
let ig = null;
function integralCount() {
  return 5 + strokeCount('∞') + strokeCount('0') + sections.reduce((s, _, i) => s + 1 + strokeCount(String(i + 1).padStart(2, '0')), 0);
}
function buildIntegral() {
  const host = $('#integral');
  const H = $('.col').offsetHeight;
  host.style.height = H + 'px';
  const m = mobile();
  const P = m ? { xc: 32, A: 3, r: 16, wm: 3.4, wj: 1.6, wt: 1.2, ball: 3.4, top: 26, lu: 1.6 }
              : { xc: 96, A: 9, r: 42, wm: 7, wj: 2.8, wt: 2, ball: 6.2, top: 36, lu: 2.6 };
  const y0 = P.top + P.r, y1 = H - P.top - P.r;
  const stemX = (y) => P.xc + P.A * Math.cos(Math.PI * clamp((y - y0) / (y1 - y0), 0, 1));
  const C = [];
  const cx1 = P.xc + P.A + P.r, cx2 = P.xc - P.A - P.r;
  for (let i = 0; i <= 48; i++) { // top hook: tip → stem
    const u = i / 48, th = (-35 + 215 * u) * D2R;
    C.push([cx1 + P.r * Math.cos(th), y0 - P.r * Math.sin(th), P.wt + (P.wj - P.wt) * u]);
  }
  const n = Math.max(60, Math.ceil((y1 - y0) / 8));
  for (let i = 1; i <= n; i++) { // stem: x = c + A cos(πs), width = wj + (wm - wj) sin(πs)
    const s = i / n;
    C.push([P.xc + P.A * Math.cos(Math.PI * s), y0 + (y1 - y0) * s, P.wj + (P.wm - P.wj) * Math.sin(Math.PI * s)]);
  }
  for (let i = 1; i <= 48; i++) { // bottom hook: stem → tip
    const u = i / 48, th = -215 * u * D2R;
    C.push([cx2 + P.r * Math.cos(th), y1 - P.r * Math.sin(th), P.wj + (P.wt - P.wj) * u]);
  }
  const left = [], right = [];
  C.forEach((p, i) => {
    const a = C[Math.max(0, i - 1)], b = C[Math.min(C.length - 1, i + 1)];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0];
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    left.push(`${(p[0] + nx * p[2] / 2).toFixed(1)} ${(p[1] + ny * p[2] / 2).toFixed(1)}`);
    right.push(`${(p[0] - nx * p[2] / 2).toFixed(1)} ${(p[1] - ny * p[2] / 2).toFixed(1)}`);
  });
  const t1 = C[0], t2 = C[C.length - 1];
  const shape = `<path d="M${left.join('L')}L${right.reverse().join('L')}Z"/>` +
    `<circle cx="${t1[0].toFixed(1)}" cy="${t1[1].toFixed(1)}" r="${P.ball}"/><circle cx="${t2[0].toFixed(1)}" cy="${t2[1].toFixed(1)}" r="${P.ball}"/>`;

  // limits of integration, drawn with the formula font
  const lims = `<path class="lim" d="${labelPath('∞', P.xc + P.A + 2 * P.r + 10, P.top + 6 * P.lu, P.lu)}"/>` +
    `<path class="lim" d="${labelPath('0', P.xc - P.A + P.wm + 8, y1 + P.r + 2, P.lu)}"/>`;

  // section ticks
  const mainTop = $('.col').getBoundingClientRect().top;
  let ticks = '';
  sections.forEach((sec, i) => {
    const h = sec.querySelector('h2');
    const r = h.getBoundingClientRect();
    const y = r.top - mainTop + r.height * 0.55;
    const x = stemX(y) + P.wm / 2 + (m ? 5 : 9);
    const len = m ? 9 : 16;
    ticks += `<a href="#${sec.id}" aria-label="${sec.id}"><rect x="${x - 4}" y="${y - 14}" width="${len + 40}" height="28" fill="transparent" stroke="none"/>` +
      `<path class="tick" d="M${x.toFixed(1)} ${y.toFixed(1)}L${(x + len).toFixed(1)} ${y.toFixed(1)}"/>` +
      (m ? '' : `<path class="tick" d="${labelPath(String(i + 1).padStart(2, '0'), x + len + 7, y + 4.5, 1.15)}"/>`) + `</a>`;
  });

  const W = 260;
  host.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <clipPath id="rv"><rect id="rvr" x="-40" y="-40" width="${W + 80}" height="0"/></clipPath>
      <linearGradient id="ig" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${H}">
        <stop offset="0" stop-color="#f1ebdf"/><stop offset=".5" stop-color="#dfe5f2"/><stop offset="1" stop-color="#f0e1d3"/>
      </linearGradient>
      <radialGradient id="glow"><stop offset="0" stop-color="#f39c4a" stop-opacity=".9"/><stop offset=".35" stop-color="#f39c4a" stop-opacity=".25"/><stop offset="1" stop-color="#f39c4a" stop-opacity="0"/></radialGradient>
    </defs>
    <g fill="#fff" opacity=".05">${shape}</g>
    <g opacity=".12" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round">${lims}${ticks.replace(/<a[^>]*>|<\/a>|<rect[^>]*\/>/g, '')}</g>
    <g clip-path="url(#rv)">
      <g fill="url(#ig)">${shape}</g>
      <g fill="none" stroke="#ece7dd" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${lims}</g>
      <g fill="none" stroke="#ece7dd" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" style="--x:0">${ticks}</g>
    </g>
    <g id="pen"><circle r="${m ? 12 : 22}" fill="url(#glow)"/><circle r="${m ? 1.6 : 2.4}" fill="#fff"/></g>
  </svg>`;
  ig = { rect: host.querySelector('#rvr'), pen: host.querySelector('#pen'), stemX, y0, y1, H, P };
}

let reveal = 0;
function updateIntegral(dt) {
  if (!ig) return;
  const vh = innerHeight, max = Math.max(1, document.documentElement.scrollHeight - vh);
  const prog = clamp(scrollY / max, 0, 1);
  const target = Math.min(ig.H + 80, scrollY + vh * (0.72 + 0.28 * prog ** 3) + prog ** 6 * 80);
  reveal = REDUCE ? target : reveal + (target - reveal) * (1 - Math.exp(-dt / 1000 * 3.2));
  ig.rect.setAttribute('height', (reveal + 40).toFixed(1));
  const y = clamp(reveal, ig.y0, ig.y1);
  ig.pen.setAttribute('transform', `translate(${ig.stemX(y).toFixed(1)} ${y.toFixed(1)})`);
  ig.pen.style.opacity = reveal > ig.y1 + 4 ? 0 : 1;
}

// formulas of the integral itself, shown first in the panel (1 unit = 10px, y up)
function integralFormulas() {
  const { P, y0, y1 } = ig, k = (v) => num(v / 10), t = '<i>t</i>', y = '<i>y</i>';
  return [
    `(${k(P.xc + P.A + P.r)} + ${k(P.r)} cos ${t}, −${k(y0)} + ${k(P.r)} sin ${t}) <span class="r">{${piFrac(-35)} ≤ ${t} ≤ π}</span>`,
    `<i>x</i> = ${k(P.xc)} + ${k(P.A)} cos(π(−${y} − ${k(y0)}) / ${k(y1 - y0)}) <span class="r">{−${k(y1)} ≤ ${y} ≤ −${k(y0)}}</span>`,
    `<i>w</i>(<i>s</i>) = ${num(P.wj)} + ${num(P.wm - P.wj)} sin(π<i>s</i>) <span class="r">{0 ≤ <i>s</i> ≤ 1}</span>`,
    `(${k(P.xc - P.A - P.r)} + ${k(P.r)} cos ${t}, −${k(y1)} + ${k(P.r)} sin ${t}) <span class="r">{${piFrac(-215)} ≤ ${t} ≤ 0}</span>`,
  ].map((html, i) => ({ html, c: COLORS[(i + 3) % COLORS.length] }));
}

// ---------- formula feed ----------
const list = $('#fx-list'), countEl = $('#fx-count');
const queue = [];
let plotted = 0, lastRow = 0, focus = null;

function pickFocus(now) {
  let f = null;
  for (const b of blocks) if (b.state === 'drawing' && b.t0 <= now && (!f || b.t0 > f.t0)) f = b;
  if (f) focus = f;
  return focus;
}
function feed(now) {
  const f = focus;
  if (f && f.state === 'drawing') {
    while (f.emit < f.strokes.length && f.t0 + f.strokes[f.emit].t <= now) {
      const s = f.strokes[f.emit++];
      queue.push({ html: s.html, c: s.c, n: ++plotted });
    }
  }
  if (queue.length > 12) queue.splice(0, queue.length - 12);
  if (queue.length && now - lastRow > 55) {
    const s = queue.shift();
    const r = document.createElement('div');
    r.className = 'row';
    r.innerHTML = `<span class="n">${s.n ?? ++plotted}</span><span class="sw" style="--c:${s.c}"></span><span class="fx">${s.html}</span>`;
    list.append(r);
    while (list.children.length > 34) list.firstElementChild.remove();
    countEl.textContent = plotted;
    lastRow = now;
  }
}

// ---------- graph pane: a viewport that follows the pen ----------
const gc = $('#graph'), gx = gc.getContext('2d');
let GW = 0, GH = 0, gdpr = 1;
const cam = { x: 20, y: 3, w: 70 };
function sizeGraph() {
  const r = gc.getBoundingClientRect();
  gdpr = Math.min(2, devicePixelRatio || 1);
  GW = r.width; GH = r.height;
  gc.width = Math.round(GW * gdpr); gc.height = Math.round(GH * gdpr);
}
function pointAt(s, p) {
  const L = p * s.len, { pts, cum } = s;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < L) i++;
  const a = cum[i - 1], b = cum[i], u = b > a ? clamp((L - a) / (b - a), 0, 1) : 1;
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u];
}
function partial(s, p, X, Y) {
  const L = p * s.len, { pts, cum } = s;
  gx.beginPath();
  gx.moveTo(X(pts[0][0]), Y(pts[0][1]));
  for (let i = 1; i < pts.length; i++) {
    if (cum[i] <= L) gx.lineTo(X(pts[i][0]), Y(pts[i][1]));
    else {
      const u = (L - cum[i - 1]) / (cum[i] - cum[i - 1]);
      gx.lineTo(X(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u), Y(pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u));
      break;
    }
  }
  gx.stroke();
}
function canvasLabel(str, x, y, u) {
  gx.beginPath();
  for (const l of textLines(str).lines) l.forEach(([a, b], i) => (i ? gx.lineTo : gx.moveTo).call(gx, x + a * u, y - b * u));
  gx.stroke();
}
const fmt = (v) => num(v).replace('−', '-');

function graph(now, dt) {
  if (!GW) return;
  const f = focus;
  let tx = cam.x, ty = cam.y, tw = cam.w, pen = null;
  if (f) {
    if (f.state === 'drawing' && f.emit > 0) {
      const s = f.strokes[f.emit - 1];
      pen = pointAt(s, clamp((now - f.t0 - s.t) / s.d, 0, 1));
      tx = pen[0]; ty = pen[1] + 1.5; tw = SIZES[f.size].camW;
    } else if (f.state === 'done') {
      const bb = f.bbox;
      tw = Math.max(bb.w + 12, (bb.h + 12) * (GW / GH), 26);
      tx = bb.x + bb.w / 2; ty = bb.y + bb.h / 2;
    }
  }
  const k = 1 - Math.exp(-dt / 1000 * 2.4);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.w *= Math.pow(tw / cam.w, k * 0.8);

  const s = GW / cam.w, vh = GH / s;
  const x0 = cam.x - cam.w / 2, x1 = cam.x + cam.w / 2, y0 = cam.y - vh / 2, y1 = cam.y + vh / 2;
  const X = (x) => (x - x0) * s, Y = (y) => (y1 - y) * s;
  gx.setTransform(gdpr, 0, 0, gdpr, 0, 0);
  gx.clearRect(0, 0, GW, GH);
  gx.lineCap = gx.lineJoin = 'round';

  // grid: x = n·step and y = n·step
  const st = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find((v) => v * s >= 15) || 1000, major = st * 5;
  const isMajor = (v) => Math.abs(v / major - Math.round(v / major)) < 1e-6;
  gx.lineWidth = 1;
  for (let x = Math.ceil(x0 / st) * st; x <= x1; x += st) {
    gx.strokeStyle = isMajor(x) ? 'rgba(255,255,255,.085)' : 'rgba(255,255,255,.03)';
    gx.beginPath(); gx.moveTo(X(x), 0); gx.lineTo(X(x), GH); gx.stroke();
  }
  for (let y = Math.ceil(y0 / st) * st; y <= y1; y += st) {
    gx.strokeStyle = isMajor(y) ? 'rgba(255,255,255,.085)' : 'rgba(255,255,255,.03)';
    gx.beginPath(); gx.moveTo(0, Y(y)); gx.lineTo(GW, Y(y)); gx.stroke();
  }
  gx.strokeStyle = 'rgba(236,231,221,.42)';
  gx.lineWidth = 1.2;
  if (x0 < 0 && x1 > 0) { gx.beginPath(); gx.moveTo(X(0), 0); gx.lineTo(X(0), GH); gx.stroke(); }
  if (y0 < 0 && y1 > 0) { gx.beginPath(); gx.moveTo(0, Y(0)); gx.lineTo(GW, Y(0)); gx.stroke(); }
  // axis numbers, drawn with the same formula font
  gx.strokeStyle = 'rgba(236,231,221,.5)';
  gx.lineWidth = 1;
  const lu = 0.95, ay = clamp(Y(0) + 13, 14, GH - 5), axx = clamp(X(0) + 5, 5, GW - 30);
  for (let x = Math.ceil(x0 / major) * major; x <= x1; x += major) if (Math.abs(x) > 1e-9) canvasLabel(fmt(x), X(x) + 3, ay, lu);
  for (let y = Math.ceil(y0 / major) * major; y <= y1; y += major) if (Math.abs(y) > 1e-9) canvasLabel(fmt(y), axx, Y(y) - 4, lu);

  // the strokes of the block being written
  if (f) {
    gx.lineWidth = 2.3;
    for (const st2 of f.strokes) {
      const p = f.state === 'done' ? 1 : clamp((now - f.t0 - st2.t) / st2.d, 0, 1);
      if (p <= 0) continue;
      const [bx0, by0, bx1, by1] = st2.bb;
      if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) continue;
      gx.strokeStyle = st2.c;
      partial(st2, p, X, Y);
    }
  }
  if (pen) {
    const px = X(pen[0]), py = Y(pen[1]);
    const g = gx.createRadialGradient(px, py, 0, px, py, 16);
    g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    gx.fillStyle = g; gx.beginPath(); gx.arc(px, py, 16, 0, Math.PI * 2); gx.fill();
    gx.fillStyle = '#fff'; gx.beginPath(); gx.arc(px, py, 3.2, 0, Math.PI * 2); gx.fill();
    gx.strokeStyle = 'rgba(236,231,221,.75)';
    canvasLabel(`(${fmt(pen[0])}, ${fmt(pen[1])})`, px + 10, py - 9, 1.05);
  }
}

// ---------- background grid & hero wave ----------
const bg = $('#grid'), bx = bg.getContext('2d');
function drawGrid() {
  const w = innerWidth, h = innerHeight, d = Math.min(2, devicePixelRatio || 1);
  if (bg.width !== Math.round(w * d) || bg.height !== Math.round(h * d)) { bg.width = Math.round(w * d); bg.height = Math.round(h * d); }
  bx.setTransform(d, 0, 0, d, 0, 0);
  bx.clearRect(0, 0, w, h);
  const step = 28, o = scrollY * 0.3;
  bx.lineWidth = 1;
  for (let i = 0, x = 0.5; x < w; x += step, i++) {
    bx.strokeStyle = i % 5 ? 'rgba(255,255,255,.018)' : 'rgba(255,255,255,.038)';
    bx.beginPath(); bx.moveTo(x, 0); bx.lineTo(x, h); bx.stroke();
  }
  for (let i = Math.floor(o / step), y = -(o % step) + 0.5; y < h; y += step, i++) {
    bx.strokeStyle = i % 5 ? 'rgba(255,255,255,.018)' : 'rgba(255,255,255,.038)';
    bx.beginPath(); bx.moveTo(0, y); bx.lineTo(w, y); bx.stroke();
  }
}

const wc = $('#wave'), wx = wc.getContext('2d');
let waveOn = true;
new IntersectionObserver(([e]) => (waveOn = e.isIntersecting)).observe(wc);
function wave(now) {
  if (!waveOn) return;
  const d = Math.min(2, devicePixelRatio || 1), w = wc.clientWidth, h = wc.clientHeight;
  if (wc.width !== Math.round(w * d)) { wc.width = Math.round(w * d); wc.height = Math.round(h * d); }
  wx.setTransform(d, 0, 0, d, 0, 0);
  wx.clearRect(0, 0, w, h);
  const t = REDUCE ? 0 : now / 1000;
  const curves = [[0, 'rgba(77,154,230,.45)', 1, 0.9], [1, 'rgba(229,98,92,.35)', 0.7, 1.4], [2, '#ece7dd', 1, 1]];
  for (const [ph, col, amp, sp] of curves) {
    wx.strokeStyle = col;
    wx.lineWidth = ph === 2 ? 1.6 : 1.1;
    wx.beginPath();
    for (let i = 0; i <= 240; i++) {
      const x = -10 + (20 * i) / 240;
      const y = amp * Math.sin(x * sp - t * 1.6 + ph * 2.1) * Math.exp(-(x * x) / 16);
      const px = (i / 240) * w, py = h / 2 - y * h * 0.4;
      i ? wx.lineTo(px, py) : wx.moveTo(px, py);
    }
    wx.stroke();
  }
}

// ---------- boot ----------
function countFooter() {
  const cb = blocks.find((b) => b.el.hasAttribute('data-count'));
  if (!cb) return;
  const tpl = cb.text;
  const base = blocks.filter((b) => b !== cb).reduce((s, b) => s + strokeCount(b.text), 0) + integralCount();
  let n = base;
  for (let i = 0; i < 8; i++) {
    const nn = base + strokeCount(tpl.replace('{n}', n));
    if (nn === n) break;
    n = nn;
  }
  cb.text = tpl.replace('{n}', n);
}

function buildAll() {
  for (const b of blocks) if (b.state === 'drawing') finish(b);
  blocks.forEach(build);
  buildIntegral();
  sizeGraph();
  drawGrid();
}

countFooter();
buildAll();
queue.push(...integralFormulas().map((f) => ({ ...f, n: ++plotted })));

const byEl = new Map(blocks.map((b) => [b.el, b]));
const io = new IntersectionObserver((entries) => {
  entries.filter((e) => e.isIntersecting).map((e) => byEl.get(e.target)).sort((a, b) => a.i - b.i).forEach((b) => {
    io.unobserve(b.el);
    start(b);
  });
}, { rootMargin: '0px 0px -12% 0px' });
blocks.forEach((b) => {
  io.observe(b.el);
  if (b.el.tagName !== 'A') b.el.addEventListener('click', () => {
    if (b.state !== 'done') return;
    b.state = 'idle';
    b.el.classList.remove('done');
    start(b);
  });
});

let rt;
addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(buildAll, 160); });
addEventListener('scroll', drawGrid, { passive: true });

let last = performance.now();
function frame(now) {
  const dt = clamp(now - last, 0, 64);
  last = now;
  updateIntegral(dt);
  pickFocus(now);
  feed(now);
  if (!mobile()) graph(now, dt);
  wave(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
