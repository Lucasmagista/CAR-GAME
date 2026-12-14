const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
process.chdir(require('node:path').resolve(__dirname,'..'));
const html=fs.readFileSync('Dustline Rally (Copy).html','utf8');
const code=html.match(/<script>([\s\S]*?)<\/script>/)[1].split('// ==== 50_render.js ====')[0];
const fake=()=>new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:fake(),apply:()=>fake(),construct:()=>fake()});
const ctx={console,Math,Date,performance,document:fake(),window:{},location:{hash:''},navigator:{}};
vm.runInNewContext(code+';globalThis.api={buildWorld,STAGE_BY_ID,makeRun,stepCar,DT,CARS}',ctx);
const A=ctx.api,W=A.buildWorld(A.STAGE_BY_ID.gp1);
// Bancada: manter a superfície de largada sob o carro e medir o ângulo entre a carroceria e a trajetória.
function corner(id,mode,wet=false,hb=false){
 const run=A.makeRun(W,id,0,mode), c=run.car, x=c.x,y=c.y;
 run.state='run';run.wet=wet;
 c.vx=200*Math.cos(c.a); c.vy=200*Math.sin(c.a);
 let peak=0;
 for(let i=0;i<100;i++){
   c.x=x;c.y=y;
   A.stepCar(run,c,{thr:1,steer:i<70?1:0,brk:0,hb:hb&&i<70},A.DT,null);
   const angle=Math.abs(Math.atan2(c.vy,c.vx)-c.a);
   peak=Math.max(peak,Math.acos(Math.cos(angle))*180/Math.PI);
 }
 return +peak.toFixed(2);
}
for(const {id} of A.CARS){
 const dry=corner(id,'gp'), rain=corner(id,'gp',true), practice=corner(id,'practice');
 assert.ok(dry>0 && dry<6 && rain>0 && rain<7,id+': derrapagem excessiva');
 assert.equal(corner(id,'rival'),dry,id+': física dos adversários');
 assert.ok(practice>dry*2 && corner(id,'gp',false,true)>practice,id+': treino e freio de mão');
 console.log(id,{dry,rain,practice});
}
