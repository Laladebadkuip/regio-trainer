// Plays one full round per meta in Chrome with real mouse clicks. Usage (from the work folder): node <tools>/play.mjs <country>
// Works on a copy with only this country listed, so it needs no change to countries/index.json.
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const pp = (await import(createRequire(process.cwd() + '/').resolve('puppeteer-core'))).default;
const C = process.argv[2], site = path.resolve(import.meta.dirname, '../site'), dir = fs.mkdtempSync('/tmp/play-'), port = 8200 + Math.floor(Math.random() * 700);
fs.cpSync(site, dir, { recursive: true }); fs.writeFileSync(dir + '/countries/index.json', JSON.stringify([{ id: C, name: C }]));
const D = JSON.parse(fs.readFileSync(`${dir}/countries/${C}.json`)); let bad = 0; const fail = t => { bad++; console.log('PROBLEEM', t) };
// one answer is one area, cut up only where another answer overlaps it
for (const m of D.metas) { const seen = {}; for (const z of m.zones) { const by = (m.questions ?? []).filter(q => q.zones.includes(z.id) || q.light?.includes(z.id)).map(q => q.id).join(' + '); if (by && seen[by]) fail(`${m.id}: ${seen[by]} and ${z.id} should be one area (${by})`); seen[by] = z.id } }
for (const m of D.metas) for (const q of m.questions ?? []) { if (q.zones.length + (q.light?.length ?? 0) > 3) fail(`${q.id}: more than 3 areas`); if (!q.name) fail(`${q.id}: no name`); if (!q.cue && !q.images?.length) fail(`${q.id}: no picture and no cue`);
  for (const i of q.images ?? []) if (!fs.existsSync(`${dir}/countries/${i}`)) fail('missing picture ' + i) }
const srv = spawn('node_modules/.bin/http-server', [dir, '-p', port, '-s', '-c-1'], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1500));
const b = await pp.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try { for (const m of D.metas) {
  const c = await b.createBrowserContext(), g = await c.newPage(); await g.setViewport({ width: 1280, height: 800 }); g.on('pageerror', e => fail(e.message));
  await g.evaluateOnNewDocument((c, m) => { localStorage['rt-picked'] ??= JSON.stringify({ [c]: [m] }) }, C, m.id);
  await g.goto(`http://localhost:${port}/`); await g.waitForSelector('.z', { timeout: 8000 }); await g.screenshot({ path: `${C}-${m.id}-home.png` });
  const qs = m.questions ?? m.zones.filter(z => z.cue).map(z => ({ id: z.id, zones: [z.id] }));
  const hit = async id => { const z = m.zones.find(z => z.id === id), pt = await g.evaluate(([x, y]) => { const q = new DOMPoint(x, y).matrixTransform(document.querySelector('svg').getScreenCTM()); return [q.x, q.y] }, z.at);
    await g.mouse.move(...pt); if (await g.evaluate(([x, y]) => document.elementFromPoint(x, y)?.dataset?.z, pt) !== id) fail(`${m.id}: label point of ${id} is outside its zone; set labelAt`);
    await g.evaluate(id => [...document.querySelectorAll('.z')].find(e => e.dataset.z === id).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })), id) };
  await g.click('#start'); const now = () => g.evaluate(() => document.getElementById('stop').textContent === 'Stoppen' ? Object.entries(localStorage).filter(([k]) => k.startsWith('rt-round:')).map(([, v]) => JSON.parse(v)?.q[0]?.[1])[0] : null);
  let n = 0, id; while ((id = await now()) && n++ < qs.length + 3) { const q = qs.find(q => q.id === id);
    if (n === 1) { const w = m.zones.find(z => !q.zones.includes(z.id) && !q.also?.includes(z.id)); if (!w) fail(`${q.id}: no wrong area possible`); else await hit(w.id); await g.screenshot({ path: `${C}-${m.id}-fout.png` }) }
    for (const z of q.zones) await hit(z);
    if (n > 1) { for (const z of q.light ?? []) await hit(z) } }
  const end = await g.evaluate(() => document.getElementById('cue').textContent), want = `${qs.length - 1}/${qs.length}`;
  if (end !== want) fail(`${m.id}: round ended with ${end}, expected ${want}`); else console.log('ok', m.id, end, `${m.zones.length} zones`); await c.close() } }
finally { await b.close(); srv.kill(); fs.rmSync(dir, { recursive: true }) }
console.log(bad ? `${bad} problems` : 'all good', `screenshots: ${process.cwd()}/${C}-*.png`); process.exit(bad ? 1 : 0);
