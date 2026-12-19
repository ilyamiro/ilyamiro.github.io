// A single-stroke geometric font where every stroke is a mathematical function.
// Units: baseline y = 0, x-height 5, cap height/ascender 8, descender -3.5 (y points up).
//
//   L  line segment        y = mx + b {x0 <= x <= x1}  (or x = c / y = c)
//   A  circular arc        (h + r cos t, k + r sin t) {t0 <= t <= t1}
//   E  elliptical arc      (h + a cos t, k + b sin t) {t0 <= t <= t1}
//   P  point               (x, y)
//   C  cubic Bézier       (a + bt + ct² + dt³, e + ft + gt² + ht³) {0 <= t <= 1}
//   B  lemniscate          (h + a cos t / (1 + sin^2 t), k + a sin t cos t / (1 + sin^2 t))
//
// Angles are in degrees; a0 > a1 means the arc is traced clockwise.

export const D2R = Math.PI / 180;
const L = (x1, y1, x2, y2) => ({ k: 'L', x1, y1, x2, y2 });
const A = (cx, cy, r, a0, a1) => ({ k: 'A', cx, cy, rx: r, ry: r, a0, a1 });
const E = (cx, cy, rx, ry, a0, a1) => ({ k: 'A', cx, cy, rx, ry, a0, a1 });
const P = (x, y) => ({ k: 'P', x, y });
const B = (cx, cy, a) => ({ k: 'B', cx, cy, a });

