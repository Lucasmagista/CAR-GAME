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
vm.runInContext(sim + '\n' + career + '\n;globalThis.api={CHAMP_ORDER,champBoard,variantStage,STAGE_BY_ID,buildWorld,makeRun,makeRace,gpStep,gpStandings,gpCollide,makeCar,botDrive,stepRun,settleRun,Save,GP_SIZES,GP_LEVELS,GP_NOFX,DT};', ctx);
const A = ctx.api;
A.Save.load();

// Resultados controlados, sem alterar o perfil usado pelas simulações abaixo.
{
  const original = JSON.stringify(A.Save.d);
  const {gpPayout,STAGES,startNewSeason} = vm.runInContext('({gpPayout,STAGES,startNewSeason})',ctx);
  for (const level of [0,1,2]) for (const count of A.GP_SIZES) {
    for (let pos=1; pos<=count; pos++) assert.ok(gpPayout(pos,level,count)>gpPayout(pos+1,level,count));
  }
  assert.equal(gpPayout(1,1,5),1150);
  assert.equal(gpPayout(1,2,7),1820);
  assert.ok(startNewSeason());
  const drive = (stage,t,mode='season') => {
    const run = {mode, finishT:t, hits:0, resets:0, airT:0, splitT:[], rec:[], car:{spec:{id:'pikku'}}, W:{stage,track:{length:1000}}};
    const before = A.Save.d.credits, out = A.settleRun(run);
    assert.equal(A.settleRun(run),out);
    assert.equal(A.Save.d.credits-before,out.pay.reduce((sum,p)=>sum+p[1],0));
    return out;
  };
  const receipts=Array.from(STAGES).map(stage=>drive(stage,30));
  assert.deepEqual(receipts.flatMap(o=>Array.from(o.pay)).filter(p=>p[0].startsWith('Temporada')).map(p=>p[1]),[12000]);
  const repeat=drive(STAGES[0],30,'race');
  assert.equal(repeat.credits,950);
  assert.equal(drive(STAGES[0],29,'race').credits,1100);
  const W=A.buildWorld(A.STAGE_BY_ID.gp3);
  function win(elim=false) {
    const run=A.makeRun(W,'pikku',0,'gp');
    A.makeRace(W,run,7,2,elim);
    Object.assign(run,{state:'done',finishT:120,t:120});
    return A.settleRun(run).credits;
  }
  assert.equal(win(),3220);
  assert.equal(win(),2020);
  assert.equal(win(true),2320);
  A.Save.d=JSON.parse(original); A.Save.store();
  console.log('Premiação: pódios, bônus, temporada, repetições e saldo OK');
}

// duas batidas de frente: os carros se afastam e perdem velocidade
{
  const a = A.makeCar('pikku', 0), b = A.makeCar('pikku', 0);
  a.x = 0; a.vx = 80; b.x = 20; b.a = Math.PI; b.vx = -80;
  assert.ok(A.gpCollide(a, b) > 100);
  assert.ok(b.x - a.x > 20 && a.vx < 80 && b.vx > -80);
}

