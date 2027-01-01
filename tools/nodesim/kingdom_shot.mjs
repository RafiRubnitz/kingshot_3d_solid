// Pictures of a kingdom from its sentence, no GPU needed (raster.mjs). Plays the strong bot up to the wanted moment.
// usage: node kingdom_shot.mjs <repo> "<sentence>" <out.png> [wave=0 seconds=0 zoom=1 w=390 h=700 look=king|boss|foe]
import { boot } from './boot.mjs'; import { prepare, play } from './bots.mjs'; import { paint } from './raster.mjs'; import fs from 'fs'; import vm from 'vm';
const [repo, text, out, wave = '0', secs = '0', zoom = '1', w = '390', h = '700', look = 'king'] = process.argv.slice(2); console.warn = () => {};
const box = vm.createContext({ console }); vm.runInContext(fs.readFileSync(repo + '/js/80_kingdom_words.js', 'utf8') + ';globalThis.KW=KW;', box); const m = box.KW.make(text), enc = s => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const g = await boot(repo, { query: `?k=${enc(m.recipe)}${process.env.HP ? '&h=' + Math.round(process.env.HP * 100).toString(36) : ''}&q=low`, width: +w, height: +h }); await prepare(g, 1); const e = g.engine, X = g.x;
let over = 0; const until = () => wave > 0 && (e.waveIndex + 1 > +wave || (e.waveIndex + 1 === +wave && e.waveState === 'active' && (over += 0.05) >= +secs)); if (+wave) play(g, { strategy: 'strong', maxT: 900, onStep: null, until });
else for (let i = 0; i < 30; i++) e.update(0.05);
const alive = e.enemies.filter(x => !x.dead), f = look === 'boss' ? alive.find(x => x.def.isBoss) : look === 'foe' ? alive.sort((a, b) => b.dist - a.dist)[Math.floor(alive.length / 2)] : null, S = e.sceneMgr; if (+zoom !== 1) for (let i = 0; i < 1; i++) { S.camera.zoom = +zoom; }
if (f) for (let i = 0; i < 90; i++) S.updateCamera(0.05, f.x, f.y, f.z, false); else for (let i = 0; i < 90; i++) S.updateCamera(0.05, e.king.x, e.king.y, e.king.z, false);
if (process.env.TOP) { S.camera.position.set(0, +process.env.TOP, +process.env.TOP * 0.55); S.camera.lookAt(0, 0, 4); S.camera.far = 900; } S.render(0.016); S.camera.updateProjectionMatrix(); if (process.env.TOP) { S.scene.fog.near = 300; S.scene.fog.far = 900; }
const px = paint(S.scene, S.camera, +w, +h, { ss: +(process.env.SS || 2) }), c = g.createCanvas(+w, +h), x = c.getContext('2d'), im = x.createImageData(+w, +h); im.data.set(px); x.putImageData(im, 0, 0); fs.writeFileSync(out, c.toBuffer('image/png'));
console.log(JSON.stringify({ name: X('Kingdom').cur.k.name, recipe: m.recipe, hp: X('Kingdom').cur.def.hpMult, wave: e.waveIndex + 1, castle: Math.round(e.castleHp), alive: alive.length, state: e.state, errs: g.errs.slice(0, 3) })); process.exit(0);
