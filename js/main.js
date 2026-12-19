import { GLYPHS, layout, sample, tex, num, shift, advance } from './glyphs.js';
import { ART, outline } from './art.js';
import { buildCalc, revealCalc } from './calc.js';
import { integralPath, integralPieces, GLYPH, STEM_X } from './integral.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const COLORS = ['#7f9cc0', '#c58b6e', '#93a780']; // dusty blue, clay, sage: muted so they sit close to the ink
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ASC = 9.6, DESC = 4.4; // text-unit padding above the baseline / below the last baseline
// the narrow layout; kept up to date on resize, since reading innerWidth after the page has
// changed forces a layout
let narrow = innerWidth < 900, vh = innerHeight;
const mobile = () => narrow;

// unit = px per font unit, sw = stroke px, ls = letter spacing, lh = line height (units)
// total/s0/s1 = glyph stagger budget, base/per = stroke duration (ms, ms per unit), camW = graph zoom
const SIZES = {
  hero:  { unit: 13,   mob: 1,   sw: 3,  ls: 1.6, lh: 15, fit: true, total: 1500, s0: 90, s1: 200, base: 140, per: 30, camW: 64 },
  h:     { unit: 5,    mob: .8,  sw: 1.9,  ls: 1.35, lh: 15, total: 800,  s0: 60, s1: 140, base: 90, per: 16, camW: 44 },
  h3:    { unit: 3.1,  mob: .9,  sw: 2.3,  ls: 1.25, lh: 15, total: 800,  s0: 40, s1: 110, base: 70, per: 12, camW: 38 },
  body:  { unit: 2.2,  mob: .95, sw: 1.35, ls: 1.15, lh: 15, total: 3400, s0: 9,  s1: 60,  base: 60, per: 8,  camW: 34 },
  btn:   { unit: 2.1,  mob: 1,   sw: 1.25, ls: 1.15, lh: 16, total: 900,  s0: 30, s1: 80,  base: 60, per: 7,  camW: 44 },
  logo:  { unit: 3.4,  mob: 1,   sw: 1.2,  ls: 0,   lh: 15, total: 2400, s0: 60, s1: 260, base: 20, per: 25, camW: 26 },
  fig:   { unit: 19,   mob: .8,  sw: 1.3,  ls: 0,   lh: 15, total: 2600, s0: 500, s1: 900, base: 90, per: 55, camW: 20 },
  small: { unit: 1.75, mob: 1,   sw: 1.15, ls: 1.15, lh: 15, total: 1700, s0: 12, s1: 60,  base: 50, per: 7,  camW: 34 },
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
  const cs = [...str];
  cs.forEach((ch, i) => {
    if (ch === ' ') { x += 4.4; return; }
    const g = glyphLines(ch);
    if (g) for (const l of g.lines) out.push(l.map(([a, b]) => [a + x, b]));
    const nx = cs[i + 1];
    x += nx && nx !== ' ' ? advance(ch, nx, ls) : (g ? g.w : 2) + ls;
  });
  return { lines: out, w: x - ls };
}
// svg path for a label with its baseline at (x, y) in px
function labelPath(str, x, y, u) {
  return textLines(str).lines.map((l) => l.map(([a, b], i) => `${i ? 'L' : 'M'}${(x + a * u).toFixed(1)} ${(y - b * u).toFixed(1)}`).join('')).join('');
}
const strokeCount = (s) => layout(s, Infinity, 1, 1).strokes.length;

// a drawing from art.js: each part is one "glyph"
const artLayout = (a) => ({
  lines: 1, widths: [a.w], glyphCount: a.parts.length,
  strokes: a.parts.flatMap((part, gi) => part.prims.map((prim) => ({ prim, gi, faint: part.faint }))),
});
const artOf = (el) => ART[el.dataset.art];

// a button outline around a label of width w: a stadium (two lines, two half circles), r = its radius
const PILL_R = 7.4, PILL_K = 3.2, PILL_X = 2.2; // PILL_X: extra room either side of the label
function pill(w) {
  const r = PILL_R, k = PILL_K, a = r, b = r + w + 2 * PILL_X;
  return [
    { k: 'A', cx: a, cy: k, rx: r, ry: r, a0: 90, a1: 270 },
    { k: 'L', x1: a, y1: k - r, x2: b, y2: k - r },
    { k: 'A', cx: b, cy: k, rx: r, ry: r, a0: -90, a1: 90 },
    { k: 'L', x1: b, y1: k + r, x2: a, y2: k + r },
  ];
}

// ---------- text blocks ----------
const born = new Date(2008, 3, 9), today = new Date();
const age = today.getFullYear() - born.getFullYear() - (today < new Date(today.getFullYear(), 3, 9));
document.querySelectorAll('[data-age]').forEach((el) => (el.textContent = age));
const blocks = [...document.querySelectorAll('.tb')].map((el, i) => ({
  el, i, text: el.textContent.replace(/\s+/g, ' ').trim(), size: el.dataset.size || 'body', state: 'idle',
}));
const sections = [...document.querySelectorAll('section[id]')];

