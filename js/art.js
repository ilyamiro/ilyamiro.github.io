// Drawings made of the same primitives as the font, in font units (y up, inside -4.4..9.6).
// Each drawing: { w, top, bot, parts: [{ fill, prims }] }. A part is drawn as one "glyph";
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

// a tesseract: a cube inside a cube, their corners joined, with a pawn standing in the middle
function tesseract() {
  const off = [3.2, 2.4], c = [6.1, 2.5];
  const cube = (k) => { // 8 corners: front square, then the back one
    const v = [];
    for (const b of [0, 1]) for (const [x, y] of [[0, -3.2], [9, -3.2], [9, 5.8], [0, 5.8]]) {
      const X = x + b * off[0], Y = y + b * off[1];
      v.push([r2(c[0] + k * (X - c[0])), r2(c[1] + k * (Y - c[1]))]);
    }
    return v;
  };
  const edges = (v) => [0, 1, 2, 3].flatMap((i) => [
    L(...v[i], ...v[(i + 1) % 4]), L(...v[i + 4], ...v[((i + 1) % 4) + 4]), L(...v[i], ...v[i + 4]),
  ]);
  const O = cube(1), I = cube(0.5);
  // pawn: base dome, two flared sides, collar and head, scaled by s with its base at (px, py)
  const s = 0.62, px = 6.25, py = 0.75;
  const P = (x, y) => [r2(px + s * x), r2(py + s * y)];
  const pawn = [
    E(px, py, r2(2 * s), r2(0.9 * s), 0, 180), L(...P(-2, 0), ...P(2, 0)),
    C(...P(1.35, 0.66), ...P(0.75, 1.5), ...P(0.55, 2.6), ...P(0.6, 3.55)),
    C(...P(-1.35, 0.66), ...P(-0.75, 1.5), ...P(-0.55, 2.6), ...P(-0.6, 3.55)),
    E(px, r2(py + 3.6 * s), r2(1.15 * s), r2(0.28 * s), 0, 360),
    A(px, r2(py + 4.75 * s), r2(1.1 * s), -90, 270),
  ];
  return {
    w: 12.2, top: 8.2, bot: -3.2,
    parts: [
      { prims: edges(O) }, { prims: edges(I) },
      { prims: O.map((p, i) => L(...p, ...I[i])) },
      { prims: pawn },
    ],
  };
}

export const ART = { serpantinum, ski, tesseract: tesseract() };

// svg path data of a part's outline (lines and cubics), for the fill
export function outline(prims, P) {
  const start = (p) => (p.k === 'C' ? p.pts[0] : [p.x1, p.y1]);
  return `M${P(...start(prims[0]))}` + prims.map((p) => (p.k === 'C'
    ? `C${P(...p.pts[1])} ${P(...p.pts[2])} ${P(...p.pts[3])}` : `L${P(p.x2, p.y2)}`)).join('') + 'Z';
}
