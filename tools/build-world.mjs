// Makes site/countries/world.json: the world map with every country of index.json as something to click.
// Usage, in the work folder: node build-world.mjs [admin1.geojson]. Run it again when a country is added.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(process.cwd() + '/');
const { topology } = req('topojson-server'), { merge, mesh } = req('topojson-client');
const { presimplify, simplify } = req('topojson-simplify');
const { geoTransform, geoPath } = req('d3-geo');
const T = new URL('.', import.meta.url).pathname, O = T + '../site/countries/';
const list = JSON.parse(fs.readFileSync(O + 'index.json')), home = {};
for (const { id } of list) for (const iso of [].concat(JSON.parse(fs.readFileSync(`${T}${id}.json`)).iso)) home[iso] = id;
// the map runs from 169 W to 191 E, so Russia stays in one piece
const over = c => { const mean = c[0].reduce((a, p) => a + p[0], 0) / c[0].length; return mean < -169 ? c.map(r => r.map(([x, y]) => [x + 360, y])) : c };
const feats = JSON.parse(fs.readFileSync(process.argv[2] ?? 'admin1.geojson')).features.filter(f => f.geometry && f.properties.adm0_a3 !== 'ATA').flatMap(f => {
  const p = f.properties, iso = p.adm0_a3 === 'RUS' && p.iso_3166_2?.startsWith('UA-') ? 'UKR' : p.adm0_a3;
  return (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(c => {
    const [x] = c[0][0], far = ['FRA', 'NLD'].includes(iso) && (x < -25 || x > 40); // French Guiana is not where you learn France
    return { type: 'Feature', properties: { iso: far ? iso + '-far' : iso }, geometry: { type: 'Polygon', coordinates: over(c) } } });
});
const topo = simplify(presimplify(topology({ a: { type: 'FeatureCollection', features: feats } }, 1e6)), 0.005), gs = topo.objects.a.geometries;
// flat Mercator without d3's globe maths, which fills the sea when a tiny island collapses while simplifying
const W = 1000, k = W / 2 / Math.PI, my = lat => -k * Math.log(Math.tan(Math.PI / 4 + Math.max(-85, Math.min(85, lat)) * Math.PI / 360)), top = my(83.7), h = my(-56.5) - top;
const proj = ([x, y]) => [(x + 169) / 360 * W, my(y) - top], path = geoPath(geoTransform({ point(x, y) { this.stream.point(...proj([x, y])) } })).digits(2);
// the spot in a polygon that is farthest from its edges, for the name
const middle = (rings, [[a, b], [c, d]]) => { let best = [0]; const N = 48, seg = rings.flatMap(r => r.slice(1).map((q, i) => [...r[i], ...q]));
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) { const x = a + (c - a) * i / N, y = b + (d - b) * j / N; let inside = false, near = 1e9;
    for (const [u, v, s, t] of seg) { if (v > y !== t > y && x < (s - u) * (y - v) / (t - v) + u) inside = !inside; const l = (s - u) ** 2 + (t - v) ** 2, m = l ? Math.max(0, Math.min(1, ((x - u) * (s - u) + (y - v) * (t - v)) / l)) : 0; near = Math.min(near, (x - u - m * (s - u)) ** 2 + (y - v - m * (t - v)) ** 2) }
    if (inside && near > best[0]) best = [near, x, y] }
  return best.slice(1) };
// specks smaller than a pixel at the closest zoom
const ring = r => { const p = r.slice(1).replace('Z', '').split('L').map(x => x.split(',').map(Number)); return Math.abs(p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y }, 0)) / 2 };
const tidy = (d, min) => { const r = d.match(/M[^M]+/g) ?? [], keep = r.filter(x => ring(x) >= min); return (keep.length ? keep : r).join('') };
const countries = list.map(({ id }) => {
  const g = merge(topo, gs.filter(g => home[g.properties.iso] === id)); if (!g.coordinates.length) throw Error('no shape for ' + id);
  const big = g.coordinates.map(c => ({ type: 'Polygon', coordinates: c })).sort((a, b) => path.area(b) - path.area(a))[0], [[a, b], [c, d]] = path.bounds(big), r = n => +n.toFixed(2);
  // the frame of the whole country, without specks far away
  const main = path.bounds({ type: 'MultiPolygon', coordinates: g.coordinates.filter(c => path.area({ type: 'Polygon', coordinates: c }) > path.area(big) / 100) });
  // the exact part of the world its own map shows [middle x, middle y, width, height]. Chile and Indonesia are cut up on their own map: there the whole country
  const m = JSON.parse(fs.readFileSync(`${O}${id}.json`)), p = m.proj, f = p && k / p.k, [vx, vy, vw, vh] = m.view, fw = main[1][0] - main[0][0], fh = main[1][1] - main[0][1];
  const frame = p ? [W / 2 + k * ((vx + vw / 2 - p.tx) / p.k + ((p.lon0 || 0) - 11) * Math.PI / 180), -top + (vy + vh / 2 - p.ty) * f, vw * f, vh * f] : [main[0][0] + fw / 2, main[0][1] + fh / 2, fw * 1.12, fh * 1.12];
  return { id, frame: frame.map(n => +n.toFixed(3)), at: middle(big.coordinates.map(q => q.map(proj)), path.bounds(big)).map(r), box: [a, b, c - a, d - b].map(r), d: tidy(path(g), .03) };
});
const rest = gs.filter(g => !(g.properties.iso in home));
fs.writeFileSync(O + 'world.json', JSON.stringify({ w: W, h: Math.round(h), proj: { k, tx: W / 2, ty: -top, lon0: 11 }, countries, coast: tidy(path(merge(topo, gs)), .03), around: tidy(path(merge(topo, rest)), .03), lines: path(mesh(topo, { type: 'GeometryCollection', geometries: rest }, (a, b) => a !== b && a.properties.iso !== b.properties.iso)) }));
console.log(countries.length, 'countries', fs.statSync(O + 'world.json').size, 'bytes', W, Math.round(h));
