// Roda a corrida inteira sem navegador: grid, adversários, batidas, chegada e prêmio.
process.chdir(require('node:path').resolve(__dirname, '..'));
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('Dustline Rally (Copy).html', 'utf8').replace(/\r\n/g, '\n');
const script = source.match(/<script>([\s\S]*?)<\/script>/)[1];
const sim = script.slice(0, script.indexOf('// ==== 50_render.js ===='));
const career = script.slice(script.indexOf('// ==== 65_career.js ===='), script.indexOf('// Tradução da interface.'));

const fake = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4 * 1024 * 1024) : fake(), apply: () => fake(), construct: () => fake(), set: () => true });
const storage = new Map();
const ctx = {
  console, Math, Date, setTimeout, clearTimeout, btoa, atob, performance, document: fake(), window: {}, location: { hash: '' }, navigator: {},
  localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) },
};
vm.createContext(ctx);
vm.runInContext(sim + '\n' + career + '\n;globalThis.api={STAGE_BY_ID,buildWorld,makeRun,makeRace,gpStep,gpStandings,gpCollide,makeCar,botDrive,stepRun,settleRun,Save,GP_SIZES,GP_LEVELS,GP_NOFX,DT};', ctx);
const A = ctx.api;
A.Save.load();

// duas batidas de frente: os carros se afastam e perdem velocidade
{
  const a = A.makeCar('pikku', 0), b = A.makeCar('pikku', 0);
  a.x = 0; a.vx = 80; b.x = 20; b.a = Math.PI; b.vx = -80;
  assert.ok(A.gpCollide(a, b) > 100);
  assert.ok(b.x - a.x > 20 && a.vx < 80 && b.vx > -80);
}

function race(stageId, count, level, skill) {
  const W = A.buildWorld(A.STAGE_BY_ID[stageId]);
  const run = A.makeRun(W, 'pikku', 0, 'gp');
  const r = A.makeRace(W, run, count, level);
  assert.equal(r.rivals.length, count);
  const cars = r.cars;
  for (let i = 0; i < cars.length; i++) for (let k = i + 1; k < cars.length; k++) assert.ok(Math.hypot(cars[i].x - cars[k].x, cars[i].y - cars[k].y) > 14, 'carros sobrepostos no grid');
  const inp = { steer: 0, thr: 0, brk: 0, hb: false };
  assert.equal(A.gpStandings(r, run).find(e => e.you).pos, count + 1, 'o jogador larga em último');
  let n = 0;
  while (run.state !== 'done' && n < 120 * 400) { A.botDrive(run, skill, inp); A.stepRun(run, inp, A.GP_NOFX); A.gpStep(r, run, A.GP_NOFX, A.GP_NOFX); n++; }
  assert.equal(run.state, 'done', stageId + ': o jogador não chegou');
  const resets = r.rivals.reduce((s, v) => s + v.run.resets, 0), arrived = r.rivals.filter(v => v.run.gpPlace).length;
  const out = A.settleRun(run);
  // os que ficaram para trás também precisam conseguir chegar
  while (r.rivals.some(v => v.run.state !== 'done') && n < 120 * 600) { A.stepRun(run, inp, A.GP_NOFX); A.gpStep(r, run, A.GP_NOFX, A.GP_NOFX); n++; }
  assert.ok(r.rivals.every(v => v.run.state === 'done'), stageId + ': adversário preso');
  for (const car of cars) assert.ok(Number.isFinite(car.x) && Number.isFinite(car.y));
  return { out, resets, arrived, hits: run.hits };
}

const circuits = ['gp1', 'gp2', 'gp3', 'gp4', 'gp5', 'gp6'];
const stages = process.argv.includes('--all') ? Object.keys(A.STAGE_BY_ID) : process.argv.includes('--circuits') ? circuits : ['fi1', 'ke2', 'jp3', 'gp3'];
const verbose = process.argv.includes('--verbose');
for (const id of stages) for (const level of [0, 1, 2]) {
  const before = A.Save.d.credits, bestBefore = JSON.stringify(A.Save.d.best);
  const { out, resets, hits } = race(id, A.GP_SIZES[level], level, 0.9);
  assert.equal(out.race, true);
  assert.equal(out.field, A.GP_SIZES[level] + 1);
  assert.equal(out.board.length, out.field);
  assert.ok(out.credits > 0 && A.Save.d.credits === before + out.credits);
  assert.equal(JSON.stringify(A.Save.d.best), bestBefore, 'a corrida não pode mexer nos recordes');
  assert.ok(out.board.every((r, i) => !i || r.t >= out.board[i - 1].t));
  if (verbose) console.log(id, A.GP_LEVELS[level].name, 'posição', out.pos + '/' + out.field, 'tempo', out.t.toFixed(1), 'vencedor', out.board[0].t.toFixed(1), 'último', out.board.at(-1).t.toFixed(1), 'batidas', hits, 'recolocações', resets);
}
console.log('Corrida: grid, batidas, chegada, prêmios e recordes intactos OK');