// char: [advance width, [strokes in drawing order]]
export const GLYPHS = {
  a: [5, [A(2.5, 2.5, 2.5, 45, 405), L(5, 5, 5, 0)]],
  b: [5, [L(0, 8, 0, 0), A(2.5, 2.5, 2.5, 180, 540)]],
  c: [4.6, [A(2.5, 2.5, 2.5, 40, 320)]],
  d: [5, [A(2.5, 2.5, 2.5, 0, 360), L(5, 8, 5, 0)]],
  e: [5, [L(0, 2.5, 5, 2.5), A(2.5, 2.5, 2.5, 0, 320)]],
  f: [4, [A(3, 6.5, 1.5, 30, 180), L(1.5, 6.5, 1.5, 0), L(0, 4.8, 3.6, 4.8)]],
  g: [5, [A(2.5, 2.5, 2.5, 45, 405), L(5, 5, 5, -1), A(2.5, -1, 2.5, 0, -155)]],
  h: [5, [L(0, 8, 0, 0), A(2.5, 2.5, 2.5, 180, 0), L(5, 2.5, 5, 0)]],
  i: [0, [L(0, 5, 0, 0), P(0, 7)]],
  j: [1.5, [L(1.5, 5, 1.5, -1.5), A(0, -1.5, 1.5, 0, -160), P(1.5, 7)]],
  k: [4.2, [L(0, 8, 0, 0), L(4, 5, 0, 1.7), L(1.3, 2.75, 4.2, 0)]],
  l: [0, [L(0, 8, 0, 0)]],
  m: [7, [L(0, 5, 0, 0), A(1.75, 3.25, 1.75, 180, 0), L(3.5, 3.25, 3.5, 0), A(5.25, 3.25, 1.75, 180, 0), L(7, 3.25, 7, 0)]],
  n: [5, [L(0, 5, 0, 0), A(2.5, 2.5, 2.5, 180, 0), L(5, 2.5, 5, 0)]],
  o: [5, [A(2.5, 2.5, 2.5, 90, 450)]],
  p: [5, [L(0, 5, 0, -3.5), A(2.5, 2.5, 2.5, 180, 540)]],
  q: [5, [A(2.5, 2.5, 2.5, 0, 360), L(5, 5, 5, -3.5)]],
  r: [3.6, [L(0, 5, 0, 0), A(2.5, 2.5, 2.5, 180, 60)]],
  s: [4, [E(2, 3.75, 2, 1.25, 20, 270), E(2, 1.25, 2, 1.25, 90, -160)]],
  t: [3.5, [L(1.5, 7, 1.5, 1.5), A(3, 1.5, 1.5, 180, 290), L(0, 4.8, 3.5, 4.8)]],
  u: [5, [L(0, 5, 0, 2.5), A(2.5, 2.5, 2.5, 180, 360), L(5, 5, 5, 0)]],
  v: [5, [L(0, 5, 2.5, 0), L(2.5, 0, 5, 5)]],
  w: [7, [L(0, 5, 1.75, 0), L(1.75, 0, 3.5, 4.2), L(3.5, 4.2, 5.25, 0), L(5.25, 0, 7, 5)]],
  x: [4.5, [L(0, 5, 4.5, 0), L(0, 0, 4.5, 5)]],
  y: [5, [L(0, 5, 2.65, 0), L(5, 5, 1, -3.5)]],
  z: [4.5, [L(0, 5, 4.5, 5), L(4.5, 5, 0, 0), L(0, 0, 4.5, 0)]],

  // capitals: cap height 8, same pen as the lowercase
  A: [5.6, [L(0, 0, 2.8, 8), L(2.8, 8, 5.6, 0), L(1.05, 3, 4.55, 3)]],
  B: [4.7, [L(0, 0, 0, 8), L(0, 8, 2.6, 8), A(2.6, 6.1, 1.9, 90, -90), L(0, 4.2, 2.6, 4.2), A(2.6, 2.1, 2.1, 90, -90), L(2.6, 0, 0, 0)]],
  C: [6.2, [E(3.6, 4, 3.6, 4, 45, 315)]],
  D: [5.8, [L(0, 0, 0, 8), L(0, 8, 1.8, 8), A(1.8, 4, 4, 90, -90), L(1.8, 0, 0, 0)]],
  E: [4.4, [L(4.4, 8, 0, 8), L(0, 8, 0, 0), L(0, 0, 4.4, 0), L(0, 4.2, 3.6, 4.2)]],
  F: [4.2, [L(4.2, 8, 0, 8), L(0, 8, 0, 0), L(0, 4.2, 3.4, 4.2)]],
  G: [7.2, [E(3.6, 4, 3.6, 4, 45, 360), L(7.2, 4, 4.2, 4)]],
  H: [5, [L(0, 8, 0, 0), L(5, 8, 5, 0), L(0, 4.2, 5, 4.2)]],
  I: [2.4, [L(1.2, 8, 1.2, 0), L(0, 8, 2.4, 8), L(0, 0, 2.4, 0)]],
  J: [3.8, [L(3.8, 8, 3.8, 2), A(1.9, 2, 1.9, 0, -180)]],
  K: [4.8, [L(0, 8, 0, 0), L(4.8, 8, 0, 3), L(1.6, 4.67, 4.8, 0)]],
  L: [4, [L(0, 8, 0, 0), L(0, 0, 4, 0)]],
  M: [6.4, [L(0, 0, 0, 8), L(0, 8, 3.2, 2.4), L(3.2, 2.4, 6.4, 8), L(6.4, 8, 6.4, 0)]],
  N: [5.2, [L(0, 0, 0, 8), L(0, 8, 5.2, 0), L(5.2, 0, 5.2, 8)]],
  O: [7.6, [E(3.8, 4, 3.8, 4, 90, 450)]],
  P: [4.5, [L(0, 0, 0, 8), L(0, 8, 2.4, 8), A(2.4, 5.9, 2.1, 90, -90), L(2.4, 3.8, 0, 3.8)]],
  Q: [7.6, [E(3.8, 4, 3.8, 4, 90, 450), L(4.6, 1.6, 7.4, -0.6)]],
  R: [4.6, [L(0, 0, 0, 8), L(0, 8, 2.4, 8), A(2.4, 5.9, 2.1, 90, -90), L(2.4, 3.8, 0, 3.8), L(2.2, 3.8, 4.6, 0)]],
  S: [4.8, [E(2.4, 6, 2.4, 2, 20, 270), E(2.4, 2, 2.4, 2, 90, -160)]],
  T: [5.2, [L(0, 8, 5.2, 8), L(2.6, 8, 2.6, 0)]],
  U: [5.2, [L(0, 8, 0, 2.6), A(2.6, 2.6, 2.6, 180, 360), L(5.2, 2.6, 5.2, 8)]],
  V: [5.6, [L(0, 8, 2.8, 0), L(2.8, 0, 5.6, 8)]],
  W: [8, [L(0, 8, 2, 0), L(2, 0, 4, 6), L(4, 6, 6, 0), L(6, 0, 8, 8)]],
  X: [5.2, [L(0, 8, 5.2, 0), L(0, 0, 5.2, 8)]],
  Y: [5.4, [L(0, 8, 2.7, 4), L(5.4, 8, 2.7, 4), L(2.7, 4, 2.7, 0)]],
  Z: [5, [L(0, 8, 5, 8), L(5, 8, 0, 0), L(0, 0, 5, 0)]],

  0: [5, [E(2.5, 4, 2.5, 4, 90, 450)]],
  1: [2.5, [L(0.3, 6.3, 2, 8), L(2, 8, 2, 0)]],
  2: [5, [A(2.5, 5.5, 2.5, 160, -40), L(4.415, 3.893, 0, 0), L(0, 0, 5, 0)]],
  3: [4.3, [A(2.3, 6, 2, 150, -90), A(2.3, 2, 2, 90, -150)]],
  4: [5, [L(3.6, 0, 3.6, 8), L(3.6, 8, 0, 2.5), L(0, 2.5, 5, 2.5)]],
  5: [5.1, [L(4.6, 8, 0.9, 8), L(0.9, 8, 0.83, 4.59), A(2.5, 2.6, 2.6, 130, -150)]],
  6: [5, [E(5, 2.5, 5, 5.5, 110, 180), A(2.5, 2.5, 2.5, 180, 540)]],
  7: [5, [L(0, 8, 5, 8), L(5, 8, 1.6, 0)]],
  8: [5, [A(2.5, 6.2, 1.8, 270, 630), A(2.5, 2.2, 2.2, 90, 450)]],
  9: [5, [A(2.5, 5.5, 2.5, 0, 360), E(0, 5.5, 5, 5.5, 0, -70)]],

  '.': [0.6, [P(0.3, 0.3)]],
  ',': [0.6, [L(0.6, 0.7, 0, -1.3)]],
  ':': [0.6, [P(0.3, 4.5), P(0.3, 0.3)]],
  ';': [0.6, [P(0.4, 4.5), L(0.6, 0.7, 0, -1.3)]],
  '-': [3, [L(0, 2.6, 3, 2.6)]],
  '—': [6, [L(0, 2.6, 6, 2.6)]],
  '·': [0.6, [P(0.3, 2.8)]],
  '/': [4, [L(0, -1, 4, 8.5)]],
  '?': [4, [A(2, 6, 2, 160, -90), L(2, 4, 2, 2.3), P(2, 0.3)]],
  '!': [0.6, [L(0.3, 8, 0.3, 2.5), P(0.3, 0.3)]],
  '(': [1.6, [E(3, 2.5, 3, 6, 120, 240)]],
  ')': [1.6, [E(-1.5, 2.5, 3, 6, 60, -60)]],
  "'": [0.6, [L(0.3, 8, 0.3, 6.2)]],
  '+': [4, [L(0, 2.5, 4, 2.5), L(2, 0.5, 2, 4.5)]],
  '=': [4, [L(0, 3.5, 4, 3.5), L(0, 1.5, 4, 1.5)]],
  '→': [5.5, [L(0, 2.5, 5.5, 2.5), L(3.8, 4.2, 5.5, 2.5), L(5.5, 2.5, 3.8, 0.8)]],
  '∞': [6.4, [B(3.2, 2.5, 3.2)]],
  '@': [7.2, [A(3.6, 2.6, 1.6, 0, 360), L(5.2, 4.2, 5.2, 1.8), A(6.1, 1.8, 0.9, 180, 360), A(3.6, 2.6, 3.6, -13, 300)]],
};
GLYPHS['’'] = GLYPHS["'"];

