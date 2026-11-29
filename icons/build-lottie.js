// Convert a (simple) Lordicon Lottie JSON into a self-contained animated SVG using SMIL.
// Supports: shape layers inside one precomp, groups with animated/static paths ("sh"),
// stroke ("st") with Lordicon class names, group transforms with position only.
// Usage: node build-lottie.js input.json output.svg [restSeconds] [skipLayers]
//   skipLayers: comma-separated layer names to leave out, e.g. "Floor"
const fs = require('fs');
const [, , inFile, outFile, restArg, skipArg] = process.argv;
const skip = new Set((skipArg || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
const L = JSON.parse(fs.readFileSync(inFile, 'utf8'));
const fr = L.fr;
const rest = Number(restArg ?? 1);                 // pause after each play, like Lordicon's "wait 1000"

const comp = L.assets.find(a => a.layers)?.layers ?? L.layers;
const playFrames = Math.max(...comp.flatMap(l => l.shapes ?? []).flatMap(function walk(s) {
  if (s.ty === 'gr') return s.it.flatMap(walk);
  if (s.ty === 'sh' && s.ks.a) return [s.ks.k[s.ks.k.length - 1].t];
  return [0];
}));
const T = playFrames / fr + rest;                  // loop length in seconds

const val = (p) => (p.a ? p.k[0].s : p.k);         // static value (or first keyframe)
const f2 = (n) => +n.toFixed(2);

// Lottie bezier shape → SVG path d, offset by (dx, dy)
function shapeD(sh, dx, dy) {
  const { v, i, o, c } = sh;
  const P = (k) => `${f2(v[k][0] + dx)},${f2(v[k][1] + dy)}`;
  const seg = (a, b) => `C${f2(v[a][0] + o[a][0] + dx)},${f2(v[a][1] + o[a][1] + dy)} ${f2(v[b][0] + i[b][0] + dx)},${f2(v[b][1] + i[b][1] + dy)} ${P(b)}`;
  let d = `M${P(0)}`;
  for (let k = 1; k < v.length; k++) d += ' ' + seg(k - 1, k);
  if (c) d += ' ' + seg(v.length - 1, 0) + 'z';
  return d;
}

const out = [];
for (const layer of [...comp].reverse()) {         // Lottie: first layer is on top → draw last
  if (layer.ty !== 4 || skip.has(layer.nm.toLowerCase())) continue;
  const lp = val(layer.ks.p), la = val(layer.ks.a);
  const ldx = lp[0] - la[0], ldy = lp[1] - la[1];
  for (const g of [...layer.shapes].reverse()) {
    if (g.ty !== 'gr') continue;
    const st = g.it.find(x => x.ty === 'st');
    const tr = g.it.find(x => x.ty === 'tr');
    const gp = val(tr.p), ga = val(tr.a);
    const dx = ldx + gp[0] - ga[0], dy = ldy + gp[1] - ga[1];
    const cls = (st?.cl || 'primary');
    for (const s of g.it.filter(x => x.ty === 'sh')) {
      const name = `${layer.nm} / ${g.nm} / ${s.nm}`;
      if (!s.ks.a) { out.push({ cls, name, d: shapeD(s.ks.k, dx, dy) }); continue; }
      const kfs = s.ks.k;
      const values = kfs.map(kf => shapeD(kf.s[0], dx, dy));
      const times = kfs.map(kf => kf.t / fr / T);
      const splines = kfs.slice(0, -1).map(kf => `${f2(kf.o.x)} ${f2(kf.o.y)} ${f2(kf.i.x)} ${f2(kf.i.y)}`);
      // hold the last pose during the rest period
      if (times[times.length - 1] < 1) { values.push(values[values.length - 1]); times.push(1); splines.push('0 0 1 1'); }
      out.push({ cls, name, d: values[0],
        anim: `<animate attributeName="d" dur="${f2(T)}s" repeatCount="indefinite" calcMode="spline" keyTimes="${times.map(t => +t.toFixed(4)).join(';')}" keySplines="${splines.join(';')}" values="${values.join(';')}"/>` });
    }
  }
}

const sw = val(comp.flatMap(l => l.shapes ?? []).flatMap(function walk(s) { return s.ty === 'gr' ? s.it.flatMap(walk) : [s]; }).find(s => s.ty === 'st').w);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.w} ${L.h}" width="${L.w}" height="${L.h}" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="${sw}">
  <!-- Converted from Lottie "${L.nm}" (${playFrames} frames @ ${fr}fps) + ${rest}s rest = ${f2(T)}s loop. -->
${out.map(p => `  <path class="${p.cls}" stroke="currentColor" d="${p.d}"><!-- ${p.name} -->${p.anim ? `\n    ${p.anim}\n  ` : ''}</path>`).join('\n')}
</svg>
`;
fs.writeFileSync(outFile, svg);
console.log(`ok: ${out.length} paths, ${out.filter(p => p.anim).length} animated, loop ${f2(T)}s, ${svg.length} bytes`);
