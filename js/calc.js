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

let line, cur = -1;
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initCalc(el) {
  line = document.createElement('div');
  line.className = 'calc-line';
  el.appendChild(line);
}

function show(k) {
  const old = new Map();
  for (const sp of line.children) if (sp.dataset.k) old.set(sp.dataset.k, { x: sp.offsetLeft, y: sp.offsetTop, h: sp.innerHTML });
  const seen = {};
  line.innerHTML = STEPS[k].split(' ').map((t) => {
    const h = tokenHTML(t), n = (seen[h] = (seen[h] || 0) + 1);
    return `<span data-k="${encodeURIComponent(h)}#${n}">${h}</span>`;
  }).join('');
  if (REDUCE) return;
  const now = new Set([...line.children].map((sp) => sp.dataset.k));
  for (const [k, o] of old) {
    if (now.has(k)) continue;
    const g = document.createElement('span');
    g.className = 'ghost';
    g.innerHTML = o.h;
    g.style.left = o.x + 'px'; g.style.top = o.y + 'px';
    line.appendChild(g);
    g.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(.6em)' }], { duration: 360, easing: 'ease-in', fill: 'forwards' }).onfinish = () => g.remove();
  }
  for (const sp of line.children) {
    if (!sp.dataset.k) continue;
    const was = old.get(sp.dataset.k)?.x;
    if (was === undefined) sp.animate([{ opacity: 0, transform: 'translateY(-.6em)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 160, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    else if (was !== sp.offsetLeft) sp.animate([{ transform: `translateX(${was - sp.offsetLeft}px)` }, { transform: 'none' }], { duration: 640, easing: 'cubic-bezier(.5,0,.2,1)' });
  }
}

// p: scroll progress through the page, 0..1
export function updateCalc(p) {
  if (!line) return;
  const k = Math.min(STEPS.length - 1, Math.floor(p * STEPS.length));
  if (k !== cur) { cur = k; show(k); }
}
