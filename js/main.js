import { GLYPHS, layout, sample, tex, num, shift, advance } from './glyphs.js';
import { ART, outline } from './art.js';
import { buildCalc, revealCalc } from './calc.js';
import { integralPath, integralPieces, GLYPH, STEM_X } from './integral.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const COLORS = ['#7f9cc0', '#c58b6e', '#93a780']; // dusty blue, clay, sage: muted so they sit close to the ink
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ASC = 9.6, DESC = 4.4; // text-unit padding above the baseline / below the last baseline
const mobile = () => innerWidth < 900;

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

function build(b) {
  const S = SIZES[b.size];
  const avail = b.el.clientWidth || 300;
  let unit = S.unit * (mobile() ? S.mob : 1);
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
    paths += `<path d="${d}" pathLength="1" stroke-width="${w}"${s.faint ? ' stroke-opacity=".4"' : ''} style="--c:${c}"/>`;
    return { pts, cum, len: Math.max(len, 0.5), gi: s.gi, ch: s.ch, c, bb: [x0, y0, x1, y1], html: tex(s.prim) };
  });
  const filled = art ? art.parts.filter((p) => p.fill) : [];
  if (filled.length) { // the region the outlines enclose, filled once they are drawn
    const P = (x, y) => `${X(x)} ${Y(y)}`;
    paths = `<path class="fill" d="${filled.map((p) => outline(p.prims, P, unit)).join('')}" fill-rule="evenodd"/>` + paths;
  }
  if (b.el.tagName === 'A' && !btn) paths += `<path class="ul" d="M${X(0)} ${Y(-2.2)}L${X(wMax)} ${Y(-2.2)}" pathLength="1" stroke-width="${S.sw}"/>`;

  const ml = b.el.classList.contains('right') ? `margin-right:${-pad}px` : `margin-left:${-pad}px`;
  const sr = document.createElement('span');
  sr.className = 'sr';
  sr.textContent = b.text;
  b.el.replaceChildren(sr);
  b.el.insertAdjacentHTML('beforeend', `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" style="${ml}">${paths}</svg>`);
  b.paths = [...b.el.querySelectorAll('svg path:not(.ul):not(.fill)')];
  b.glyphs = lo.glyphCount;
  const bot = btn ? PILL_K - PILL_R : art ? art.bot : -(lo.lines - 1) * S.lh - 3.5;
  b.bbox = { x: 0, y: bot, w: wMax, h: (art ? art.top : 8) - bot };
  if (b.state === 'done') merge(b);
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
  merge(b);
}
// A drawn block needs no per-stroke paths: opaque strokes of one width become one path
// (they share colour, so overlaps look the same). Faint strokes stay apart, since they would blend.
function merge(b) {
  if (!b.paths?.length) return;
  const groups = new Map();
  for (const p of b.paths) {
    if (p.hasAttribute('stroke-opacity')) { p.style.animation = ''; continue; }
    const w = p.getAttribute('stroke-width');
    groups.set(w, (groups.get(w) || '') + p.getAttribute('d'));
    p.remove();
  }
  const svg = b.el.querySelector('svg'), ul = svg.querySelector('.ul');
  for (const [w, d] of groups) {
    const m = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    m.setAttribute('d', d); m.setAttribute('pathLength', '1'); m.setAttribute('stroke-width', w);
    svg.insertBefore(m, ul);
  }
  b.paths = null;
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
  host.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <clipPath id="rv"><rect id="rvr" x="-40" y="-40" width="${W + 80}" height="0"/></clipPath>
    </defs>
    <g fill="#fff" opacity=".05">${shape}</g>
    <g opacity=".12" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round"><g stroke-width="1.7">${lims}</g>${ticks.replace(/<a[^>]*>|<\/a>|<rect[^>]*\/>/g, '')}</g>
    <g clip-path="url(#rv)">
      <g fill="#ece7dd" stroke="#ece7dd" stroke-width="1" stroke-linejoin="round">${shape}</g>
      <g fill="none" stroke="#ece7dd" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${lims}</g>
      <g fill="none" stroke="#ece7dd" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" style="--x:0">${ticks}</g>
    </g>
  </svg>`;
  ig = { rect: host.querySelector('#rvr'), y0, y1, H, P };
  buildCalc(host, { x: P.xc + P.wm / 2 + (m ? 3 : 5), y0: y0 + (m ? 10 : 30), y1: y1 - (m ? 10 : 30), avoid: tickYs });
}

let reveal = 0, docH = document.documentElement.scrollHeight;
new ResizeObserver(() => (docH = document.documentElement.scrollHeight)).observe(document.body);
function updateIntegral(dt) {
  if (!ig) return;
  const vh = innerHeight, max = Math.max(1, docH - vh);
  const prog = clamp(scrollY / max, 0, 1);
  const target = Math.min(ig.H + 80, scrollY + vh * (0.72 + 0.28 * prog ** 3) + prog ** 6 * 80);
  reveal = REDUCE ? target : reveal + (target - reveal) * (1 - Math.exp(-dt / 1000 * 3.2));
  const hv = (reveal + 40).toFixed(1);
  if (hv !== ig.hv) { ig.hv = hv; ig.rect.setAttribute('height', hv); revealCalc(reveal); }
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
  for (const b of blocks) if (b.state === 'drawing' && b.t0 <= now && (!f || b.t0 > f.t0)) f = b;
  if (f) focus = f;
  return focus;
}
function feed(now) {
  const f = focus;
  if (f && f.state === 'drawing') {
    if (f.emit < f.strokes.length && f.t0 + f.strokes[f.emit].t <= now && queue.length && queue[0].keep) queue.length = 0;
    while (f.emit < f.strokes.length && f.t0 + f.strokes[f.emit].t <= now) {
      const s = f.strokes[f.emit++];
      queue.push({ html: s.html, c: s.c, n: ++plotted, what: describe(f, s), g: f.el.dataset.art ? '' : s.ch || '' });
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
  const ox = cam.x, oy = cam.y, ow = cam.w;
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.w *= Math.pow(tw / cam.w, k * 0.8);
  // nothing being written and the camera at rest (under 0.01px of motion): the last frame stands
  const px = GW / cam.w;
  const still = Math.abs(cam.x - ox) * px < 0.01 && Math.abs(cam.y - oy) * px < 0.01 && Math.abs(cam.w - ow) * px < 0.01;
  const busy = f && f.state === 'drawing';
  if (still && !busy && graphKey === (f && f.state) + GW) return;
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
}

// ---------- hero wave ----------
const wc = $('#wave'), wx = wc.getContext('2d');
let waveOn = true;
new IntersectionObserver(([e]) => (waveOn = e.isIntersecting)).observe(wc);
// sizes come from a ResizeObserver, so drawing never forces a layout; the Gaussian factor and
// the dashed envelope depend only on the size and are computed once per size
let WW = 0, WH = 0, envPath = null;
const GAUSS = Float64Array.from({ length: 241 }, (_, i) => { const x = -10 + (20 * i) / 240; return Math.exp(-(x * x) / 16); });
new ResizeObserver(() => { WW = wc.clientWidth; WH = wc.clientHeight; envPath = null; }).observe(wc);
function wave(now) {
  if (!waveOn || !WW) return;
  const d = Math.min(2, devicePixelRatio || 1), w = WW, h = WH;
  if (wc.width !== Math.round(w * d)) { wc.width = Math.round(w * d); wc.height = Math.round(h * d); }
  wx.setTransform(d, 0, 0, d, 0, 0);
  wx.clearRect(0, 0, w, h);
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
  // envelope ±e^(−x²/16), and a point riding one crest at the phase velocity
  const X = (x) => ((x + 10) / 20) * w, Y = (y) => h / 2 - y * h * 0.4;
  if (!envPath) {
    envPath = [1, -1].map((sg) => {
      const p = new Path2D();
      for (let i = 0; i <= 120; i++) { const x = -10 + (20 * i) / 120; (i ? p.lineTo : p.moveTo).call(p, X(x), Y(sg * Math.exp(-(x * x) / 16))); }
      return p;
    });
  }
  wx.strokeStyle = 'rgba(236,231,221,.28)';
  wx.lineWidth = 1;
  wx.setLineDash([3, 4]);
  for (const p of envPath) wx.stroke(p);
  wx.setLineDash([]);
  const P4 = 4 * Math.PI, xc = ((((ph + Math.PI / 2 + P4 / 2) % P4) + P4) % P4) - P4 / 2;
  const env = Math.exp(-(xc * xc) / 16), yc = Math.sin(xc - ph) * env;
  wx.fillStyle = `rgba(236,231,221,${env.toFixed(3)})`;
  wx.beginPath(); wx.arc(X(xc), Y(yc), 3, 0, 7); wx.fill();
}

// ---------- background: Conway's Game of Life ----------
// One byte per cell on a torus; the board is run for a few hundred generations before it is
// first shown, so the page opens on a life already in progress. Each generation is written into
// an image one pixel per cell, scaled up without smoothing, and cut into squares by a cached grid.
// Dead cells fade out over a few generations. Quiet boards get a small random patch now and then.
const lc = $('#life'), lx = lc.getContext('2d');
const CELL = 10, GEN_MS = 140, FADE = 0.55;
let CW = 0, CH = 0, cur, nxt, heat, img, xl, xr, lastGen = 0;

function soup(x0, y0, w, h, p) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++)
    cur[((y + CH) % CH) * CW + ((x + CW) % CW)] = Math.random() < p ? 1 : 0;
}
function lifeStep() {
  let changed = 0;
  for (let y = 0; y < CH; y++) {
    const up = ((y + CH - 1) % CH) * CW, me = y * CW, dn = ((y + 1) % CH) * CW;
    for (let x = 0; x < CW; x++) {
      const l = xl[x], r = xr[x];
      const n = cur[up + l] + cur[up + x] + cur[up + r] + cur[me + l] + cur[me + r] + cur[dn + l] + cur[dn + x] + cur[dn + r];
      const i = me + x, v = n === 3 || (n === 2 && cur[i]) ? 1 : 0;
      nxt[i] = v;
      changed += v ^ cur[i];
    }
  }
  [cur, nxt] = [nxt, cur];
  return changed;
}
// The canvas holds one pixel per cell; CSS scales it up (pixelated) and a static mask cuts the
// lines between cells, so a generation costs one small putImageData.
function sizeLife() {
  const w = Math.ceil(innerWidth / CELL), h = Math.ceil(innerHeight / CELL);
  if (w === CW && h === CH) return;
  CW = w; CH = h; // new board, pre-run so it starts mid-life
  cur = new Uint8Array(CW * CH); nxt = new Uint8Array(CW * CH); heat = new Uint8Array(CW * CH);
  xl = new Int32Array(CW); xr = new Int32Array(CW);
  for (let x = 0; x < CW; x++) { xl[x] = (x + CW - 1) % CW; xr[x] = (x + 1) % CW; }
  soup(0, 0, CW, CH, 0.32);
  for (let g = 0; g < 320; g++) lifeStep();
  for (let i = 0; i < cur.length; i++) heat[i] = cur[i] * 255;
  lc.width = CW; lc.height = CH;
  lc.style.width = CW * CELL + 'px'; lc.style.height = CH * CELL + 'px';
  img = lx.createImageData(CW, CH);
  for (let i = 0; i < CW * CH; i++) { img.data[i * 4] = 236; img.data[i * 4 + 1] = 231; img.data[i * 4 + 2] = 221; }
  paintLife();
}
function paintLife() {
  const d = img.data;
  for (let i = 0, n = cur.length; i < n; i++) d[i * 4 + 3] = heat[i];
  lx.putImageData(img, 0, 0);
}
function life(now) {
  if (REDUCE || document.hidden || now - lastGen < GEN_MS) return;
  lastGen = now;
  if (lifeStep() < CW * CH * 0.002) soup(Math.floor(Math.random() * CW), Math.floor(Math.random() * CH), 14, 10, 0.4);
  const d = img.data;
  for (let i = 0, n = cur.length; i < n; i++) { const v = cur[i] ? 255 : heat[i] * FADE; heat[i] = v; d[i * 4 + 3] = heat[i]; }
  lx.putImageData(img, 0, 0);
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

function buildAll() {
  for (const b of blocks) if (b.state === 'drawing') finish(b);
  blocks.forEach(build);
  buildIntegral();
  sizeGraph();
  sizeLife();
}

countFooter();
buildAll();
queue.push(...integralFormulas().map((f) => ({ ...f, n: ++plotted })));

const byEl = new Map(blocks.map((b) => [b.el, b]));
// Blocks start drawing as they come into view. One that leaves the view while still drawing is
// finished at once: nobody sees it, so its animation, formulas and graph work can stop.
const io = new IntersectionObserver((entries) => {
  let cut = false;
  entries.filter((e) => !e.isIntersecting).forEach((e) => { const b = byEl.get(e.target); if (b.state === 'drawing') { finish(b); cut = true; } });
  if (cut) nextFree = blocks.reduce((m, b) => (b.state === 'drawing' ? Math.max(m, b.t0 + b.end) : m), 0); // free the schedule
  entries.filter((e) => e.isIntersecting).map((e) => byEl.get(e.target)).sort((a, b) => a.i - b.i).forEach((b) => start(b));
}, { rootMargin: '0px 0px -12% 0px' });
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

let rt;
addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(buildAll, 160); });

let last = performance.now();
function frame(now) {
  const dt = clamp(now - last, 0, 64);
  last = now;
  updateIntegral(dt);
  pickFocus(now);
  feed(now);
  if (!mobile()) graph(now, dt);
  wave(now);
  life(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