function race(stageId, count, level, skill, variant, elim) {
  const W = A.buildWorld(A.variantStage(A.STAGE_BY_ID[stageId], variant));
  const run = A.makeRun(W, 'pikku', 0, 'gp');
  const r = A.makeRace(W, run, count, level, elim);
  assert.equal(r.rivals.length, count);
  const cars = r.cars;
  for (let i = 0; i < cars.length; i++) for (let k = i + 1; k < cars.length; k++) assert.ok(Math.hypot(cars[i].x - cars[k].x, cars[i].y - cars[k].y) > 14, 'carros sobrepostos no grid');
  const inp = { steer: 0, thr: 0, brk: 0, hb: false };
  assert.equal(A.gpStandings(r, run).find(e => e.you).pos, count + 1, 'o jogador larga em último');
  let n = 0;
  while (run.state !== 'done' && n < 120 * (elim ? 300 : 400)) { A.botDrive(run, skill, inp); A.stepRun(run, inp, A.GP_NOFX); A.gpStep(r, run, A.GP_NOFX, A.GP_NOFX); n++; }
  assert.equal(run.state, 'done', stageId + ': o jogador não chegou');
  const tr = W.track;
  if (tr.loop && !elim) {
    assert.equal(run.laps, 3, stageId + ': corrida de 3 voltas');
    assert.equal(run.lapT.length, run.laps, stageId + ': uma marca de tempo por volta');
    assert.ok(Math.abs(run.lapT.reduce((x, y) => x + y, 0) - (run.finishT - run.penalty)) < 0.05, stageId + ': as voltas somam o tempo total');
    assert.ok(Math.hypot(tr.x[tr.finishI] - tr.x[tr.startI], tr.y[tr.finishI] - tr.y[tr.startI]) < 0.01, stageId + ': a pista fecha');
    assert.ok(Math.abs(Math.atan2(Math.sin(tr.a[tr.finishI] - tr.a[tr.startI]), Math.cos(tr.a[tr.finishI] - tr.a[tr.startI]))) < 1e-3, stageId + ': a direção fecha');
    for (let k = 1; k <= 20; k++) assert.ok(Math.hypot(tr.x[tr.finishI - k] - tr.x[tr.startI - k], tr.y[tr.finishI - k] - tr.y[tr.startI - k]) < 0.01, stageId + ': a entrada da reta de largada é o fim da volta');
  }
  const resets = r.rivals.reduce((s, v) => s + v.run.resets, 0), arrived = r.rivals.filter(v => v.run.gpPlace).length;
  const out = A.settleRun(run);
  const balance=A.Save.d.credits;
  assert.equal(A.settleRun(run),out);
  assert.equal(A.Save.d.credits,balance);
  assert.equal(out.credits,out.pay.reduce((sum,p)=>sum+p[1],0));
  // os que ficaram para trás também precisam conseguir chegar
  while (!elim && r.rivals.some(v => v.run.state !== 'done') && n < 120 * 600) { A.stepRun(run, inp, A.GP_NOFX); A.gpStep(r, run, A.GP_NOFX, A.GP_NOFX); n++; }
  if (!elim) assert.ok(r.rivals.every(v => v.run.state === 'done'), stageId + ': adversário preso');
  for (const car of cars) assert.ok(Number.isFinite(car.x) && Number.isFinite(car.y));
  return { out, resets, arrived, hits: run.hits, r, run };
}

const circuits = ['gp1', 'gp2', 'gp3', 'gp4', 'gp5', 'gp6', 'gp7', 'gp8'];
const variants = process.argv.includes('--variants');
const stages = variants ? circuits : process.argv.includes('--all') ? Object.keys(A.STAGE_BY_ID) : process.argv.includes('--circuits') ? circuits : ['fi1', 'ke2', 'jp3', 'gp3'];
const verbose = process.argv.includes('--verbose');
for (const id of stages) for (const level of variants ? [1] : [0, 1, 2]) {
  const before = A.Save.d.credits, bestBefore = JSON.stringify(A.Save.d.best);
  const { out, resets, hits } = race(id, A.GP_SIZES[level], level, 0.9, variants ? { rev: 1, tod: 4, wx: 2 } : null);
  assert.equal(out.race, true);
  assert.equal(out.field, A.GP_SIZES[level] + 1);
  assert.equal(out.board.length, out.field);
  assert.ok(out.credits > 0 && A.Save.d.credits === before + out.credits);
  assert.equal(JSON.stringify(A.Save.d.best), bestBefore, 'a corrida não pode mexer nos recordes');
  assert.ok(out.board.every((r, i) => !i || r.t >= out.board[i - 1].t));
  if (verbose) console.log(id, A.GP_LEVELS[level].name, 'posição', out.pos + '/' + out.field, 'tempo', out.t.toFixed(1), 'vencedor', out.board[0].t.toFixed(1), 'último', out.board.at(-1).t.toFixed(1), 'batidas', hits, 'recolocações', resets);
}
if (variants) { const v = A.variantStage(A.STAGE_BY_ID.gp1, { rev: 1, tod: 4, wx: 2 }); assert.ok(v.rev && v.tod === 'night' && v.weather === 'rain' && v.id === 'gp1' && v.script !== A.STAGE_BY_ID.gp1.script); assert.equal(A.variantStage(A.STAGE_BY_ID.gp1, { rev: 0, tod: 0, wx: 0 }), A.STAGE_BY_ID.gp1); assert.equal(A.variantStage(A.STAGE_BY_ID.fi1, { rev: 1 }), A.STAGE_BY_ID.fi1); console.log('Variações: sentido inverso, noite e chuva nos 8 circuitos OK'); }
console.log('Corrida: grid, batidas, chegada, prêmios e recordes intactos OK');