// Each block is an SVG whose strokes are merged into a few paths, shown once the block is done.
// While a block is being written its strokes are drawn on a canvas laid over the SVG: one canvas
// per block costs far less than thousands of separately animated SVG paths.
// avail: the block's width, read for all blocks before any is built (reading it between builds
// would force a layout per block); m: whether the page is in its narrow layout
function build(b, avail = b.el.clientWidth, m = mobile()) {
  const S = SIZES[b.size];
  avail ||= 300;
  let unit = S.unit * (m ? S.mob : 1);
  if (S.fit) unit = Math.min(unit, (avail - 8) / (layout(b.text, Infinity, S.ls, S.lh).widths[0] + 2));
  const pad = 2 * unit;
  const btn = b.el.classList.contains('btn');
  const oneLine = btn || b.el.closest('.links'); // sized by their text, never wrapped
  const art = artOf(b.el);
  const lo = art ? artLayout(art) : layout(b.text, oneLine ? Infinity : (avail - pad) / unit, S.ls, S.lh);
  let wMax = Math.max(...lo.widths);
  if (btn) { // the outline is drawn first, then the label inside it
    lo.strokes = [...pill(wMax).map((prim) => ({ prim, gi: 0 })), ...lo.strokes.map((s) => ({ ...s, prim: shift(s.prim, PILL_R + PILL_X, 0), gi: s.gi + 1 }))];
    lo.glyphCount++;
    wMax += 2 * (PILL_R + PILL_X);
  }
  const W = Math.ceil(wMax * unit + pad * 2), H = Math.ceil((ASC + (lo.lines - 1) * S.lh + DESC) * unit);
  const X = (x) => Math.round((pad + x * unit) * 10) / 10, Y = (y) => Math.round((ASC - y) * unit * 10) / 10;

  const right = b.el.classList.contains('right');
  const ml = right ? `margin-right:${-pad}px` : `margin-left:${-pad}px`;
  const sr = document.createElement('span');
  sr.className = 'sr';
  sr.textContent = b.text;
  b.el.replaceChildren(sr);
  b.el.insertAdjacentHTML('beforeend', `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" style="${ml}"></svg>`);
  b.glyphs = lo.glyphCount;
  b.W = W; b.H = H; b.left = right ? avail + pad - W : -pad; // where the canvas goes, over the svg
  const bot = btn ? PILL_K - PILL_R : art ? art.bot : -(lo.lines - 1) * S.lh - 3.5;
  b.bbox = { x: 0, y: bot, w: wMax, h: (art ? art.top : 8) - bot };
  // The page's layout needs only the svg's size. Its strokes are worked out later, just before
  // the block is written or when the page is idle: most blocks start far below the first screen.
  b.make = () => strokes(b, lo, S, X, Y, unit, wMax, btn, art);
  if (b.state === 'done') ensure(b);
}
const ensure = (b) => { if (b.make) { b.make(); b.make = null; } };

function strokes(b, lo, S, X, Y, unit, wMax, btn, art) {
  // opaque strokes of one width become one path (they share a colour, so overlaps look the same);
  // faint strokes stay apart, since they would blend
  const merged = new Map();
  let faint = '';
  b.strokes = lo.strokes.map((s, j) => {
    const pts = sample(s.prim), cum = [0], sp = new Float32Array(pts.length * 2);
    let len = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    let d = '';
    pts.forEach(([x, y], q) => {
      if (q) cum.push((len += Math.hypot(x - pts[q - 1][0], y - pts[q - 1][1])));
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      const px = (sp[q * 2] = X(x)), py = (sp[q * 2 + 1] = Y(y));
      d += `${q ? 'L' : 'M'}${px} ${py}`;
    });
    const ci = (b.i * 5 + j) % COLORS.length;
    let w = S.sw, dot = null;
    if (s.prim.k === 'P') { // a dot: a tiny circle whose stroke fills it in
      const rd = S.sw * 1.05, r = rd / 2, cx = X(s.prim.x), cy = Y(s.prim.y);
      d = `M${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}`;
      w = rd; dot = [cx, cy, r];
    }
    if (s.faint) faint += `<path d="${d}" stroke-width="${w}" stroke-opacity=".4"/>`;
    else merged.set(w, (merged.get(w) || '') + d);
    return { pts, cum, sp, dot, w, faint: s.faint, len: Math.max(len, 0.5), gi: s.gi, ch: s.ch, prim: s.prim, ci, c: COLORS[ci], bb: [x0, y0, x1, y1] };
  });
  let paths = faint;
  for (const [w, d] of merged) paths += `<path d="${d}" stroke-width="${w}"/>`;
  const filled = art ? art.parts.filter((p) => p.fill) : [];
  if (filled.length) { // the region the outlines enclose, filled once they are drawn
    const P = (x, y) => `${X(x)} ${Y(y)}`;
    paths = `<path class="fill" d="${filled.map((p) => outline(p.prims, P, unit)).join('')}" fill-rule="evenodd"/>` + paths;
  }
  if (b.el.tagName === 'A' && !btn) paths += `<path class="ul" d="M${X(0)} ${Y(-2.2)}L${X(wMax)} ${Y(-2.2)}" pathLength="1" stroke-width="${S.sw}"/>`;
  b.el.querySelector('svg').innerHTML = paths;
}

