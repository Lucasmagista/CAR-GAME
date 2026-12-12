process.chdir(require('node:path').resolve(__dirname, '..'));
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('Dustline Rally (Copy).html', 'utf8');

const storage = new Map();
const localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key)
};
const ctx = { localStorage, RIVALS:[], STAGES:[], EXTRA_STAGES:[], COUNTRIES:[], CARS:[], CAR_BY_ID:{pikku:{}},
  clamp:(v,lo,hi)=>Math.max(lo,Math.min(hi,v)), Date, setTimeout, clearTimeout };
const begin = source.indexOf('const SAVE_KEY = '), end = source.indexOf('function parOf(stage)');
vm.runInNewContext(source.slice(begin,end)+';globalThis.save=Save;globalThis.makeDefault=defaultSave;',ctx);
const valid = ctx.makeDefault(); valid.credits = 123; valid.scoreV = 3;
storage.set('dustline.save.v1', JSON.stringify({v:1}));
storage.set('dustline.save.backup.v1', JSON.stringify(valid));
ctx.save.load();
assert.equal(ctx.save.d.credits,123);
assert.equal(ctx.save.recovered,true);
assert.equal(JSON.parse(storage.get('dustline.save.v1')).credits,123);
const newer = ctx.makeDefault(); newer.credits = 456;
storage.set('dustline.save.v1', JSON.stringify(newer));
ctx.save.load();
assert.equal(ctx.save.d.credits,456);
assert.equal(ctx.save.recovered,false);
assert.equal(ctx.save.merge({v:1,credits:999,owned:[],car:'pikku',best:{}}),false);
assert.equal(ctx.save.d.credits,456);

let banked = 0;
const runs = { Save:{d:{best:{fi1:{t:54.2}}}}, bankRun:run=>{banked++;return {t:run.finishT};} };
const a = source.indexOf('function settleRun(run) {'), b = source.indexOf('// Tradução da interface.',a);
vm.runInNewContext(source.slice(a,b)+';globalThis.settle=settleRun;',runs);
const practice = {mode:'practice',finishT:56.7,penalty:3,hits:2,resets:1,W:{stage:{id:'fi1'}}};
const result = runs.settle(practice);
assert.equal(result.practice,true);
assert.equal(result.best,54.2);
assert.equal(banked,0);
assert.equal(runs.settle({...practice,mode:'race'}).t,56.7);
assert.equal(banked,1);
console.log('Save fallback and practice isolation OK');
