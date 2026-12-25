// Plays one full round per meta in Chrome with real mouse clicks. Usage (from the work folder): node <tools>/play.mjs <country>
// Works on a copy with only this country listed, so it needs no change to countries/index.json.
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const pp = (await import(createRequire(process.cwd() + '/').resolve('puppeteer-core'))).default;
const C = process.argv[2], site = path.resolve(import.meta.dirname, '../site'), dir = fs.mkdtempSync('/tmp/play-'), port = 8200 + Math.floor(Math.random() * 700);
fs.cpSync(site, dir, { recursive: true }); fs.writeFileSync(dir + '/countries/index.json', JSON.stringify([{ id: C, name: C }]));
const D = JSON.parse(fs.readFileSync(`${dir}/countries/${C}.json`)); let bad = 0; const fail = t => { bad++; console.log('PROBLEEM', t) };
// one answer is one area, cut up only where another answer overlaps it
for (const m of D.metas) { const seen = {}; for (const z of m.zones) { const by = (m.questions ?? []).flatMap(q => [q.zones.includes(z.id) && q.id, q.light?.includes(z.id) && q.id + ' (light)']).filter(Boolean).join(' + '); if (by && seen[by]) fail(`${m.id}: ${seen[by]} and ${z.id} should be one area (${by})`); seen[by] = z.id } }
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
  await g.click(D.metas.length > 1 ? '#sel' : '#start'); const now = () => g.evaluate(() => document.getElementById('stop').textContent === 'Stoppen' ? Object.entries(localStorage).filter(([k]) => k.startsWith('rt-round:')).map(([, v]) => JSON.parse(v)?.q[0]?.[1])[0] : null);
  let n = 0, id, missed = 0; while ((id = await now()) && n++ < qs.length + 3) { const q = qs.find(q => q.id === id);
    let wrong = 0; if (!missed) { const w = m.zones.find(z => !q.zones.includes(z.id) && !q.also?.includes(z.id)); if (w) { wrong = missed = 1; await hit(w.id); await g.screenshot({ path: `${C}-${m.id}-fout.png` }) } }
    const edge = () => g.evaluate(() => document.getElementById('map').className.trim());
    if (await edge() !== (q.light ? 'play dark' : 'play')) fail(`${q.id}: outline is "${await edge()}"`);
    if (!wrong && q.light) await g.screenshot({ path: `${C}-${m.id}-donker.png` });
    for (const z of q.zones) await hit(z);
    if (!wrong && q.light) { if (await edge() !== 'play light') fail(`${q.id}: no orange outline`); await g.screenshot({ path: `${C}-${m.id}-licht.png` }); for (const z of q.light) await hit(z) } }
  // the last right answer stays green for a moment, then the end screen comes with a button to start again
  if (!await g.evaluate(() => document.querySelector('.play .z.ok') && document.getElementById('stop').textContent === 'Stoppen')) fail(`${m.id}: no green after the last answer`);
  await g.waitForSelector('#again:not([hidden])', { timeout: 3000 }).catch(() => fail(`${m.id}: no button to start again`));
  if (!missed) fail(`${m.id}: no wrong area possible`);
  const end = await g.evaluate(() => document.getElementById('cue').textContent), want = `${qs.length - 1}/${qs.length}`;
  if (end !== want) fail(`${m.id}: round ended with ${end}, expected ${want}`); else console.log('ok', m.id, end, `${m.zones.length} zones`);
  await g.click('#again'); if (await g.evaluate(() => document.getElementById('left').textContent) !== `Nog ${qs.length} te gaan`) fail(`${m.id}: starting again does not work`); await c.close() } }
finally { await b.close(); srv.kill(); fs.rmSync(dir, { recursive: true }) }
console.log(bad ? `${bad} problems` : 'all good', `screenshots: ${process.cwd()}/${C}-*.png`); process.exit(bad ? 1 : 0);
