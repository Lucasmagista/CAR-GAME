const fs=require('fs'),vm=require('vm');
const src=fs.readFileSync('Dustline Rally (Copy).html','utf8');
const web=fs.readFileSync('web/index.html','utf8');
const packed=fs.readFileSync('release/win-unpacked/resources/game/index.html','utf8');
const dist=fs.readFileSync('web/dist/index.html','utf8');
const a=src.indexOf('const PT_UI = '), b=src.indexOf('// ==== 70_ui.js ====');
const ctx={};vm.runInNewContext(src.slice(a,b)+';globalThis.translate=ptBR;',ctx);
const cases={
 'Start rally':'Iniciar rali',
 'Settings':'Configurações',
 'Seven countries, twenty-one stages, six cars. Every tree, house and car is a stack of flat pixel slices.':'Sete países, 21 etapas e seis carros. Árvores, casas e carros são feitos de camadas de pixels.',
 'Next: prata at 1:23':'Próxima: prata em 1:23',
 'Car reset +3s':'Carro recolocado: +3 s',
 'Stage finished':'Etapa concluída',
 'Clean run':'Corrida limpa',
 'Rallies':'Ralis',
 'Co-driver voice':'Voz do navegador'
};
for(const [a,b] of Object.entries(cases))if(ctx.translate(a)!==b)throw new Error(`${a}: ${ctx.translate(a)} != ${b}`);
const v0=src.indexOf('const PT_CALLS = '),v1=src.indexOf('// ==== 61_voice.js ====');const voice={};vm.runInNewContext(src.slice(v0,v1)+';globalThis.keys=Object.keys(PT_CALLS);',voice);
const clipKeys=[...src.matchAll(/"(l[1-6]l?|r[1-6]l?|lhp|lsq|rhp|rsq|into|crest|bridge|water|finish|wrong|split_up|split_down|done_gold|done_silver|done_bronze|done_ok|done_best|ready)":\[/g)].map(x=>x[1]);
const missing=[...new Set(clipKeys)].filter(x=>!voice.keys.includes(x));if(missing.length)throw new Error('Voice keys missing: '+missing);
if(dist!==packed)throw new Error('Web and PC content differ');
if(!web.includes('window.Hybrid3D.update(G, dt)'))throw new Error('3D hook missing');
if(!fs.existsSync('release/Dustline Rally 0.5.0.exe'))throw new Error('EXE missing');
if(!fs.readFileSync('web/dist/sw.js','utf8').includes('dustline-0.5.0'))throw new Error('Offline version wrong');
console.log(`PT-BR samples: ${Object.keys(cases).length}; voice keys: ${voice.keys.length}; web/PC parity OK; offline version OK`);
