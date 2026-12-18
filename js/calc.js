// Integrals worked out step by step, set sideways along the integral sign. Scrolling moves through
// the steps; tokens that survive a step slide to their new place, the rest fade out or in.

// Each step is a line of tokens separated by spaces. In a token, ^x / ^{…} is a superscript,
// _x / _{…} a subscript; an integral sign with both gets its limits stacked.
const DERIVATIONS = [
  [
    '∫ x e^x dx',
    '∫ x e^x dx = x e^x − ∫ e^x dx',
    '∫ x e^x dx = x e^x − e^x + C',
    '∫ x e^x dx = ( x − 1 ) e^x + C',
  ],
  [
    'I = ∫_0^∞ e^{−x²} dx',
    'I² = ∫_0^∞ ∫_0^∞ e^{−(x²+y²)} dx dy',
    'I² = ∫_0^{π/2} ∫_0^∞ e^{−r²} r dr dθ',
    'I² = π/2 · 1/2',
    'I = √π / 2',
    '∫_0^∞ e^{−x²} dx = √π / 2',
  ],
  [
    '∫ dx / (1+x²)',
    'x = tan θ , dx = sec²θ dθ',
    '∫ sec²θ / (1+tan²θ) dθ',
    '∫ dθ = θ + C',
    '∫ dx / (1+x²) = arctan x + C',
  ],
  [
    '∫_0^∞ sin x / x dx',
    'I(a) = ∫_0^∞ e^{−ax} sin x / x dx',
    'I′(a) = − ∫_0^∞ e^{−ax} sin x dx',
    'I′(a) = − 1 / (1+a²)',
    'I(a) = π/2 − arctan a',
    '∫_0^∞ sin x / x dx = I(0) = π/2',
  ],
  [
    '∫ sin²x dx',
    '∫ (1 − cos 2x) / 2 dx',
    '∫ 1/2 dx − ∫ cos 2x / 2 dx',
    '∫ sin²x dx = x/2 − sin 2x / 4 + C',
  ],
  [
    '∫ ln x dx = x ln x − ∫ x · 1/x dx',
    '∫ ln x dx = x ln x − x + C',
  ],
  [
    '∫ e^x sin x dx = e^x sin x − ∫ e^x cos x dx',
    '= e^x sin x − e^x cos x − ∫ e^x sin x dx',
    '∫ e^x sin x dx = e^x ( sin x − cos x ) / 2 + C',
  ],
  [
    'Γ(n+1) = ∫_0^∞ x^n e^{−x} dx',
    '= [ −x^n e^{−x} ]_0^∞ + n ∫_0^∞ x^{n−1} e^{−x} dx',
    'Γ(n+1) = n Γ(n) = n!',
  ],
  [
    '∫_{−∞}^∞ dx / (1+x²) = [ arctan x ]_{−∞}^∞ = π',
  ],
  [
    '∫_0^1 x^n dx = [ x^{n+1} / (n+1) ]_0^1 = 1 / (n+1)',
  ],
];
const STEPS = DERIVATIONS.flat();

// letters in italic, function names and the d of a differential upright
const ital = (s) => s.replace(/(arctan|sin|cos|tan|sec)|([A-Za-zθ])/g, (m, fn, v) => (fn ? fn : `<i>${v}</i>`));
function base(s) {
  const dm = /^d([a-zθ])$/.exec(s);
  return dm ? `d<i>${dm[1]}</i>` : ital(s);
}
function script(s, i) {
  if (s[i] === '{') { const j = s.indexOf('}', i); return [s.slice(i + 1, j), j + 1]; }
  return [s[i], i + 1];
}
function tokenHTML(tok) {
  let i = tok.search(/[\^_]/);
  if (i < 0) return base(tok);
  let out = base(tok.slice(0, i)), sub = '', sup = '';
  while (i < tok.length && (tok[i] === '^' || tok[i] === '_')) {
    const [v, j] = script(tok, i + 1);
    if (tok[i] === '^') sup = v; else sub = v;
    i = j;
  }
  const rest = base(tok.slice(i));
  if (sub && sup) return `${out}<span class="lims"><span>${ital(sup)}</span><span>${ital(sub)}</span></span>${rest}`;
  return out + (sup ? `<sup>${ital(sup)}</sup>` : `<sub>${ital(sub)}</sub>`) + rest;
}

const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
let placed = [];

// Lay the steps one after another down the stem, from y0 to y1 (page px), just right of x.
// Each step is turned 90° so the tops of its letters face the integral; steps skip the
// section ticks (avoid: their y positions).
export function buildCalc(host, { x, y0, y1, avoid }) {
  host.querySelectorAll('.calc-step').forEach((e) => e.remove());
  const els = STEPS.map((st) => {
    const el = document.createElement('div');
    el.className = 'calc-step';
    el.innerHTML = st.split(' ').map((t, i) => `<span style="--i:${i}">${tokenHTML(t)}</span>`).join('');
    host.appendChild(el);
    return el;
  });
  const lens = els.map((e) => e.offsetWidth);
  const gap = parseFloat(getComputedStyle(els[0]).fontSize) * 3.2;
  let y = y0, k = 0;
  placed = []; shown = 0;
  // go round the derivations until the stem is full
  for (let tries = 0; tries < 200; tries++, k = (k + 1) % els.length) {
    let a = y, b = y + lens[k];
    for (const t of avoid) if (b > t - 16 && a < t + 16) { a = t + 18; b = a + lens[k]; }
    if (b > y1) break;
    const el = placed.some((p) => p.k === k) ? els[k].cloneNode(true) : els[k];
    if (el !== els[k]) host.appendChild(el);
    el.style.left = x + 'px';
    el.style.top = b + 'px';
    if (REDUCE) el.classList.add('on');
    placed.push({ el, k, y: (a + b) / 2 });
    y = b + gap;
  }
  els.forEach((e, i) => { if (!placed.some((p) => p.k === i)) e.remove(); });
}

// show every step the integral's reveal (page px) has passed
let shown = 0;
export function revealCalc(r) {
  while (shown < placed.length && r > placed[shown].y) placed[shown++].el.classList.add('on');
}