export function shift(p, dx, dy) {
  if (p.k === 'L') return { ...p, x1: p.x1 + dx, y1: p.y1 + dy, x2: p.x2 + dx, y2: p.y2 + dy };
  if (p.k === 'P') return { ...p, x: p.x + dx, y: p.y + dy };
  if (p.k === 'C') return { ...p, pts: p.pts.map(([x, y]) => [x + dx, y + dy]) };
  return { ...p, cx: p.cx + dx, cy: p.cy + dy };
}

// Evaluate a stroke into a polyline.
export function sample(p) {
  const o = [];
  if (p.k === 'L') return [[p.x1, p.y1], [p.x2, p.y2]];
  if (p.k === 'P') {
    for (let i = 0; i <= 12; i++) { const t = (i / 12) * 2 * Math.PI; o.push([p.x + 0.22 * Math.cos(t), p.y + 0.22 * Math.sin(t)]); }
    return o;
  }
  if (p.k === 'C') {
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      o.push([0, 1].map((k) => p.pts.reduce((s, q, j) => s + w[j] * q[k], 0)));
    }
    return o;
  }
  if (p.k === 'B') {
    for (let i = 0; i <= 96; i++) {
      const t = (i / 96) * 2 * Math.PI, d = 1 + Math.sin(t) ** 2;
      o.push([p.cx + (p.a * Math.cos(t)) / d, p.cy + (p.a * Math.sin(t) * Math.cos(t)) / d]);
    }
    return o;
  }
  const n = Math.max(4, Math.ceil(Math.abs(p.a1 - p.a0) / 7.5));
  for (let i = 0; i <= n; i++) {
    const t = (p.a0 + ((p.a1 - p.a0) * i) / n) * D2R;
    o.push([p.cx + p.rx * Math.cos(t), p.cy + p.ry * Math.sin(t)]);
  }
  return o;
}

