process.chdir(require('node:path').resolve(__dirname, '..'));
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('Dustline Rally (Copy).html', 'utf8');
const web = fs.readFileSync('web/index.html', 'utf8');
const inline = web.match(/<script>([\s\S]*?)<\/script>/);
assert(inline, 'Inline game script missing');
new vm.Script(inline[1], { filename: 'web/index.html' });
const start = source.indexOf('const PT_UI = '), end = source.indexOf('// ==== 70_ui.js ====');
assert(start > 0 && end > start);
const locale = {};
vm.runInNewContext(source.slice(start, end) + ';globalThis.translate=ptBR;', locale);
const samples = {
  'Start rally': 'Iniciar rali',
  'Settings': 'Configurações',
  'Co-driver voice': 'Voz do copiloto',
  'Finish top 5 in Finlândia': 'Termine entre os 5 em Finlândia',
  'Painting the ground': 'Preparando o terreno',
  'Stage finished': 'Etapa concluída',
  'Clean run': 'Corrida limpa',
  'Car reset +3s': 'Carro recolocado: +3 s',
  'Next: prata at 1:23,45': 'Próxima: prata em 1:23,45',
  'P2 of 8': 'P2 de 8',
  'Seven rallies · twenty-one stages': 'Sete ralis · 21 etapas',
  'No medal · bronze is 1:23,45': 'Sem medalha · bronze em 1:23,45',
  'Previous seasons': 'Temporadas anteriores',
  'Top speed': 'Velocidade máxima',
  'How to drive': 'Como dirigir'
};
for (const [input, expected] of Object.entries(samples))
  assert.equal(locale.translate(input), expected, input);
assert(source.includes("return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2).replace('.', ',')"));
assert(source.includes("id: 'fi', name: 'Finlândia', rally: 'Rali dos Lagos'"));
assert(!source.includes('VOICE_PACK'));
const voice = {};
vm.runInNewContext(source.slice(source.indexOf('const PT_CALLS = '), source.indexOf('// ==== 65_career.js ====')) + ';globalThis.calls=PT_CALLS;', voice);
const required = ['lhp','lsq','rhp','rsq','into','crest','bridge','water','finish','wrong','split_up','split_down','done_gold','done_silver','done_bronze','done_ok','done_best','ready'];
for (const side of ['l', 'r']) for (let n=1; n<=6; n++) required.push(side+n,side+n+'l');
for (const key of required) assert(voice.calls[key], `Missing PT-BR voice call: ${key}`);
assert(web.includes('window.Hybrid3D.update(G, dt)'));
assert(web.includes('src="./hybrid3d.js"'));
const webRoot = 'web/dist', pcRoot = 'release/win-unpacked/resources/game';
function walk(root, dir = root) {
  return fs.readdirSync(dir, {withFileTypes:true}).flatMap(entry => {
    const full = path.join(dir,entry.name);
    return entry.isDirectory() ? walk(root,full) : [path.relative(root,full).replaceAll('\\','/')];
  }).sort();
}
const files = walk(webRoot);
assert.deepEqual(files, walk(pcRoot));
for (const file of files) {
  const hash = root => crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
  assert.equal(hash(webRoot),hash(pcRoot),file);
}
assert.equal(fs.readdirSync('web/dist/assets/polyhaven').filter(x => x.endsWith('.jpg')).length,20);
assert.equal(fs.readdirSync('web/dist/assets/kenney',{recursive:true}).filter(x => x.endsWith('.glb')).length,19);
assert(fs.existsSync('web/dist/assets/quaternius/sports-car.glb'));
assert(fs.existsSync('web/dist/draco/draco_decoder.wasm'));
// O BMW fica só neste PC; onde ele existe, precisa entrar na build.
if (fs.existsSync('web/public/assets/bmw/m4.glb')) assert(fs.existsSync('web/dist/assets/bmw/m4.glb'));
const { version } = require('../web/package.json');
assert(fs.readFileSync('web/dist/sw.js','utf8').includes(`dustline-${version}`));
assert(fs.existsSync(`release/Dustline Rally ${version}.exe`));
console.log(`PT-BR: ${Object.keys(samples).length} frases e ${required.length} chamadas de voz; web e PC: ${files.length} arquivos idênticos`);
