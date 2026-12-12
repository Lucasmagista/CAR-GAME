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
const locale = { window: {} };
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
assert(web.includes('const Pack3D'), 'O 3D é um pacote baixado só se o jogador escolher');
assert(!web.includes('src="./hybrid3d.js"'), 'O 3D não pode ser carregado junto com o jogo-base');
// Compilação: o jogo-base fica leve e o 3D vai separado, em dist/3d, com manifesto de tamanhos.
const dist = 'web/dist';
assert(fs.existsSync(dist + '/index.html') && fs.existsSync(dist + '/3d/pack.js'), 'rode npm run build --prefix web antes');
const manifest = JSON.parse(fs.readFileSync(dist + '/3d/manifest.json', 'utf8'));
assert.equal(manifest.api, 1);
let sum = 0;
for (const f of manifest.files) { const full = path.join(dist, '3d', f.p); assert(fs.existsSync(full), 'falta no pacote: ' + f.p); assert.equal(fs.statSync(full).size, f.s, f.p); sum += f.s; }
assert.equal(sum, manifest.total);
const have = manifest.files.map(f => f.p);
assert.equal(have.filter(x => /polyhaven\/.*\.jpg$/.test(x)).length, 20);
for (const need of ['assets/bmw/m4.glb', 'draco/draco_decoder.wasm', 'draco/draco_wasm_wrapper.js']) assert(have.includes(need), 'falta no pacote: ' + need);
assert(!fs.existsSync(dist + '/assets/kenney') && !fs.existsSync(dist + '/assets/quaternius'), 'modelos sem uso não entram na build');
assert(fs.existsSync('web/public/assets/kenney') && fs.existsSync('web/public/assets/quaternius'), 'os modelos sem uso continuam no projeto');
const base = fs.readdirSync(dist, { recursive: true }).filter(x => fs.statSync(path.join(dist, x)).isFile() && !x.replaceAll('\\', '/').startsWith('3d/'));
const baseSize = base.reduce((n, x) => n + fs.statSync(path.join(dist, x)).size, 0);
assert(baseSize < 2.5e6, 'o jogo-base ficou pesado: ' + baseSize);
const { version } = require('../web/package.json');
assert(fs.readFileSync(dist + '/sw.js', 'utf8').includes(`dustline-${version}`));
const cargo = fs.readFileSync('desktop-rs/Cargo.toml', 'utf8');
assert(cargo.includes(`version = "${version}"`), 'versão do programa e do jogo iguais');
if (process.argv.includes('--exe')) assert(fs.existsSync(`release/Dustline Rally ${version}.exe`), 'EXE não encontrado em release/');
console.log(`PT-BR: ${Object.keys(samples).length} frases e ${required.length} chamadas de voz; jogo-base ${(baseSize / 1e6).toFixed(2)} MB + pacote 3D ${(manifest.total / 1e6).toFixed(1)} MB`);