// ---------- formula typesetting (HTML) ----------
export const num = (v) => {
  const r = Math.round(v * 100) / 100;
  return String(Object.is(r, -0) ? 0 : r).replace('-', '−');
};
const I = (s) => `<i>${s}</i>`;
const SQ = '<sup>2</sup>';
const less = (v, c) => (Math.abs(c) < 1e-9 ? I(v) : `${I(v)} ${c > 0 ? '−' : '+'} ${num(Math.abs(c))}`);
const aff = (c, k, fn) => `${Math.abs(c) < 1e-9 ? '' : num(c) + ' + '}${k === 1 ? '' : num(k) + ' '}${fn}`;
const R = (lo, hi, v) => `<span class="r">{${lo} ≤ ${I(v)} ≤ ${hi}}</span>`;

export function piFrac(deg) {
  const q = deg / 180;
  for (const d of [1, 2, 3, 4, 6, 9, 12, 18, 36]) {
    const n = Math.round(q * d);
    if (Math.abs(q * d - n) < 1e-6) {
      if (n === 0) return '0';
      const a = Math.abs(n);
      return `${n < 0 ? '−' : ''}${a === 1 ? '' : a}π${d === 1 ? '' : '/' + d}`;
    }
  }
  return num(deg * D2R);
}

export function tex(p) {
  if (p.k === 'P') return `(${num(p.x)}, ${num(p.y)})`;
  if (p.k === 'L') {
    const [xa, xb] = [Math.min(p.x1, p.x2), Math.max(p.x1, p.x2)];
    const [ya, yb] = [Math.min(p.y1, p.y2), Math.max(p.y1, p.y2)];
    if (Math.abs(p.y1 - p.y2) < 1e-9) return `${I('y')} = ${num(p.y1)} ${R(num(xa), num(xb), 'x')}`;
    if (Math.abs(p.x1 - p.x2) < 1e-9) return `${I('x')} = ${num(p.x1)} ${R(num(ya), num(yb), 'y')}`;
    const m = (p.y2 - p.y1) / (p.x2 - p.x1), b = p.y1 - m * p.x1;
    return `${I('y')} = ${num(m)}${I('x')} ${b < 0 ? '−' : '+'} ${num(Math.abs(b))} ${R(num(xa), num(xb), 'x')}`;
  }
  const t = I('t');
  if (p.k === 'C') { // power basis of the Bézier
    const pow = ['', t, `${t}${SQ}`, `${t}<sup>3</sup>`];
    const poly = (k) => {
      const [a, b, c, d] = p.pts.map((q) => q[k]);
      const co = [a, 3 * (b - a), 3 * (a - 2 * b + c), d - a + 3 * (b - c)];
      let out = '';
      co.forEach((v, j) => {
        if (Math.abs(v) < 0.005) return;
        const mag = (j && Math.abs(Math.abs(v) - 1) < 0.005 ? '' : num(Math.abs(v))) + pow[j];
        out += out ? ` ${v < 0 ? '−' : '+'} ${mag}` : `${v < 0 ? '−' : ''}${mag}`;
      });
      return out || '0';
    };
    return `(${poly(0)}, ${poly(1)}) ${R(0, 1, 't')}`;
  }
  if (p.k === 'B') {
    const den = `(1 + sin${SQ}${t})`;
    return `(${num(p.cx)} + ${num(p.a)} cos ${t} / ${den}, ${num(p.cy)} + ${num(p.a)} sin ${t} cos ${t} / ${den})`;
  }
  if (Math.abs(p.a1 - p.a0) >= 359.9) {
    if (p.rx === p.ry) return `(${less('x', p.cx)})${SQ} + (${less('y', p.cy)})${SQ} = ${num(p.rx * p.rx)}`;
    return `(${less('x', p.cx)})${SQ}/${num(p.rx * p.rx)} + (${less('y', p.cy)})${SQ}/${num(p.ry * p.ry)} = 1`;
  }
  const lo = Math.min(p.a0, p.a1), hi = Math.max(p.a0, p.a1);
  return `(${aff(p.cx, p.rx, 'cos ' + t)}, ${aff(p.cy, p.ry, 'sin ' + t)}) ${R(piFrac(lo), piFrac(hi), 't')}`;
}

