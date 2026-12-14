process.chdir(require('node:path').resolve(__dirname, '..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('web/hybrid3d.js','utf8');
const terrain=fs.readFileSync('web/terrain3d.js','utf8');
const game=fs.readFileSync('Dustline Rally (Copy).html','utf8');

// Pontos em que o modo automático troca para 3D
const context={};
vm.runInNewContext(source.slice(source.indexOf('function portalRanges(t) {'),source.indexOf('function nearPortal('))+';globalThis.portal=portalRanges;',context);
const track={startI:100,finishI:1000,splits:[350,700],marks:[{t:'bridge',i:500},{t:'ford',i:850}],zones:[{t:'village',i0:200,i1:260}]};
const ranges=context.portal(track);
for(const index of [100,350,500,700,850,1000]) assert(ranges.some(([a,b])=>index>=a&&index<=b),`No 3D portal at ${index}`);
assert(!ranges.some(([a,b])=>600>=a&&600<=b),'Unmarked road should remain in 2D on auto');

assert(source.includes("add(t.startI, 'LARGADA'")&&source.includes("add(t.finishI, 'CHEGADA'"),'Start and finish gates');
assert(game.includes('Somente 2D')&&game.includes('Somente 3D'));
assert(!game.includes('Auto com aviso')&&!game.includes('id="h-view"'),'A visão 2D/3D só muda nas telas, nunca dentro da corrida');
assert(game.includes('const Pack3D')&&game.includes('Baixar o 3D'),'O 3D é um pacote baixado só se o jogador escolher');
assert(game.includes('hybrid: 0'),'New saves must default to a fixed 2D view');
assert(source.includes('performance.now() - pendingAt >= 1900'),'Automatic mode must delay switching for a warning');
assert(source.includes('Atenção: a câmera mudará para 3D'));
assert(source.includes('Atenção: a câmera voltará para 2D'));
assert(terrain.includes('for (const rv of W.rivers)'),'Rivers must exist in 3D');
assert(terrain.includes('lakeAt(W, x, z, q.ad)'),'Lakes must exist in 3D');
// set() só existe dentro da interface; usá-lo na simulação travava a contagem.
assert(!game.includes('if (set().assist)'),'Simulation must not call the UI-only set() helper');

const textures=terrain.match(/const DETAIL = \[([^\]]*)\]/)[1].match(/[a-z0-9_]+/g);
for(const id of textures)for(const kind of ['diff','normal'])assert(fs.existsSync(`web/public/assets/polyhaven/${id}_${kind}.jpg`),`Texture missing: ${id}_${kind}`);

// BMW M4: o GLB é comprimido com Draco; sem o decodificador ele não abre.
const bmw=fs.readFileSync('web/bmw3d.js','utf8');
assert(bmw.includes('setDRACOLoader(draco)')&&bmw.includes("setDecoderPath((window.dustlinePackBase || './') + 'draco/')"));
for(const file of ['draco_wasm_wrapper.js','draco_decoder.wasm'])assert(fs.existsSync(`web/public/draco/${file}`),`Draco missing: ${file}`);
assert(game.includes("name: 'BMW M4 Competition'"),'The owner keeps the BMW M4 name');
assert(!fs.readFileSync('.gitignore','utf8').includes('web/public/assets/bmw/')&&fs.existsSync('web/public/assets/bmw/m4.glb'),'The BMW model is part of the repository (owner decision 11/12/2026)');
// Textos já em português não podem ser remexidos pelo tradutor.
const locale={window:{}};
vm.runInNewContext(game.slice(game.indexOf('const PT_UI = '),game.indexOf('// ==== 70_ui.js ===='))+';globalThis.translate=ptBR;',locale);
assert.equal(locale.translate(' medalhas, 0 de ouro'),' medalhas, 0 de ouro');
assert.equal(locale.translate(' medals'),' medalhas');

const cars={};
vm.runInNewContext(game.slice(game.indexOf('const CARS = ['),game.indexOf('const CAR_BY_ID'))+';globalThis.list=CARS;',cars);

(async()=>{
  // Canvas mínimo para as texturas de número, que no navegador são desenhadas.
  globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>{},set:()=>true})})};
  const THREE=await import('../web/node_modules/three/build/three.module.js');
  const {createCar,SHAPES}=await import('../web/cars3d.js');
  for(const spec of cars.list){
    const shape=SHAPES[spec.id];
    assert(shape,`No 3D model for ${spec.id}`);
    // O para-lama precisa caber sob a linha do capô, senão a roda parece solta.
    if(!shape.buggy)for(const u of [(spec.wr+2.8)/spec.L,(spec.wf+2.5)/spec.L]){
      const i=shape.top.findIndex(p=>p[0]>=u),a=shape.top[i-1],b=shape.top[i];
      const height=a[1]+(b[1]-a[1])*(u-a[0])/(b[0]-a[0]);
      assert(height>=shape.wheel*2+0.5,`${spec.id}: wheel arch pokes above the body`);
    }
    for(const paint of spec.paints){
      const car=createCar(spec,paint);
      car.update({vf:40,steer:1,brk:1,roll:0,pitch:0},0.1,true);
      car.group.updateMatrixWorld(true);
      // Medida por vértice: a caixa aproximada cresce quando a roda gira.
      const size=new THREE.Box3().setFromObject(car.group,true);
      assert(Number.isFinite(size.min.x+size.max.z),`${spec.id}: invalid geometry`);
      assert(size.min.y>-0.6&&size.min.y<0.6,`${spec.id}: wheels must rest on the ground`);
      assert(size.max.z-size.min.z>size.max.x-size.min.x,`${spec.id}: car must be longer than wide`);
      // A frente é -Z: as rodas que esterçam ficam desse lado.
      const hubs=car.group.children[0].children.slice(1);
      assert.equal(hubs.length,4,`${spec.id}: four wheels`);
      for(const hub of hubs){
        const at=hub.getWorldPosition(new THREE.Vector3()),steered=hub.children[0].rotation.y!==0;
        assert.equal(steered,at.z<0,`${spec.id}: only front wheels steer`);
      }
      car.dispose();
    }
  }

  const {voxelParts,familyOf,createScenery}=await import('../web/scenery3d.js');
  const scene=new THREE.Scene(), scenery=createScenery(scene);
  const driver={x:20,y:30,z:0,a:0,spec:{W:11,L:23}};
  const rivals=Array.from({length:7},(_,i)=>({run:{car:{...driver,x:40+i*15}}}));
  scenery.carShadows(driver,{rivals});
  const shadows=scene.children[0].children.find(mesh=>mesh.count===8);
  assert.ok(shadows,'Player and seven rivals should share a contact shadow batch');
  const matrix=new THREE.Matrix4();
  shadows.getMatrixAt(0,matrix);
  assert.ok(matrix.elements.every(Number.isFinite));
  assert.equal(matrix.elements[12],driver.x);
  assert.equal(matrix.elements[14],driver.y);
  scenery.carShadows({...driver,z:12},null);
  assert.equal(shadows.count,0,'A jump must clear old shadows');
  scenery.carShadows(driver,null);
  assert.equal(shadows.count,1,'Returning to solo play must clear rivals');
  const v={sx:1,sy:1,sz:1,get:(x,y,z)=>x===0&&y===0&&z===0?1:0,col:()=>0xff0000};
  const [solid,lit]=voxelParts(v);
  assert.equal(solid.getAttribute('position').count,36,'A single voxel needs six exposed faces');
  assert.equal(solid.getAttribute('color').count,36);
  assert.equal(lit,null);
  solid.dispose();
  assert.equal(familyOf('pine0'),'conifer');
  assert.equal(familyOf('house_red'),'voxel');
  const {smoothParts}=await import('../web/smooth3d.js');
  for (const [seed,w,d,h,step] of [[3,16,16,54,0],[4,12,14,76,14],[5,20,14,40,0]]) {
    for (const night of [false,true]) {
      const tower=smoothParts({kind:'tower',seed,w,d,h,step,night,wall:0x8b94a3,glass:0x35506e,crown:0x2c2f38},null,night);
      assert.ok(tower[0] && (!night || tower[1]));
      for (const part of tower.filter(Boolean)) {
        for (const key of ['position','normal','color']) assert.ok(part.attributes[key].array.every(Number.isFinite));
        part.dispose();
      }
    }
  }

  const {visibleObjects}=await import('../web/world3d.js');
  const W={GC:96,gx0:0,gy0:0,ggw:2,ggh:1,gstart:Int32Array.from([0,2,2]),gitems:Int32Array.from([0,1]),ox:Float32Array.from([25,30]),oy:Float32Array.from([25,30]),om:Int16Array.from([0,0]),ofl:Uint8Array.from([0,16])};
  assert.deepEqual(visibleObjects(W,25,25,50),[0],'Removed 2D objects must also disappear in 3D');
  console.log(`3D: ${ranges.length} transition ranges, ${cars.list.length} car models, ${textures.length} textures, world objects and warning OK`);
})().catch(error=>{console.error(error);process.exitCode=1;});
