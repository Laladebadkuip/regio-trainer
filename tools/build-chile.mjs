// Chile is too long for one map, so it is cut into north, middle and south, drawn side by side, each at its own scale.
// Usage: node build-chile.mjs <admin1.geojson> chile.json ../site/countries/chile.json
import fs from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(process.cwd() + '/');
const { topology } = req('topojson-server'), { merge, mesh } = req('topojson-client');
const { presimplify, simplify } = req('topojson-simplify');
const [src, defFile, out] = process.argv.slice(2);
const def = JSON.parse(fs.readFileSync(defFile));
const rad = Math.PI / 180, merc = ([lon, lat]) => [lon * rad, -Math.log(Math.tan(Math.PI / 4 + lat * rad / 2))];
const feats = JSON.parse(fs.readFileSync(src)).features.filter(f => [def.iso, ...def.neighbours].includes(f.properties.adm0_a3)).map(f => {
  const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)
    .filter(p => p[0].some(([x, y]) => x > -77 && x < -55 && y > -57 && y < -5)); // drops Easter Island and other far islands
  return { type: 'Feature', properties: { iso: f.properties.adm0_a3, id: f.properties[def.idField] }, geometry: { type: 'MultiPolygon', coordinates: polys } };
}).filter(f => f.geometry.coordinates.length);
let topo = presimplify(topology({ a: { type: 'FeatureCollection', features: feats } }, 1e5));
topo = simplify(topo, def.detail);
const gs = topo.objects.a.geometries, home = gs.filter(g => g.properties.iso === def.iso), rest = gs.filter(g => g.properties.iso !== def.iso);
const H = 1000, PAD = 30, GAP = 24, MARGIN = 45;
let x = 0;
const panels = def.panels.map(ids => {
  ids = ids.map(i => 'CL-' + i);
  const pts = merge(topo, home.filter(g => ids.includes(g.properties.id))).coordinates.flat(2).map(merc);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(...xs) - x0, dy = Math.max(...ys) - y0;
  const k = (H - 2 * PAD) / dy, w = Math.round(dx * k + 2 * MARGIN);
  const p = { ids, k, tx: x + MARGIN - x0 * k, ty: PAD - y0 * k, rect: [x, 0, x + w, H] };
  x += w + GAP;
  return p;
});
const W = x - GAP;
const project = (p, c) => { const m = merc(c); return [p.tx + m[0] * p.k, p.ty + m[1] * p.k]; };
// Sutherland-Hodgman clip of a ring against a panel rectangle
function clip(ring, [x0, y0, x1, y1]) {
  for (const [a, v, s] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) {
    const res = [];
    ring.forEach((c, i) => {
      const prev = ring[(i + ring.length - 1) % ring.length], inC = (c[a] - v) * s >= 0, inP = (prev[a] - v) * s >= 0;
      if (inC !== inP) { const t = (v - prev[a]) / (c[a] - prev[a]); res.push([prev[0] + t * (c[0] - prev[0]), prev[1] + t * (c[1] - prev[1])]); }
      if (inC) res.push(c);
    });
    ring = res;
  }
  return ring;
}
const f = c => c.map(v => Math.round(v * 10) / 10).join(',');
const area = r => Math.abs(r.reduce((s, c, i) => { const n = r[(i + 1) % r.length]; return s + c[0] * n[1] - n[0] * c[1]; }, 0) / 2);
const rings = (p, geom) => geom.coordinates.flat(1).map(r => clip(r.slice(0, -1).map(c => project(p, c)), p.rect)).filter(r => r.length > 2 && area(r) > .3);
const d = rs => rs.map(r => 'M' + r.map(f).join('L') + 'Z').join('');
const lines = (p, ml) => ml.coordinates.map(l => {
  let s = '', pen = false;
  for (const c of l.map(c => project(p, c))) {
    const inside = c[0] >= p.rect[0] && c[0] <= p.rect[2] && c[1] >= 0 && c[1] <= H;
    if (inside) s += (pen ? 'L' : 'M') + f(c);
    pen = inside;
  }
  return s;
}).join('');
const all = home.map(g => g.properties.id);
const metas = def.metas.map(m => {
  const used = m.zones.flatMap(z => z.provinces);
  const missing = all.filter(i => !used.includes(i));
  if (missing.length || new Set(used).size !== used.length || used.some(u => !all.includes(u))) throw Error(`${m.id}: missing ${missing}, or a duplicate/unknown region`);
  for (const q of m.questions) for (const z of q.zones) if (!m.zones.some(y => y.id === z)) throw Error(`${q.id}: unknown zone ${z}`);
  return { ...m, zones: m.zones.map(z => {
    const p = panels.find(p => p.ids.includes(z.provinces[0]));
    if (!z.provinces.every(i => p.ids.includes(i))) throw Error(`${z.id} spans two panels`);
    const rs = rings(p, merge(topo, home.filter(g => z.provinces.includes(g.properties.id))));
    const big = [...rs].sort((a, b) => area(b) - area(a))[0];
    let a = 0, cx = 0, cy = 0;
    big.forEach((c, i) => { const n = big[(i + 1) % big.length], k = c[0] * n[1] - n[0] * c[1]; a += k; cx += (c[0] + n[0]) * k; cy += (c[1] + n[1]) * k; });
    const at = z.labelAt ? project(p, z.labelAt) : [cx / (3 * a), cy / (3 * a)];
    return { id: z.id, cue: z.cue, names: [m.questions.filter(q => q.zones.includes(z.id)).map(q => q.name).join(', ')], at: at.map(Math.round), d: d(rs) };
  }) };
});
const around = merge(topo, rest), borders = mesh(topo, topo.objects.a, (a, b) => a !== b && a.properties.iso !== b.properties.iso && a.properties.iso !== def.iso && b.properties.iso !== def.iso);
const inner = mesh(topo, topo.objects.a, (a, b) => a !== b && a.properties.iso === def.iso && b.properties.iso === def.iso);
const o = { id: def.id, name: def.name, tips: def.tips, w: W, h: H, view: [0, 0, W, H], panels: panels.map(({ k, tx, ty, rect }) => ({ k, tx, ty, rect })),
  bg: { styles: [{ id: 'relief', name: 'Reliëf', src: 'chile.jpg' }, { id: 'flat', name: 'Google-stijl', src: 'chile-flat.jpg' }], x: 0, y: 0, w: W, h: H },
  around: panels.map(p => d(rings(p, around))).join(''),
  aroundLines: panels.map(p => lines(p, borders) + `M${p.rect[0]},0H${p.rect[2]}V${H}H${p.rect[0]}Z`).join(''),
  provinces: panels.map(p => lines(p, inner)).join(''), metas };
fs.writeFileSync(out, JSON.stringify(o));
console.log(out, W, H, fs.statSync(out).size, 'bytes');
