// tips.mjs <country>...: copy the texts (tips, note, ask) from tools/<country>.json into the built file, without rebuilding the map
import fs from 'fs';
import path from 'path';
const here = path.dirname(new URL(import.meta.url).pathname);
for (const id of process.argv.slice(2)) {
  const def = JSON.parse(fs.readFileSync(`${here}/${id}.json`)), out = `${here}/../site/countries/${id}.json`, built = JSON.parse(fs.readFileSync(out));
  for (const t of def.tips ?? []) if (typeof t !== 'string') throw Error(`${id}: every tip is a plain string`);
  built.tips = def.tips;
  for (const m of built.metas) { const s = def.metas.find(x => x.id === m.id); if (!s) throw Error(`${id}: meta ${m.id} is not in the definition`); m.note = s.note; m.ask = s.ask; }
  fs.writeFileSync(out, JSON.stringify(built));
  console.log(id, def.tips?.length ?? 0, 'tips');
}
