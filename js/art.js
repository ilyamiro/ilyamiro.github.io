// Drawings made of the same primitives as the font, in font units (y up, inside -4.4..9.6).
// Each drawing: { w, top, bot, parts: [{ fill, faint, prims }] }. A part is drawn as one "glyph";
// parts with fill: true are closed outlines that get filled in once drawn.
import { LOGO, LOGO_W } from './logo.js';

const L = (x1, y1, x2, y2) => ({ k: 'L', x1, y1, x2, y2 });
const A = (cx, cy, r, a0, a1) => ({ k: 'A', cx, cy, rx: r, ry: r, a0, a1 });
const E = (cx, cy, rx, ry, a0, a1) => ({ k: 'A', cx, cy, rx, ry, a0, a1 });
const C = (...p) => ({ k: 'C', pts: [[p[0], p[1]], [p[2], p[3]], [p[4], p[5]], [p[6], p[7]]] });
const r2 = (v) => Math.round(v * 100) / 100;

// the Serpantinum logo, traced from its svg
const serpantinum = {
  w: LOGO_W, top: 9.5, bot: -3.5,
  parts: LOGO.map((c) => ({ fill: true, prims: c.map((g) => (g.length === 8 ? C(...g) : L(...g))) })),
};

// the Ski logo (assets/logo.svg of Ski): two skis and three speed lines, svg units / 24
const sx = (x) => r2((x - 44) / 24), sy = (y) => r2((256 - y) / 24 + 3);
const poly = (pts, dx = 0, dy = 0) => pts.map(([x, y], i) => {
  const [u, v] = pts[(i + 1) % pts.length];
  return L(sx(x + dx), sy(y + dy), sx(u + dx), sy(v + dy));
});
const tip = [[96, 248], [122, 212], [168, 212], [142, 248]];
const board = [[192, 212], [292, 212], [376, 184], [352, 248], [166, 248]];
const ski = {
  w: sx(420), top: sy(176), bot: sy(336),
  parts: [
    { prims: [L(sx(48), sy(230), sx(70), sy(230))] },
    { fill: true, prims: poly(tip) }, { fill: true, prims: poly(board) },
    { prims: [L(sx(60), sy(302), sx(112), sy(302)), L(sx(84), sy(318), sx(112), sy(318))] },
    { fill: true, prims: poly(tip, 40, 80) }, { fill: true, prims: poly(board, 40, 80) },
  ],
};

// a tesseract: a cube inside a cube, their corners joined, with a pawn standing in the middle.
// The pawn is a single closed outline, filled once drawn.
function tesseract() {
  const cube = (k) => { // 8 corners: front square, then the back one, scaled by k about the centre
    const c = [6, 2.5], v = [];
    for (const [dx, dy] of [[0, 0], [4, 3]]) for (const [x, y] of [[0, -3], [8, -3], [8, 5], [0, 5]])
      v.push([r2(c[0] + k * (x + dx - c[0])), r2(c[1] + k * (y + dy - c[1]))]);
    return v;
  };
  const squares = (v) => [0, 4].flatMap((o) => [0, 1, 2, 3].map((i) => L(...v[o + i], ...v[o + ((i + 1) % 4)])));
  const depth = (v) => [0, 1, 2, 3].map((i) => L(...v[i], ...v[i + 4]));
  const O = cube(1), I = cube(0.5);

  // pawn, local units (base centre at 0, 0), mirrored halves joined into one outline
  const s = 0.62, bx = 6, by = 0.45;
  const P = (x, y) => [r2(bx + s * x), r2(by + s * y)];
  const hr = 1.05, hy = 4.7, ha = -56; // head circle: radius, centre height, angle where it meets the neck
  const nx = hr * Math.cos(ha * Math.PI / 180), ny = hy + hr * Math.sin(ha * Math.PI / 180);
  const right = [
    [1.55, 0, 1.55, 0.3], [1.55, 0.3, 1.55, 0.75, 1.15, 0.85, 0.85, 0.95], [0.85, 0.95, 0.55, 1.6, 0.42, 2.6, 0.45, 3.3],
    [0.45, 3.3, 1.05, 3.4], [1.05, 3.4, 1.05, 3.62], [1.05, 3.62, nx, ny],
  ];
  const seg = (g, m) => { const q = g.map((v, i) => (i % 2 ? v : m * v)); return q.length === 8 ? C(...q.flatMap((v, i) => i % 2 ? [] : P(v, q[i + 1]))) : L(...P(q[0], q[1]), ...P(q[2], q[3])); };
  const rev = (g) => (g.length === 8 ? [g[6], g[7], g[4], g[5], g[2], g[3], g[0], g[1]] : [g[2], g[3], g[0], g[1]]);
  const pawn = [
    L(...P(-1.55, 0), ...P(1.55, 0)),
    ...right.map((g) => seg(g, 1)),
    A(bx, r2(by + s * hy), r2(s * hr), ha, 180 - ha),
    ...right.slice().reverse().map((g) => seg(rev(g), -1)),
  ];
  return {
    w: 12, top: 8, bot: -3,
    parts: [
      { prims: squares(O) }, { prims: depth(O) },
      { prims: squares(I) }, { prims: depth(I) },
      { faint: true, prims: O.map((p, i) => L(...p, ...I[i])) },
      { fill: true, prims: pawn },
    ],
  };
}

export const ART = { serpantinum, ski, tesseract: tesseract() };

// svg path data of a part's outline (lines, arcs and cubics), for the fill; u = px per unit
export function outline(prims, P, u) {
  const D = Math.PI / 180;
  const at = (p, a) => [p.cx + p.rx * Math.cos(a * D), p.cy + p.ry * Math.sin(a * D)];
  const start = (p) => (p.k === 'C' ? p.pts[0] : p.k === 'A' ? at(p, p.a0) : [p.x1, p.y1]);
  return `M${P(...start(prims[0]))}` + prims.map((p) => {
    if (p.k === 'C') return `C${P(...p.pts[1])} ${P(...p.pts[2])} ${P(...p.pts[3])}`;
    if (p.k === 'A') return `A${p.rx * u} ${p.ry * u} 0 ${Math.abs(p.a1 - p.a0) > 180 ? 1 : 0} ${p.a1 < p.a0 ? 1 : 0} ${P(...at(p, p.a1))}`;
    return `L${P(p.x2, p.y2)}`;
  }).join('') + 'Z';
}