const drawing = new Set(); // blocks being written
let nextFree = 0;
function start(b, now = performance.now()) {
  if (!b || b.state !== 'idle') return;
  ensure(b);
  const S = SIZES[b.size];
  b.state = 'drawing';
  let t0 = Math.max(now + 60, nextFree - 350);
  if (t0 - now > 1400) t0 = now + 60; // don't make people wait if they scroll fast
  b.t0 = t0;
  const stag = clamp(S.total / Math.max(1, b.glyphs), S.s0, S.s1);
  let end = 0, g = -1, off = 0;
  for (const s of b.strokes) {
    if (s.gi !== g) { g = s.gi; off = 0; }
    s.t = g * stag + off;
    s.d = S.base + s.len * S.per;
    off += s.d * 0.7;
    end = Math.max(end, s.t + s.d);
    s.set = false;
  }
  b.end = end;
  b.emit = 0;
  b.lo = 0; // strokes below this index are drawn and inked
  nextFree = t0 + end;
  if (REDUCE) return finish(b);
  drawing.add(b);
  io.observe(b.el); // a replayed block is watched again, so it can be cut short off screen
  wake();
}
function finish(b) {
  ensure(b);
  drawing.delete(b);
  if (b.cv) { b.cv.remove(); b.cv = b.ctx = null; }
  b.state = 'done';
  b.el.classList.remove('drawing');
  b.el.classList.add('done');
  io.unobserve(b.el);
}