// eliminação: a cada 20 s o último sai; as colocações precisam ser todas diferentes e o vencedor é o último vivo
{
  for (const skill of [0.9, 0.5]) {
    const res = race('gp1', 5, 1, skill, null, true), pl = res.out.board.map(b => b.pos);
    assert.equal(new Set(pl).size, pl.length, 'eliminação: colocações repetidas');
    assert.ok(res.run.elim || res.out.pos === 1, 'eliminação: o jogador saiu ou venceu');
    assert.ok(res.r.elim.count >= 1 && res.r.elim.count <= 5, 'eliminação: quantidade de eliminados');
    assert.ok(res.out.board.some(b => b.el != null), 'eliminação: alguém aparece como eliminado');
  }
  console.log('Eliminação: colocações e vencedor OK');
}

// campeonato: seis provas, pontos somados e prêmio só no fim
{
  const A2 = A, d = A2.Save.d;
  d.champ = { on: 1, round: 0, size: 0, level: 1, pts: {}, done: 0 };
  const credits0 = d.credits; let last = null;
  for (let i = 0; i < 6; i++) { last = race(A2.CHAMP_ORDER[i], 3, 1, 0.9).out; assert.ok(last.champ && last.champ.round === i + 1, 'campeonato: rodada ' + i); }
  assert.ok(last.champ.final && d.champ.on === 0 && d.champ.done === 1 && d.champBest >= 1);
  const total = A2.champBoard().reduce((s, r) => s + r.pts, 0);
  assert.equal(total, 6 * [25, 18, 15, 12].reduce((s, v) => s + v, 0), 'campeonato: os pontos distribuídos somam o esperado');
  assert.ok(d.credits > credits0);
  console.log('Campeonato: seis provas, pontos e prêmio final OK');
}

// drift no Treino: a pontuação anda durante a derrapagem e o recorde de drift é guardado à parte
{
  const W = A.buildWorld(A.STAGE_BY_ID.pt2), run = A.makeRun(W, 'sabre', 0, 'practice');
  let seen = 0;
  for (let i = 0; i < 120 * 12; i++) {
    const t = i / 120, inp = { steer: 0, thr: 1, brk: 0, hb: false };
    if (t > 6 && t < 6.7) { inp.steer = 0.8; inp.thr = 0.6; inp.hb = true; } else if (t > 6.7) { inp.steer = -0.25; inp.thr = 0.8; }
    A.stepRun(run, inp, A.GP_NOFX); seen = Math.max(seen, run.dScore + run.dRun);
  }
  assert.ok(seen > 0, 'drift: nenhum ponto durante a derrapagem');
  // fecha a corrida do treino à força para conferir o resultado e o recorde
  run.state = 'done'; run.finishT = run.t; run.dScore = 500; run.dRun = 0;
  const out = A.settleRun(run);
  assert.equal(out.practice, true);
  assert.equal(out.drift, 500);
  assert.equal(A.Save.d.drift.pt2, 500);
  const gp = A.makeRun(A.buildWorld(A.STAGE_BY_ID.gp1), 'pikku', 0, 'gp');
  assert.equal(gp.dScore, 0, 'a corrida não pontua drift');
  console.log('Drift no Treino: pontos durante a derrapagem', Math.round(seen), 'e recorde guardado OK');
}
