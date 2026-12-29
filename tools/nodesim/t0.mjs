import { boot } from './boot.mjs';
const g = await boot(process.argv[2] || '../..', { query: process.argv[3] || '' });
console.log('errs', g.errs.slice(0, 5), g.errs.length, 'engine', !!g.engine, g.engine && g.engine.selectedMapId, g.x('ModelLibrary').progress());
process.exit(0);
