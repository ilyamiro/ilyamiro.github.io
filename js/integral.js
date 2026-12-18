// The integral sign: the Computer Modern display integral (cmex10 "integraldisplay", the one LaTeX
// uses for \displaystyle\int), cut at mid-height and stretched with a vertical extender.
// Outline in font units (2048/em, y up). Each entry is a quadratic B-spline run, as in TrueType:
// on-curve points are implied midway between consecutive off-curve points.
// Every piece is a quadratic Bézier  B(t) = (1−t)²P₀ + 2(1−t)t P₁ + t²P₂.
const START = [217, -4446];
const RUNS = [
  [[268, -4497], [342, -4497]],
  [[416, -4497], [538, -4294], [630, -3990], [673, -3785], [705, -3623]],
  [[734, -3472], [788, -3168], [845, -2825], [908, -2472], [948, -2273]],
  'CUT',
  [[1002, -2011], [1049, -1786], [1145, -1361], [1176, -1226], [1249, -924]],
  [[1276, -817]],
  [[1322, -637], [1372, -452], [1477, -185], [1619, 0], [1704, 0]],
  [[1764, 0], [1867, -54], [1931, -148], [1931, -209]],
  [[1931, -253], [1873, -311], [1829, -311]],
  [[1784, -311], [1724, -253], [1724, -209]],
  [[1724, -164], [1784, -104], [1829, -104]],
  [[1776, -53], [1706, -53]],
  [[1668, -53], [1577, -275], [1500, -576], [1459, -777], [1430, -928]],
  [[1396, -1099], [1351, -1353], [1287, -1727], [1226, -2065], [1184, -2277]],
  'CUT',
  [[1157, -2411], [1055, -2896], [1022, -3042], [887, -3610], [883, -3627]],
  [[858, -3721]],
  [[805, -3938], [698, -4267], [491, -4551], [342, -4551]],
  [[253, -4551], [115, -4431], [115, -4344]],
  [[115, -4299], [175, -4239], [219, -4239]],
  [[248, -4239], [295, -4267], [322, -4315], [322, -4344]],
  [[322, -4388], [262, -4446], [217, -4446]],
];
export const GLYPH = { xMin: 115, xMax: 1931, yMin: -4551, yMax: 0, cut: -2275 };
const SLANT = 0.2; // the stem's dx/dy at the cut

// Expand the runs into explicit quadratic pieces [P0, P1, P2] (a run of one point is a line).
function pieces() {
  const out = [];
  let cur = START;
  for (const run of RUNS) {
    if (run === 'CUT') { out.push('CUT'); continue; }
    if (run.length === 1) { out.push([cur, null, run[0]]); cur = run[0]; continue; }
    for (let i = 0; i < run.length - 1; i++) {
      const c = run[i];
      const end = i === run.length - 2 ? run[i + 1] : [(c[0] + run[i + 1][0]) / 2, (c[1] + run[i + 1][1]) / 2];
      out.push([cur, c, end]);
      cur = end;
    }
  }
  return out;
}
const PIECES = pieces();

// Map a font-unit point into the stretched glyph (still font units, y up). h = +1 top half, −1 bottom.
// The halves move apart by ext and bend smoothly so the stem meets the extender vertically:
// x' = x − s·d̂·D(1 − e^(−|d̂|/D)),  d̂ = y − cut (clamped to the point's half).
function warp([x, y], h, ext, D) {
  const d = h > 0 ? Math.max(0, y - GLYPH.cut) : Math.min(0, y - GLYPH.cut);
  const bend = SLANT * Math.sign(d) * D * (1 - Math.exp(-Math.abs(d) / D));
  return [x - bend, y + (h * ext) / 2];
}

// SVG path (screen coords) for the integral spanning [top, bottom] px, scale px/unit, stem center x = xc.
export function integralPath({ top, bottom, scale, xc, D = 900 }) {
  const ext = Math.max(0, (bottom - top) / scale - (GLYPH.yMax - GLYPH.yMin));
  const X = (p) => (xc + (p[0] - STEM_X) * scale).toFixed(2);
  const Y = (p) => (top + (GLYPH.yMax + ext / 2 - p[1]) * scale).toFixed(2);
  const pt = (p, h) => { const w = warp(p, h, ext, D); return `${X(w)} ${Y(w)}`; };
  let h = -1, last = START, d = `M${pt(START, h)}`;
  for (const pc of PIECES) {
    if (pc === 'CUT') { h = -h; d += `L${pt(last, h)}`; continue; } // the straight extender
    // sample the original curve and bend each sample: bending only the control points
    // breaks the smoothness where neighbouring pieces meet
    const [s, c, e] = pc;
    if (!c) d += `L${pt(e, h)}`;
    else {
      const n = Math.max(4, Math.ceil(Math.hypot(e[0] - s[0], e[1] - s[1]) * scale / 1.5));
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t;
        d += `L${pt([u * u * s[0] + 2 * u * t * c[0] + t * t * e[0], u * u * s[1] + 2 * u * t * c[1] + t * t * e[1]], h)}`;
      }
    }
    last = e;
  }
  return d + 'Z';
}
export const STEM_X = 1066; // stem center at the cut, font units

// The pieces as formulas: each quadratic Bézier expanded to (a + bt + ct², e + ft + gt²).
export function integralPieces() {
  return PIECES.filter((p) => p !== 'CUT');
}
