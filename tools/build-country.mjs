// Merges free Natural Earth provinces into quiz zones. No border tracing.
// Usage: node build-country.mjs <admin1.geojson> <definition.json> <out.json>
import fs from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(process.cwd() + '/');
const { topology } = req('topojson-server'), { merge, mesh, feature } = req('topojson-client');
const { presimplify, simplify } = req('topojson-simplify');
const { geoMercator, geoPath } = req('d3-geo');
const [src, defFile, out] = process.argv.slice(2);
const def = JSON.parse(fs.readFileSync(defFile));
const W = 1000, H = 1000;
// iso can be a list, for one map of two territories: they all count as home
const isos = [].concat(def.iso), around = def.neighbours ?? []; def.iso = 'HOME';
const feats = JSON.parse(fs.readFileSync(src)).features;
// Natural Earth files Crimea under Russia, while its ids (UA-43, UA-40) and the UN say Ukraine
for (const { properties: p } of feats) if (p.adm0_a3 === 'RUS' && p.iso_3166_2?.startsWith('UA-')) p.adm0_a3 = 'UKR';
const all = feats.filter(f => [...isos, ...around].includes(f.properties.adm0_a3) && f.geometry);
// Drop far-off islands and overseas parts outside the frame
const [w, s, e, n] = def.bounds;
// bounds past 180 (Russia: east = 191) continue over the date line, and the map is centred there
const lon0 = e > 180 ? (w + e) / 2 : 0, over = ([x, y]) => [x < e - 360 ? x + 360 : x, y];
const clipped = all.map(f => {
  const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => e > 180 ? p.map(r => r.map(over)) : p)
    .filter(p => p[0].some(([x, y]) => x > w && x < e && y > s && y < n));
  return { type: 'Feature', properties: { iso: isos.includes(f.properties.adm0_a3) ? 'HOME' : f.properties.adm0_a3, id: f.properties[def.idField ?? 'postal'], name: f.properties.name }, geometry: { type: 'MultiPolygon', coordinates: polys } };
}).filter(f => f.geometry.coordinates.length);
// "drop": remove islands whose first point is in a [w,s,e,n] box. "move": shift a province closer, so far islands don't shrink the map
for (const f of clipped) if (f.properties.iso === def.iso) {
  f.geometry.coordinates = f.geometry.coordinates.filter(p => !(def.drop ?? []).some(([a, b, c, d]) => p[0][0][0] > a && p[0][0][0] < c && p[0][0][1] > b && p[0][0][1] < d));
  for (const mv of def.move ?? []) if (mv.province === f.properties.id) f.geometry.coordinates = f.geometry.coordinates.map(p => p.map(r => r.map(([x, y]) => [x + mv.by[0], y + mv.by[1]])));
}
// "splits": cut a province with a rough lon/lat polygon: inside becomes <into[0]>, the rest <into[1]>
for (const sp of def.splits ?? []) {
  const pc = req('polygon-clipping'), i = clipped.findIndex(f => f.properties.iso === def.iso && f.properties.id === sp.province);
  if (i < 0) throw Error('split: unknown province ' + sp.province);
  const f = clipped[i], cut = [[...sp.polygon, sp.polygon[0]]];
  clipped.splice(i, 1, ...['intersection', 'difference'].map((op, k) => {
    // d3 reads rings clockwise, polygon-clipping returns them counterclockwise
    const coordinates = pc[op](f.geometry.coordinates, cut).map(p => p.map(r => r.reverse()));
    if (!coordinates.length) throw Error(`split of ${sp.province}: the ${op} is empty`);
    return { type: 'Feature', properties: { ...f.properties, id: sp.into[k], from: f.properties.from ?? sp.province }, geometry: { type: 'MultiPolygon', coordinates } };
  }));
}
let topo = presimplify(topology({ a: { type: 'FeatureCollection', features: clipped } }, 1e5));
topo = simplify(topo, def.detail ?? 0.01);
const gs = topo.objects.a.geometries, home = gs.filter(g => g.properties.iso === def.iso);
const land = merge(topo, home);
const proj = geoMercator().rotate([-lon0, 0]).fitExtent([[40, 40], [W - 40, H - 40]], land);
const path = geoPath(proj).digits(1);
const names = Object.fromEntries(home.map(g => [g.properties.id, g.properties.name]));
// drops specks (under 2 square units) that splits and simplifying leave behind
const tidy = d => { const rings = d.match(/M[^M]+/g).map(r => { const p = r.slice(1).replace('Z', '').split('L').map(x => x.split(',').map(Number));
  return [r, Math.abs(p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y }, 0)) / 2] });
  const keep = rings.filter(r => r[1] >= 2); return (keep.length ? keep : rings).map(r => r[0]).join('') };
