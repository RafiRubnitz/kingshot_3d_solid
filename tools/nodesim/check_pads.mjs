// tools/check_pads.mjs without a browser: every tower pad must cover 25 m of road at level 1. usage: node tools/nodesim/check_pads.mjs [repo] <mapId>
import { boot } from './boot.mjs';
console.warn = () => {};
const [repo = '.', id] = process.argv.slice(2), g = await boot(repo, { query: '?map=' + id, models: false }), e = g.engine, TS = g.x('TOWER_STATS'), st = g.x('towerStat'), road = e.worldMap.roadSamples, step = e.worldMap.totalLen / road.length;
const rows = e.pads.filter(p => TS[p.type] || p.type === 'barracks').map(p => { const r = TS[p.type] ? st(p.type, 'range', 1) : 18, z = p.z + (TS[p.type] ? 0 : 2.5); return [p.id, Math.round(road.filter(s => Math.hypot(s.x - p.x, s.z - z) <= r).length * step)]; });
const bad = rows.filter(r => r[1] < 25); console.log(id, rows.length, 'pads,', 'min cover', Math.min(...rows.map(r => r[1])) + 'm', bad.length ? 'BAD ' + JSON.stringify(bad) : 'ok'); process.exit(bad.length ? 1 : 0);
