// Indonesia: the whole country on top, Java enlarged below it (copy of build-chile.mjs).
// Usage: node indonesia-build.mjs <admin1.geojson> indonesia.json ../site/countries/indonesia.json
import fs from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(process.cwd() + '/');
const { topology } = req('topojson-server'), { merge, mesh } = req('topojson-client');
const { presimplify, simplify } = req('topojson-simplify');
const [src, defFile, out] = process.argv.slice(2);
const def = JSON.parse(fs.readFileSync(defFile));
const rad = Math.PI / 180, merc = ([lon, lat]) => [lon * rad, -Math.log(Math.tan(Math.PI / 4 + lat * rad / 2))];
const home0 = def.iso;
let feats = JSON.parse(fs.readFileSync(src)).features.filter(f => [def.iso, ...def.neighbours].includes(f.properties.adm0_a3) && f.geometry).map(f => {
  const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)
    .filter(p => p[0].some(([x, y]) => x > 92 && x < 143 && y > -14 && y < 9));
  return { type: 'Feature', properties: { iso: f.properties.adm0_a3, id: f.properties[def.idField] }, geometry: { type: 'MultiPolygon', coordinates: polys } };
}).filter(f => f.geometry.coordinates.length);
// cut a province with a rough lon/lat polygon: inside becomes <into[0]>, the rest <into[1]>
for (const sp of def.splits) {
  const pc = req('polygon-clipping'), i = feats.findIndex(f => f.properties.id === sp.province), f = feats[i];
  const cut = [[...sp.polygon, sp.polygon[0]]];
  feats.splice(i, 1, ...['intersection', 'difference'].map((op, k) => ({ type: 'Feature', properties: { ...f.properties, id: sp.into[k], from: sp.province },
    geometry: { type: 'MultiPolygon', coordinates: pc[op](f.geometry.coordinates, cut).map(p => p.map(r => r.reverse())) } })));
}
let topo = presimplify(topology({ a: { type: 'FeatureCollection', features: feats } }, 1e5));
topo = simplify(topo, def.detail);
const gs = topo.objects.a.geometries, home = gs.filter(g => g.properties.iso === def.iso), rest = gs.filter(g => g.properties.iso !== def.iso);
// panels are stacked: each is a lon/lat box drawn over the full width
const W = 1600, GAP = 24;
let y = 0;
const panels = def.panels.map(([w, so, e, n]) => {
  const [x0, y0] = merc([w, n]), [x1, y1] = merc([e, so]), k = W / (x1 - x0), h = Math.round((y1 - y0) * k);
  const p = { k, tx: -x0 * k, ty: y - y0 * k, rect: [0, y, W, y + h] };
  y += h + GAP;
  return p;
});
const H = y - GAP;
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
    const inside = c[0] >= p.rect[0] && c[0] <= p.rect[2] && c[1] >= p.rect[1] && c[1] <= p.rect[3];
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
  for (const q of m.questions ?? []) for (const z of q.zones) if (!m.zones.some(y => y.id === z)) throw Error(`${q.id}: unknown zone ${z}`);
  return { ...m, zones: m.zones.map(z => {
    const g = merge(topo, home.filter(x => z.provinces.includes(x.properties.id)));
    const at = z.labelAt, zoom = panels[1], inZoom = project(zoom, at);
    const p = inZoom[0] > 0 && inZoom[0] < W && inZoom[1] > zoom.rect[1] && inZoom[1] < zoom.rect[3] && ['1', '4', '5', '6'].includes(z.id) ? zoom : panels[0];
    return { id: z.id, cue: z.cue, names: [z.name], at: project(p, at).map(Math.round), d: panels.map(p => d(rings(p, g))).join('') };
  }) };
});
// outline of the enlarged area on the overview
const [bw, bs, be, bn] = def.panels[1], box = d([[[bw, bn], [be, bn], [be, bs], [bw, bs]].map(c => project(panels[0], c))]);
const around = merge(topo, rest), borders = mesh(topo, topo.objects.a, (a, b) => a !== b && a.properties.iso !== b.properties.iso && a.properties.iso !== def.iso && b.properties.iso !== def.iso);
const inner = mesh(topo, topo.objects.a, (a, b) => a !== b && a.properties.iso === def.iso && b.properties.iso === def.iso);
const o = { id: def.id, name: def.name, tips: def.tips, w: W, h: H, view: [0, 0, W, H], panels: panels.map(({ k, tx, ty, rect }) => ({ k, tx, ty, rect })),
  bg: { styles: [{ id: 'relief', name: 'Reliëf', src: 'indonesia.jpg' }, { id: 'flat', name: 'Google-stijl', src: 'indonesia-flat.jpg' }], x: 0, y: 0, w: W, h: H },
  around: panels.map(p => d(rings(p, around))).join(''),
  aroundLines: panels.map(p => lines(p, borders) + `M${p.rect[0]},${p.rect[1]}H${p.rect[2]}V${p.rect[3]}H${p.rect[0]}Z`).join('') + box,
  provinces: panels.map(p => lines(p, inner)).join(''), metas };
fs.writeFileSync(out, JSON.stringify(o));
console.log(out, W, H, fs.statSync(out).size, 'bytes');