// ---------- text layout ----------
export const SPACE = 3.8;
const gw = (ch) => (GLYPHS[ch] ? GLYPHS[ch][0] : 2);

// ---- optical spacing ----
// Each glyph's ink is scanned in thin horizontal bands for its leftmost and rightmost point.
// A pair is set so that the average gap over the heights both glyphs share equals the gap
// between two straight stems (ls), with very open bands capped so a void under an arm does not
// pull letters into each other, and never closer than a minimum gap.
const BAND = 0.25, YMIN = -4, NB = 52;
const profiles = {};
function profile(ch) {
  if (ch in profiles) return profiles[ch];
  const g = GLYPHS[ch];
  if (!g) return (profiles[ch] = null);
  const lo = new Float64Array(NB).fill(Infinity), hi = new Float64Array(NB).fill(-Infinity);
  const put = (x, y) => {
    const k = Math.round((y - YMIN) / BAND);
    if (k < 0 || k >= NB) return;
    if (x < lo[k]) lo[k] = x;
    if (x > hi[k]) hi[k] = x;
  };
  for (const p of g[1]) {
    const pts = sample(p);
    pts.forEach(([x, y], i) => {
      put(x, y);
      if (!i) return;
      const [x0, y0] = pts[i - 1];
      const ka = Math.ceil((Math.min(y0, y) - YMIN) / BAND), kb = Math.floor((Math.max(y0, y) - YMIN) / BAND);
      for (let k = ka; k <= kb; k++) { const yy = YMIN + k * BAND; put(x0 + ((x - x0) * (yy - y0)) / (y - y0 || 1), yy); }
    });
  }
  return (profiles[ch] = { lo, hi });
}
const pairs = new Map();
// distance from the origin of glyph a to the origin of glyph b
export function advance(a, b, ls) {
  const key = a + b + ls;
  let d = pairs.get(key);
  if (d !== undefined) return d;
  const d0 = gw(a) + ls, pa = profile(a), pb = profile(b);
  d = d0;
  if (pa && pb) {
    const ks = [];
    for (let k = 0; k < NB; k++) if (pa.hi[k] > -Infinity && pb.lo[k] < Infinity) ks.push(k);
    if (ks.length >= 4) {
      const cap = ls + 2.5, tmin = 0.85 * ls + 0.25;
      const gap = ks.map((k) => pb.lo[k] - pa.hi[k]);
      const avg = (dx) => { let s = 0; for (const g of gap) s += Math.min(cap, dx + g); return s / gap.length; };
      let lo = d0 - 3, hi = d0 + 0.6;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (avg(m) < ls) lo = m; else hi = m; }
      const minGap = Math.min(...ks.map((k) => d0 + pb.lo[k] - pa.hi[k]));
      d = Math.max(hi, d0 + tmin - minGap);
      d = Math.min(d, d0 + 0.6);
    }
  }
  pairs.set(key, d);
  return d;
}

export function layout(text, maxW, ls, lh) {
  const words = text.split(/\s+/).filter(Boolean);
  const wordW = (w) => { const c = [...w]; let x = 0; for (let i = 1; i < c.length; i++) x += advance(c[i - 1], c[i], ls); return x + gw(c[c.length - 1]); };
  const lines = [];
  let cur = [], curW = 0;
  for (const w of words) {
    const ww = wordW(w);
    if (cur.length && curW + SPACE + ww > maxW) { lines.push(cur); cur = []; curW = 0; }
    curW += (cur.length ? SPACE : 0) + ww;
    cur.push(w);
  }
  if (cur.length) lines.push(cur);

  const strokes = [], widths = [];
  let gi = 0;
  lines.forEach((ln, k) => {
    let x = 0;
    const by = -k * lh;
    ln.forEach((word, wi) => {
      if (wi) x += SPACE;
      const cs = [...word];
      cs.forEach((ch, ci) => {
        const g = GLYPHS[ch];
        if (g) { for (const p of g[1]) strokes.push({ prim: shift(p, x, by), gi, ch }); gi++; }
        x += ci < cs.length - 1 ? advance(ch, cs[ci + 1], ls) : gw(ch);
      });
    });
    widths.push(x);
  });
  return { lines: lines.length, strokes, widths, glyphCount: gi };
}
