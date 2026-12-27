// Checks every shipped model and texture against the engine's expectations. Exit code 1 on any error.
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const ROOT = 'public/', errors = [], warnings = [], rows = [], json = (p) => JSON.parse(readFileSync(ROOT + p, 'utf8'));
const err = (f, m) => errors.push(`${f}: ${m}`), warn = (f, m) => warnings.push(`${f}: ${m}`);
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const vehicles = json('models/vehicles/vehicles.json'), people = json('models/characters/characters.json'), props = json('models/props/props.json');

async function model(path, o = {}) {
  let doc; try { doc = await io.read(ROOT + path); } catch (e) { err(path, `cannot be read: ${e.message}`); return null; }
  const r = doc.getRoot(); let tris = 0, prims = 0;
  for (const m of r.listMeshes()) for (const p of m.listPrimitives()) {
    prims++; const pos = p.getAttribute('POSITION'), idx = p.getIndices(); if (!pos || !p.getAttribute('NORMAL')) { err(path, `${m.getName()}: missing positions or normals`); continue; }
    tris += (idx ? idx.getCount() : pos.getCount()) / 3; if (!p.getMaterial()) err(path, `${m.getName()}: no material`);
    const lo = pos.getMin([]), hi = pos.getMax([]); if (![...lo, ...hi].every(Number.isFinite)) err(path, `${m.getName()}: non-finite vertices`);
    if (idx) { const a = idx.getArray(); let max = 0; for (const v of a) if (v > max) max = v; if (max >= pos.getCount()) err(path, `${m.getName()}: index out of range`); }
  }
  for (const t of r.listTextures()) { const s = t.getSize(); if (!s) err(path, `texture ${t.getName()} unreadable`); else if (Math.max(...s) > 2048) warn(path, `texture ${t.getName()} is ${s.join('×')}`); }
  const b = getBounds(r.listScenes()[0]), size = b.max.map((v, i) => v - b.min[i]);
  if (o.maxTris && tris > o.maxTris) warn(path, `${Math.round(tris)} triangles (budget ${o.maxTris})`);
  rows.push({ path, tris: Math.round(tris), prims, kb: Math.round(statSync(ROOT + path).size / 1024), size: size.map((v) => +v.toFixed(2)).join(' × ') }); return { r, tris, size, b };
}
for (const [id, v] of Object.entries(vehicles)) {
  const m = await model(`models/vehicles/${id}.glb`, { maxTris: v.hero ? 80000 : 18000 }); if (!m) continue;
  const names = m.r.listNodes().map((n) => n.getName()); for (const w of ['FL', 'FR', 'RL', 'RR']) if (!names.some((n) => n.toLowerCase() === `wheel_${w}`.toLowerCase())) err(id, `wheel node ${w} missing (has: ${names.slice(0, 9).join(', ')})`);
  if (Math.abs(m.size[2] - v.length) > 0.25) err(id, `length ${m.size[2].toFixed(2)} but vehicles.json says ${v.length}`); if (Math.abs(m.b.min[1]) > 0.06) err(id, `wheels ${m.b.min[1].toFixed(2)} m off the ground`);
  for (const [k, on] of [['lod1', v.lod1], ['mid', v.mid]]) if (on) await model(`models/vehicles/${id}_${k}.glb`, { maxTris: k === 'lod1' ? 1600 : 12000 });
}
let rig = null;
for (const [id, c] of Object.entries(people.characters)) {
  const m = await model(`models/characters/${id}.glb`, { maxTris: 12000 }); if (!m) continue; const skin = m.r.listSkins()[0]; if (!skin) { err(id, 'no skin'); continue; }
  const bones = skin.listJoints().map((j) => j.getName()); rig ??= bones; for (const b of rig) if (!bones.includes(b)) err(id, `bone ${b} missing`); if (c.height < 1.5 || c.height > 2) err(id, `height ${c.height}`);
}
for (const f of ['anim_m', 'anim_f']) { const m = await io.read(`${ROOT}models/characters/${f}.glb`), clips = m.getRoot().listAnimations(); if (!clips.length) err(f, 'no clips'); for (const a of clips) { const bad = a.listChannels().map((c) => c.getTargetNode()?.getName()).find((n) => n && !rig.includes(n) && !/root|armature|hips/i.test(n)); if (bad) err(f, `${a.getName()} animates unknown node ${bad}`); } rows.push({ path: `models/characters/${f}.glb`, tris: 0, prims: 0, kb: Math.round(statSync(`${ROOT}models/characters/${f}.glb`).size / 1024), size: `${clips.length} clips` }); }
for (const f of readdirSync(`${ROOT}models/props`).filter((q) => q.endsWith('.glb'))) await model(`models/props/${f}`, { maxTris: /lod1/.test(f) ? 3000 : 20000 });
for (const id of Object.keys(props)) if (!existsSync(`${ROOT}models/props/${id}.glb`)) err('props.json', `${id}.glb missing`);
const SRC = 'assets-src/textures/'; // sources of the packed city textures, not shipped
for (const id of Object.keys(JSON.parse(readFileSync(SRC + 'textures.json', 'utf8')))) for (const k of ['color', 'normal', 'arm']) if (!existsSync(`${SRC}${id}/${k}.jpg`)) err(id, `${k}.jpg missing`);
const layers = readdirSync(`${ROOT}textures/city`).length; if (layers < 2 || layers % 2) err('textures/city', `${layers} files, expected a colour and a normal image per layer`);
for (const s of Object.keys(json('environments/skies.json'))) for (const x of ['jpg', 'hdr']) if (!existsSync(`${ROOT}environments/${s}.${x}`)) err(s, `${x} missing`);
if (json('credits.json').length < 30) err('credits.json', 'attribution list looks incomplete; see ASSET_CREDITS.md');
if (process.argv.includes('--table')) for (const r of rows) console.log(`| ${r.path.replace('models/', '')} | ${r.tris.toLocaleString('en')} | ${r.prims} | ${r.kb} | ${r.size} |`);
console.log(`${rows.length} models, ${Math.round(rows.reduce((a, r) => a + r.kb, 0) / 1024)} MB, ${errors.length} errors, ${warnings.length} warnings`); for (const w of warnings) console.log('  warn ', w); for (const e of errors) console.error('  ERROR', e); process.exit(errors.length ? 1 : 0);