// ---------- the pen: strokes being written, on the block's canvas ----------
// A stroke is drawn along its length with the timing curve cubic-bezier(.5, .1, .3, 1), in its
// colour; after 20% of 1.8 s the colour eases out (cubic-bezier(0, 0, .58, 1)) into the ink.
function bezier(x1, y1, x2, y2) {
  const N = 256, lut = new Float32Array(N + 1);
  const f = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  for (let i = 0; i <= N; i++) {
    let lo = 0, hi = 1;
    for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (f(x1, x2, m) < i / N) lo = m; else hi = m; }
    lut[i] = f(y1, y2, (lo + hi) / 2);
  }
  return (x) => { const v = clamp(x, 0, 1) * N, i = Math.floor(v); return i >= N ? 1 : lut[i] + (lut[i + 1] - lut[i]) * (v - i); };
}
const easeDraw = bezier(0.5, 0.1, 0.3, 1), easeInk = bezier(0, 0, 0.58, 1);
const INK = [236, 231, 221], INK_MS = 1800, MIX_STEPS = 64;
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const MIX = COLORS.map((c) => {
  const a = hex(c);
  return Array.from({ length: MIX_STEPS + 1 }, (_, k) => `rgb(${a.map((v, i) => Math.round(v + (INK[i] - v) * (k / MIX_STEPS))).join(',')})`);
});
function trace(cx, s, e) { // the first e (0..1) of a stroke's length, in css px
  const { sp, cum } = s, L = e * s.len;
  cx.moveTo(sp[0], sp[1]);
  for (let i = 1; i < cum.length; i++) {
    if (cum[i] <= L) { cx.lineTo(sp[i * 2], sp[i * 2 + 1]); continue; }
    const u = (L - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    cx.lineTo(sp[i * 2 - 2] + (sp[i * 2] - sp[i * 2 - 2]) * u, sp[i * 2 - 1] + (sp[i * 2 + 1] - sp[i * 2 - 1]) * u);
    break;
  }
}
function write(b, now) {
  if (now < b.t0) return;
  let cx = b.ctx;
  const dpr = Math.min(3, devicePixelRatio || 1);
  if (!cx) {
    const cv = (b.cv = document.createElement('canvas'));
    cv.className = 'pen';
    cv.width = Math.round(b.W * dpr); cv.height = Math.round(b.H * dpr);
    cv.style.cssText = `width:${b.W}px;height:${b.H}px;left:${b.left}px`;
    b.el.classList.add('drawing');
    b.el.insertBefore(cv, b.el.querySelector('svg'));
    cx = b.ctx = cv.getContext('2d');
    cx.lineCap = cx.lineJoin = 'round';
    b.inked = new Map(); // finished strokes, one path per width
  }
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx.clearRect(0, 0, b.W, b.H);
  const el = now - b.t0, st = b.strokes;
  // strokes that are drawn and fully inked join one path per width
  for (let j = b.lo; j < st.length; j++) {
    const s = st[j];
    if (s.set || s.faint || el < s.t + Math.max(s.d, INK_MS)) continue;
    s.set = true;
    let p = b.inked.get(s.w);
    if (!p) b.inked.set(s.w, (p = new Path2D()));
    if (s.dot) { p.moveTo(s.dot[0] + s.dot[2], s.dot[1]); p.arc(s.dot[0], s.dot[1], s.dot[2], 0, Math.PI * 2); } else trace(p, s, 1);
  }
  while (b.lo < st.length && st[b.lo].set) b.lo++;
  cx.strokeStyle = MIX[0][MIX_STEPS];
  for (const [w, p] of b.inked) { cx.lineWidth = w; cx.stroke(p); }
  let left = 0;
  for (let j = b.lo; j < st.length; j++) {
    const s = st[j], k = el - s.t;
    if (s.set) continue;
    left++;
    if (k <= 0) continue;
    const e = easeDraw(k / s.d), m = easeInk((k / INK_MS - 0.2) / 0.8);
    if (s.faint && e >= 1 && m >= 1) left--;
    cx.strokeStyle = MIX[s.ci][Math.round(m * MIX_STEPS)];
    cx.lineWidth = s.w;
    cx.globalAlpha = s.faint ? 0.4 : 1;
    cx.beginPath();
    if (s.dot) cx.arc(s.dot[0], s.dot[1], s.dot[2], 0, -Math.PI * 2 * e, true); else trace(cx, s, e);
    cx.stroke();
  }
  cx.globalAlpha = 1;
  if (!left) finish(b); // every stroke drawn and inked: the svg takes over
}

// ---------- the integral ----------
let ig = null;
function integralCount() {
  return integralPieces().length + 2 + strokeCount('∞') + strokeCount('0') + sections.length;
}
function buildIntegral() {
  const host = $('#integral');
  const H = $('.col').offsetHeight;
  host.style.height = H + 'px';
  const m = mobile();
  const P = m ? { xc: 30, scale: 0.028, top: 22, lu: 2.8 } : { xc: 92, scale: 0.075, top: 30, lu: 5.2 };
  P.wm = 236 * P.scale; // stem width at the extender
  const top = P.top, bottom = H - P.top;
  const y0 = top + (GLYPH.yMax - GLYPH.cut) * P.scale, y1 = bottom - (GLYPH.cut - GLYPH.yMin) * P.scale; // extender
  const stemX = () => P.xc;
  const shape = `<path d="${integralPath({ top, bottom, scale: P.scale, xc: P.xc })}"/>`;
  const right = P.xc + (GLYPH.xMax - STEM_X - 160) * P.scale; // right edge of the top terminal
  P.limTop = [right + 10, top + 6 * P.lu + 4];
  P.limBot = [P.xc + P.wm / 2 + 10, bottom - 2];

  // limits of integration, drawn with the formula font
  const lims = `<path class="lim" d="${labelPath('∞', P.limTop[0], P.limTop[1], P.lu * 1.5)}"/>` +
    `<path class="lim" d="${labelPath('0', P.limBot[0], P.limBot[1], P.lu)}"/>`;

  // section ticks
  const mainTop = $('.col').getBoundingClientRect().top;
  let ticks = '';
  const tickYs = [];
  sections.forEach((sec, i) => {
    const h = sec.querySelector('h2');
    const r = h.getBoundingClientRect();
    const y = r.top - mainTop + r.height * 0.55;
    tickYs.push(y);
    const x = stemX(y) + P.wm / 2 + (m ? 5 : 9);
    const len = m ? 9 : 16;
    ticks += `<a href="#${sec.id}" aria-label="${sec.id}"><rect x="${x - 4}" y="${y - 14}" width="${len + 40}" height="28" fill="transparent" stroke="none"/>` +
      `<path class="tick" d="M${x.toFixed(1)} ${y.toFixed(1)}L${(x + len).toFixed(1)} ${y.toFixed(1)}"/></a>`;
  });

  const W = 260;
  // the faint full sign, and over it a bright copy shown down to the reveal line. The copy sits in a
  // box that clips it (from 40px above and left of it): the box moves down by the reveal while its
  // content moves back up by as much, so revealing is two compositor transforms and never a repaint.
  host.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <g fill="#fff" opacity=".05">${shape}</g>
    <g opacity=".12" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round"><g stroke-width="1.7">${lims}</g>${ticks.replace(/<a[^>]*>|<\/a>|<rect[^>]*\/>/g, '')}</g>
  </svg><div class="rv" style="width:${W + 80}px;height:${H + 40}px"><div><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <g fill="#ece7dd" stroke="#ece7dd" stroke-width="1" stroke-linejoin="round">${shape}</g>
      <g fill="none" stroke="#ece7dd" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${lims}</g>
      <g fill="none" stroke="#ece7dd" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${ticks}</g>
  </svg></div></div>`;
  const rv = host.querySelector('.rv');
  ig = { rv, inner: rv.firstChild, y0, y1, H, P };
  buildCalc(host, { x: P.xc + P.wm / 2 + (m ? 3 : 5), y0: y0 + (m ? 10 : 30), y1: y1 - (m ? 10 : 30), avoid: tickYs });
}

let reveal = 0, docH = document.documentElement.scrollHeight;
new ResizeObserver(() => { docH = document.documentElement.scrollHeight; wake(); }).observe(document.body);
function updateIntegral(dt) {
  if (!ig) return;
  const sy = scrollY, max = Math.max(1, docH - vh);
  const prog = clamp(sy / max, 0, 1);
  const target = Math.min(ig.H + 80, sy + vh * (0.72 + 0.28 * prog ** 3) + prog ** 6 * 80);
  reveal = REDUCE ? target : reveal + (target - reveal) * (1 - Math.exp(-dt / 1000 * 3.2));
  const hv = (reveal - ig.H).toFixed(1);
  if (hv !== ig.hv) {
    ig.hv = hv;
    ig.rv.style.transform = `translate3d(0,${hv}px,0)`;
    ig.inner.style.transform = `translate3d(0,${-hv}px,0)`;
    revealCalc(reveal);
  }
  return Math.abs(target - reveal) > 0.05; // still easing
}

// formulas of the integral itself, shown first in the panel: the cmex10 glyph's quadratic Béziers
// (font units), each expanded to (a + bt + ct², e + ft + gt²), plus the extender.
function integralFormulas() {
  const t = '<i>t</i>';
  const term = (v, pow, first) => {
    if (Math.abs(v) < 0.005) return '';
    const sgn = v < 0 ? '−' : first ? '' : '+';
    const mag = num(Math.abs(v)) + (pow ? (pow === 1 ? t : `${t}<sup>2</sup>`) : '');
    return first ? `${sgn}${mag}` : ` ${sgn} ${mag}`;
  };
  const expr = (a, b, c) => { const s = term(a, 0, true) || ''; return (s + term(b, 1, !s) + term(c, 2, !s && !term(b, 1, true))) || '0'; };
  const rows = integralPieces().map(([p0, c, p2]) => {
    const q = c || [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2];
    const co = (k) => [p0[k], 2 * (q[k] - p0[k]), p0[k] - 2 * q[k] + p2[k]];
    return `(${expr(...co(0))}, ${expr(...co(1))}) <span class="r">{0 ≤ ${t} ≤ 1}</span>`;
  });
  const { P, y0, y1 } = ig, ext = Math.round((y1 - y0) / P.scale);
  rows.push(`<i>x</i> = 948 <span class="r">{−2273 ≤ <i>y</i> ≤ −2273 + ${ext}}</span>`,
    `<i>x</i> = 1184 <span class="r">{−2277 − ${ext} ≤ <i>y</i> ≤ −2277}</span>`);
  return rows.map((html, i) => ({ html, c: COLORS[(i + 3) % COLORS.length], keep: true, what: 'the integral sign', g: '∫' }));
}

// ---------- formula feed ----------
const list = $('#fx-list'), countEl = $('#fx-count');
const nowFx = $('#now-fx'), nowWhat = $('#now-what');
const ART_NAME = { serpantinum: 'the Serpantinum logo', ski: 'the Ski logo', tesseract: 'a tesseract and a pawn' };
const short = (t) => (t.length > 26 ? t.slice(0, 25).trimEnd() + '…' : t);
function describe(b, s) {
  if (b.el.dataset.art) return ART_NAME[b.el.dataset.art];
  if (!s.ch) return `the outline of “${short(b.text)}”`;
  const letter = s.ch.toLowerCase() !== s.ch.toUpperCase();
  return `${letter ? 'letter ' + s.ch : /\d/.test(s.ch) ? 'digit ' + s.ch : '‘' + s.ch + '’'} in “${short(b.text)}”`;
}
const queue = [];
let plotted = 0, lastRow = 0, focus = null;

function pickFocus(now) {
  let f = null;
  for (const b of drawing) if (b.t0 <= now && (!f || b.t0 > f.t0)) f = b;
  if (f) focus = f;
  return focus;
}
function feed(now) {
  const f = focus;
  if (f && f.state === 'drawing') {
    if (f.emit < f.strokes.length && f.t0 + f.strokes[f.emit].t <= now && queue.length && queue[0].keep) queue.length = 0;
    while (f.emit < f.strokes.length && f.t0 + f.strokes[f.emit].t <= now) {
      const s = f.strokes[f.emit++];
      queue.push({ html: tex(s.prim), n: ++plotted, what: describe(f, s), g: f.el.dataset.art ? '' : s.ch || '' });
    }
  }
  // keep up with the pen: a backlog is cut to the latest few rows instead of played through
  if (queue.length > 6 && !queue[0].keep) queue.splice(0, queue.length - 6);
  if (queue.length && now - lastRow > 55) {
    const s = queue.shift();
    const r = document.createElement('div');
    r.className = 'row';
    if (s.n == null) ++plotted;
    r.innerHTML = `<span class="fx">${s.html}</span><span class="g">${s.g || ''}</span>`;
    nowFx.innerHTML = s.html;
    nowWhat.textContent = s.what;
    list.append(r);
    const cap = mobile() ? 6 : 34;
    while (list.children.length > cap) list.firstElementChild.remove();
    countEl.textContent = plotted;
    lastRow = now;
  }
  return queue.length > 0;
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
const labelCache = new Map();
function canvasLabel(str, x, y, u) {
  let ls = labelCache.get(str);
  if (!ls) { if (labelCache.size > 400) labelCache.clear(); labelCache.set(str, (ls = textLines(str).lines)); }
  gx.beginPath();
  for (const l of ls) l.forEach(([a, b], i) => (i ? gx.lineTo : gx.moveTo).call(gx, x + a * u, y - b * u));
  gx.stroke();
}
const fmt = (v) => num(v).replace('−', '-');

let graphKey = null;
function graph(now, dt) {
  if (!GW) return false;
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
  const ox = cam.x, oy = cam.y, ow = cam.w;
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.w *= Math.pow(tw / cam.w, k * 0.8);
  // nothing being written and the camera at rest (under 0.01px of motion): the last frame stands
  const px = GW / cam.w;
  const still = Math.abs(cam.x - ox) * px < 0.01 && Math.abs(cam.y - oy) * px < 0.01 && Math.abs(cam.w - ow) * px < 0.01;
  const busy = f && f.state === 'drawing';
  if (still && !busy && graphKey === (f && f.state) + GW) return false;
  graphKey = busy ? null : (f && f.state) + GW;

  const s = GW / cam.w, vh = GH / s;
  const x0 = cam.x - cam.w / 2, x1 = cam.x + cam.w / 2, y0 = cam.y - vh / 2, y1 = cam.y + vh / 2;
  const X = (x) => (x - x0) * s, Y = (y) => (y1 - y) * s;
  gx.setTransform(gdpr, 0, 0, gdpr, 0, 0);
  gx.clearRect(0, 0, GW, GH);
  gx.lineCap = gx.lineJoin = 'round';

  // grid: x = n·step and y = n·step
  const st = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find((v) => v * s >= 15) || 1000, major = st * 5;
  const isMajor = (v) => Math.abs(v / major - Math.round(v / major)) < 1e-6;
  // one path per direction and weight; lines of one path never overlap, so this matches line-by-line
  gx.lineWidth = 1;
  for (const maj of [false, true]) {
    gx.strokeStyle = maj ? 'rgba(255,255,255,.085)' : 'rgba(255,255,255,.03)';
    gx.beginPath();
    for (let x = Math.ceil(x0 / st) * st; x <= x1; x += st) if (isMajor(x) === maj) { gx.moveTo(X(x), 0); gx.lineTo(X(x), GH); }
    gx.stroke();
    gx.beginPath();
    for (let y = Math.ceil(y0 / st) * st; y <= y1; y += st) if (isMajor(y) === maj) { gx.moveTo(0, Y(y)); gx.lineTo(GW, Y(y)); }
    gx.stroke();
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
  // finished strokes are kept as shapes in graph units and placed by the canvas transform,
  // so a frame does not recompute their points; the stroke being drawn is built as before
  if (f) {
    const world = [gdpr * s, 0, 0, -gdpr * s, -x0 * s * gdpr, y1 * s * gdpr];
    for (const st2 of f.strokes) {
      const p = f.state === 'done' ? 1 : clamp((now - f.t0 - st2.t) / st2.d, 0, 1);
      if (p <= 0) continue;
      const [bx0, by0, bx1, by1] = st2.bb;
      if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) continue;
      gx.strokeStyle = st2.c;
      if (p < 1) { gx.globalAlpha = 1; gx.lineWidth = 3; partial(st2, p, X, Y); continue; }
      if (!st2.path) { st2.path = new Path2D(); st2.pts.forEach(([a, b], i) => (i ? st2.path.lineTo(a, b) : st2.path.moveTo(a, b))); }
      gx.globalAlpha = 0.55;
      gx.setTransform(...world);
      gx.lineWidth = 2.1 / s;
      gx.stroke(st2.path);
      gx.setTransform(gdpr, 0, 0, gdpr, 0, 0);
    }
    gx.globalAlpha = 1;
  }
  if (pen) {
    const px = X(pen[0]), py = Y(pen[1]);
    const s2 = f.strokes[f.emit - 1], p2 = clamp((now - f.t0 - s2.t) / s2.d, 0, 1);
    const q = pointAt(s2, clamp(p2 + 0.02, 0, 1)), o = pointAt(s2, clamp(p2 - 0.02, 0, 1));
    const dx = X(q[0]) - X(o[0]), dy = Y(q[1]) - Y(o[1]), dl = Math.hypot(dx, dy);
    if (dl > 0.01 && s2.len > 0.6) { // tangent line at the pen
      const ux = (dx / dl) * 46, uy = (dy / dl) * 46;
      gx.strokeStyle = 'rgba(236,231,221,.32)'; gx.lineWidth = 1; gx.setLineDash([3, 4]);
      gx.beginPath(); gx.moveTo(px - ux, py - uy); gx.lineTo(px + ux, py + uy); gx.stroke();
      gx.setLineDash([]);
    }
    gx.strokeStyle = 'rgba(236,231,221,.55)'; gx.lineWidth = 1;
    gx.beginPath(); gx.arc(px, py, 6, 0, Math.PI * 2); gx.stroke();
    gx.fillStyle = '#ece7dd'; gx.beginPath(); gx.arc(px, py, 2.6, 0, Math.PI * 2); gx.fill();
    gx.strokeStyle = 'rgba(236,231,221,.75)';
    canvasLabel(`(${fmt(pen[0])}, ${fmt(pen[1])})`, px + 10, py - 9, 1.05);
  }
  return true;
}

// ---------- hero wave ----------
const wc = $('#wave'), wx = wc.getContext('2d');
let waveOn = true;
new IntersectionObserver(([e]) => { waveOn = e.isIntersecting; wake(); }).observe(wc);
// sizes come from a ResizeObserver, so drawing never forces a layout; the Gaussian factor and
// the dashed envelope depend only on the size: the envelope is drawn once per size into a
// canvas of its own and copied in each frame
let WW = 0, WH = 0, envCv = null;
const GAUSS = Float64Array.from({ length: 241 }, (_, i) => { const x = -10 + (20 * i) / 240; return Math.exp(-(x * x) / 16); });
new ResizeObserver(() => { WW = wc.clientWidth; WH = wc.clientHeight; envCv = null; wake(); }).observe(wc);
function wave(now) {
  if (!waveOn || !WW) return false;
  const d = Math.min(2, devicePixelRatio || 1), w = WW, h = WH;
  if (wc.width !== Math.round(w * d)) { wc.width = Math.round(w * d); wc.height = Math.round(h * d); }
  const X = (x) => ((x + 10) / 20) * w, Y = (y) => h / 2 - y * h * 0.4;
  if (!envCv) { // envelope ±e^(−x²/16)
    envCv = document.createElement('canvas');
    envCv.width = wc.width; envCv.height = wc.height;
    const ex = envCv.getContext('2d');
    ex.setTransform(d, 0, 0, d, 0, 0);
    ex.strokeStyle = 'rgba(236,231,221,.28)';
    ex.lineWidth = 1;
    ex.setLineDash([3, 4]);
    for (const sg of [1, -1]) {
      ex.beginPath();
      for (let i = 0; i <= 120; i++) { const x = -10 + (20 * i) / 120; (i ? ex.lineTo : ex.moveTo).call(ex, X(x), Y(sg * Math.exp(-(x * x) / 16))); }
      ex.stroke();
    }
  }
  wx.setTransform(1, 0, 0, 1, 0, 0);
  wx.clearRect(0, 0, wc.width, wc.height);
  wx.drawImage(envCv, 0, 0);
  wx.setTransform(d, 0, 0, d, 0, 0);
  const t = REDUCE ? 0 : now / 1000, ph = t * 1.6;
  wx.strokeStyle = '#ece7dd';
  wx.lineWidth = 1.4;
  wx.beginPath();
  for (let i = 0; i <= 240; i++) {
    const x = -10 + (20 * i) / 240;
    const px = (i / 240) * w, py = h / 2 - Math.sin(x - ph) * GAUSS[i] * h * 0.4;
    i ? wx.lineTo(px, py) : wx.moveTo(px, py);
  }
  wx.stroke();
  // a point riding one crest at the phase velocity
  const P4 = 4 * Math.PI, xc = ((((ph + Math.PI / 2 + P4 / 2) % P4) + P4) % P4) - P4 / 2;
  const env = Math.exp(-(xc * xc) / 16), yc = Math.sin(xc - ph) * env;
  wx.fillStyle = `rgba(236,231,221,${env.toFixed(3)})`;
  wx.beginPath(); wx.arc(X(xc), Y(yc), 3, 0, 7); wx.fill();
  return !REDUCE;
}

// ---------- background: Conway's Game of Life ----------
// One byte per cell on a torus; the board is run for a few hundred generations before it is
// first shown, so the page opens on a life already in progress. Each generation is written into
// an opaque image one pixel per cell, in colours already blended into the background (the ink at
// 3%), scaled up without smoothing; a static grid laid over it (body::before) cuts it into squares.
// Dead cells fade out over a few generations. Quiet boards get a small random patch now and then.
const lc = $('#life'), lx = lc.getContext('2d', { alpha: false });
const CELL = 10, GEN_MS = 140, FADE = 0.55, LIFE_A = 0.03;
let CW = 0, CH = 0, cur, nxt, heat, img, px32, xl, xr;
const BG = [11, 12, 16];
// heat (0..255) → pixel, as the ink drawn with alpha heat/255 at 3% opacity over the background
const SHADE = Uint32Array.from({ length: 256 }, (_, h) => {
  const [r, g, b] = BG.map((v, i) => Math.round(v + (INK[i] - v) * LIFE_A * (h / 255)));
  return (255 << 24 | b << 16 | g << 8 | r) >>> 0; // RGBA bytes, little-endian
});

function soup(x0, y0, w, h, p) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++)
    cur[((y + CH) % CH) * CW + ((x + CW) % CW)] = Math.random() < p ? 1 : 0;
}
// per row, each column's sum over the rows above, at and below it; a cell's neighbours are then
// three of those sums less itself
let col;
function lifeStep() {
  let changed = 0;
  for (let y = 0; y < CH; y++) {
    const up = ((y + CH - 1) % CH) * CW, me = y * CW, dn = ((y + 1) % CH) * CW;
    for (let x = 0; x < CW; x++) col[x] = cur[up + x] + cur[me + x] + cur[dn + x];
    for (let x = 0; x < CW; x++) {
      const i = me + x, c = cur[i], n = col[xl[x]] + col[x] + col[xr[x]] - c;
      const v = n === 3 || (n === 2 && c) ? 1 : 0;
      nxt[i] = v;
      changed += v ^ c;
    }
  }
  [cur, nxt] = [nxt, cur];
  return changed;
}
// The board only grows. A phone's toolbar showing or hiding changes the height on every scroll
// direction change: a larger board is tiled from the old one (a torus tiles seamlessly), which
// keeps it mid-life without running it again, and a smaller window just shows less of it.
function sizeLife() {
  const w = Math.max(CW, Math.ceil(innerWidth / CELL)), h = Math.max(CH, Math.ceil(innerHeight / CELL));
  if (w === CW && h === CH) return;
  const old = cur, ow = CW, oh = CH;
  CW = w; CH = h;
  cur = new Uint8Array(CW * CH); nxt = new Uint8Array(CW * CH);
  const oheat = heat;
  heat = new Uint8Array(CW * CH);
  xl = new Int32Array(CW); xr = new Int32Array(CW); col = new Uint8Array(CW);
  for (let x = 0; x < CW; x++) { xl[x] = (x + CW - 1) % CW; xr[x] = (x + 1) % CW; }
  if (old) {
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const i = (y % oh) * ow + (x % ow);
      cur[y * CW + x] = old[i]; heat[y * CW + x] = oheat[i];
    }
  } else { // new board, pre-run so it starts mid-life
    soup(0, 0, CW, CH, 0.32);
    for (let g = 0; g < 320; g++) lifeStep();
    for (let i = 0; i < cur.length; i++) heat[i] = cur[i] * 255;
  }
  lc.width = CW; lc.height = CH;
  lc.style.width = CW * CELL + 'px'; lc.style.height = CH * CELL + 'px';
  img = lx.createImageData(CW, CH);
  px32 = new Uint32Array(img.data.buffer);
  paintLife();
}
function paintLife() {
  for (let i = 0, n = cur.length; i < n; i++) px32[i] = SHADE[heat[i]];
  lx.putImageData(img, 0, 0);
}
function life() {
  if (document.hidden) return;
  if (lifeStep() < CW * CH * 0.002) soup(Math.floor(Math.random() * CW), Math.floor(Math.random() * CH), 14, 10, 0.4);
  for (let i = 0, n = cur.length; i < n; i++) heat[i] = cur[i] ? 255 : heat[i] * FADE;
  paintLife();
}

// ---------- boot ----------
function countFooter() {
  const cb = blocks.find((b) => b.el.hasAttribute('data-count'));
  if (!cb) return;
  const tpl = cb.text;
  const base = blocks.filter((b) => b !== cb).reduce((s, b) => s + strokeCount(b.text) + (b.el.classList.contains('btn') ? 4 : 0) + (artOf(b.el) ? artLayout(artOf(b.el)).strokes.length : 0), 0) + integralCount();
  let n = base;
  for (let i = 0; i < 8; i++) {
    const nn = base + strokeCount(tpl.replace('{n}', n));
    if (nn === n) break;
    n = nn;
  }
  cb.text = tpl.replace('{n}', n);
}

let builtW = 0;
function buildAll() {
  for (const b of [...drawing]) finish(b);
  builtW = innerWidth;
  const m = mobile(), ws = blocks.map((b) => b.el.clientWidth);
  blocks.forEach((b, i) => build(b, ws[i], m));
  buildIntegral();
  sizeGraph();
  if (cur) sizeLife();
}

// Blocks start drawing as they come into view. One that leaves the view while still drawing is
// finished at once: nobody sees it, so its strokes, formulas and graph work can stop. Finished
// blocks are no longer watched.
const byEl = new Map(blocks.map((b) => [b.el, b]));
const io = new IntersectionObserver((entries) => {
  let cut = false;
  entries.filter((e) => !e.isIntersecting).forEach((e) => { const b = byEl.get(e.target); if (b.state === 'drawing') { finish(b); cut = true; } });
  if (cut) nextFree = [...drawing].reduce((m, b) => Math.max(m, b.t0 + b.end), 0); // free the schedule
  entries.filter((e) => e.isIntersecting).map((e) => byEl.get(e.target)).sort((a, b) => a.i - b.i).forEach((b) => start(b));
}, { rootMargin: '0px 0px -12% 0px' });

countFooter();
buildAll();
// work out the strokes of blocks not yet on screen while the page is idle, in page order
const idle = window.requestIdleCallback || ((f) => setTimeout(() => { const end = performance.now() + 8; f({ timeRemaining: () => end - performance.now() }); }, 50));
(function prepare(dl) {
  let b;
  while ((b = blocks.find((x) => x.make)) && dl?.timeRemaining() > 3) ensure(b);
  if (blocks.some((x) => x.make)) idle(prepare);
})();
queue.push(...integralFormulas().map((f) => ({ ...f, n: ++plotted })));

blocks.forEach((b) => {
  io.observe(b.el);
  if (b.el.dataset.copy) b.el.addEventListener('click', () => {
    navigator.clipboard?.writeText(b.el.dataset.copy);
    b.el.classList.add('copied');
    setTimeout(() => b.el.classList.remove('copied'), 1400);
  });
  else if (b.el.tagName !== 'A') b.el.addEventListener('click', () => {
    if (b.state !== 'done') return;
    b.state = 'idle';
    b.el.classList.remove('done');
    build(b);
    start(b);
  });
});

// A change of width re-lays everything out. A change of height alone (a phone's toolbar
// sliding in or out as you scroll) only grows the background and refits what depends on it.
let rt;
addEventListener('resize', () => {
  narrow = innerWidth < 900; vh = innerHeight;
  clearTimeout(rt);
  rt = setTimeout(() => {
    if (innerWidth !== builtW) buildAll();
    else {
      sizeGraph();
      if (cur) sizeLife();
      if ($('.col').offsetHeight !== ig.H) buildIntegral();
    }
    wake();
  }, 160);
});
addEventListener('scroll', () => wake(), { passive: true });
// the background is faint and can wait: its board is made and pre-run after the first paint
setTimeout(() => { sizeLife(); if (!REDUCE) setInterval(life, GEN_MS); }, 0);

// The frame loop runs only while something moves: a block being written, rows waiting for the
// panel, the integral catching up with the scroll, the wave on screen or the graph's camera.
let last = performance.now(), raf = 0;
function wake() { if (!raf) { raf = requestAnimationFrame(frame); } }
function frame(now) {
  raf = 0;
  const dt = clamp(now - last, 0, 64);
  last = now;
  let more = updateIntegral(dt);
  for (const b of drawing) write(b, now);
  pickFocus(now);
  more = feed(now) || more;
  if (!mobile()) more = graph(now, dt) || more;
  more = wave(now) || more;
  if (more || drawing.size) wake();
}
wake();