// "DE2*" means every province whose id starts with DE2; an exact id or a longer prefix elsewhere in the meta wins
const expand = m => { const pats = m.zones.flatMap((z, n) => z.provinces.map(p => [p, n])), got = m.zones.map(() => []);
  if (!pats.some(p => p[0].endsWith('*'))) return m;
  for (const id of Object.keys(names)) { const hit = pats.filter(([p]) => p === id || p.endsWith('*') && id.startsWith(p.slice(0, -1))).sort((a, b) => (b[0] === id) - (a[0] === id) || b[0].length - a[0].length)[0]; if (hit) got[hit[1]].push(id) }
  for (const [p] of pats) if (!p.endsWith('*') && !(p in names)) throw Error(`${m.id}: unknown province ${p}`);
  return { ...m, zones: m.zones.map((z, n) => ({ ...z, provinces: got[n] })) } };
const metas = def.metas.map(expand).map(m => {
  const used = m.zones.flatMap(z => z.provinces);
  const missing = home.map(g => g.properties.id).filter(i => names[i] && !used.includes(i)); // Natural Earth has a few unnamed islets
  if (missing.length || new Set(used).size !== used.length || used.some(u => !(u in names))) throw Error(`${m.id}: missing ${missing}, or a duplicate/unknown province`);
  // Lala's rule: an answer is one area and takes one click. It is only cut up where another answer of the same meta overlaps it
  const covers = {}; for (const z of m.zones) { const by = (m.questions ?? []).flatMap(q => [q.zones.includes(z.id) && q.id, q.light?.includes(z.id) && q.id + ' (light)']).filter(Boolean).sort().join(' + '); if (by) (covers[by] ??= []).push(z.id); }
  for (const [by, ids] of Object.entries(covers)) if (ids.length > 1) throw Error(`${m.id}: merge ${ids.join(' and ')} into one zone, nothing else overlaps there (${by})`);
  for (const q of m.questions ?? []) {
    for (const z of [...q.zones, ...q.light ?? [], ...q.also ?? []]) if (!m.zones.some(x => x.id === z)) throw Error(`${q.id}: unknown zone ${z}`);
    const twice = [...q.zones, ...q.light ?? [], ...q.also ?? []]; if (new Set(twice).size < twice.length) throw Error(`${q.id}: a zone is listed twice`);
    if (q.zones.length + (q.light?.length ?? 0) > 3) throw Error(`${q.id}: more than 3 areas to click`);
  }
  return { ...m, zones: m.zones.map(z => {
    const g = merge(topo, home.filter(x => z.provinces.includes(x.properties.id)));
    const big = g.coordinates.map(c => ({ type: 'Polygon', coordinates: c })).sort((a, b) => path.area(b) - path.area(a))[0];
    const at = z.labelAt ? proj(z.labelAt) : path.centroid(big);
    return { id: z.id, cue: z.cue, names: z.name ? [z.name] : z.provinces.map(p => names[p]).filter(Boolean), at: at.map(Math.round), d: tidy(path(g)) };
  }) };
});
const o = { id: def.id, name: def.name, tips: def.tips, w: W, h: H, view: (([[a, b], [c, d]]) => [a - 40, b - 40, c - a + 80, d - b + 80].map(Math.round))(path.bounds(land)), proj: { k: proj.scale(), tx: proj([lon0, 0])[0], ty: proj([lon0, 0])[1], lon0: lon0 || undefined }, bg: { x: -400, y: -100, w: 1800, h: 1200, styles: [{ id: 'relief', name: 'Reliëf', src: def.id + '.jpg' }, { id: 'flat', name: 'Google-stijl', src: def.id + '-flat.jpg' }], ...def.bg }, around: path(merge(topo, gs.filter(g => g.properties.iso !== def.iso))) ?? '',
  aroundLines: path(mesh(topo, topo.objects.a, (a, b) => a !== b && a.properties.iso !== b.properties.iso && a.properties.iso !== def.iso && b.properties.iso !== def.iso)) ?? '',
  provinces: def.hideProvinces ? '' : path(mesh(topo, topo.objects.a, (a, b) => a !== b && a.properties.iso === def.iso && b.properties.iso === def.iso && (a.properties.from ?? a.properties.id) !== (b.properties.from ?? b.properties.id))) ?? '', metas };
fs.writeFileSync(out, JSON.stringify(o));
console.log(out, fs.statSync(out).size, 'bytes');
