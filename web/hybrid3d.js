import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { voxelGeometry, visibleObjects } from './world3d.js';

// One simulation, two views. This module only reads the game's world and car.
const canvas = document.createElement('canvas');
canvas.id = 'game-3d';
canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0;transition:opacity .9s ease';
document.getElementById('stage').insertBefore(canvas, document.getElementById('hud'));
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.35));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
} catch (e) { console.warn('3D view unavailable; keeping 2D', e); }
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 1, 1, 1100);
const sky = new THREE.Color(0x92a6ad);
scene.background = sky;
scene.fog = new THREE.FogExp2(sky, 0.002);
const ambient = new THREE.HemisphereLight(0xe8f4ff, 0x6b553f, 2.2); scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffe1a3, 2.4); sun.position.set(-200, 340, 130);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-150;sun.shadow.camera.right=150;sun.shadow.camera.top=150;sun.shadow.camera.bottom=-150;sun.shadow.camera.near=1;sun.shadow.camera.far=700;sun.shadow.bias=-0.0005;scene.add(sun);scene.add(sun.target);
const groundMat = new THREE.MeshLambertMaterial({ color: 0x55744b });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), groundMat);
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.35;ground.receiveShadow=true;scene.add(ground);
let road = null, scenery = null, water = null, world = null, sceneryCenter = -1, active = false, mode = window.dustlineHybridPref == null ? 0 : window.dustlineHybridPref;
let pending = null, pendingAt = 0;
const warning = document.getElementById('h-view-warning');
const roadMaterials = [0x696e76,0x938872,0xa85e3a,0xc6a875,0xb6c9d9,0xb2d2e7,0x574a3c,0x77736c,0x76593c,0x666450,0x50718a].map(color => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
function grainTexture(seed,repeat){
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),image=ctx.createImageData(128,128);
  let n=seed|0;
  for(let i=0;i<128*128;i++){
    n=(Math.imul(n,1664525)+1013904223)|0;
    const shade=215+((n>>>25)&31);
    image.data[i*4]=shade;image.data[i*4+1]=shade;image.data[i*4+2]=shade;image.data[i*4+3]=255;
  }
  ctx.putImageData(image,0,0);
  const texture=new THREE.CanvasTexture(c);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(repeat,repeat);texture.colorSpace=THREE.SRGBColorSpace;
  texture.magFilter=THREE.LinearFilter;
  return texture;
}
const terrainTexture=grainTexture(923,36),roadTexture=grainTexture(431,1);
groundMat.map=terrainTexture;
for(const material of roadMaterials)material.map=roadTexture;
const models = new Map();
const modelPaths = {
  pikku: 'cars/hatchback-sports', tundra: 'cars/suv',
  kestrel: 'cars/race', sabre: 'cars/race-future', hopper: 'cars/suv-luxury',
  pine: 'nature/tree_pineTallA', pineSmall: 'nature/tree_pineSmallA', oak: 'nature/tree_oak',
  palm: 'nature/tree_palmTall', cactus: 'nature/cactus_tall', rock: 'nature/rock_largeA', rockSmall: 'nature/rock_smallA',
  houseA: 'city/building-type-a', houseC: 'city/building-type-c',
  houseF: 'city/building-type-f', houseK: 'city/building-type-k',
  bridgeWood: 'nature/bridge_wood', bridgeStone: 'nature/bridge_stone'
};
const car = new THREE.Group(); scene.add(car);
const voxelMat = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
const voxelGeometries = new Map();
const gatePostGeometry=new THREE.BoxGeometry(1.8,14,1.8);
const gateBarGeometry=new THREE.BoxGeometry(1,2.2,1.4);
const gateMaterials=[0x46d98a,0xffd23f,0xff5a1f].map(color=>new THREE.MeshLambertMaterial({color}));
function asset(key, height) {
  const source = models.get(key); if (!source) return null;
  const clone = source.clone(true), bounds = new THREE.Box3().setFromObject(clone), size = bounds.getSize(new THREE.Vector3());
  if (!Number.isFinite(size.y) || size.y <= 0) return null;
  const scale = height / size.y; clone.scale.multiplyScalar(scale);
  clone.position.set(-(bounds.min.x + bounds.max.x) * .5 * scale, -bounds.min.y * scale, -(bounds.min.z + bounds.max.z) * .5 * scale);
  return clone;
}
let body = null, roof = null, wheels = [], carId = '';
const glassMat = new THREE.MeshLambertMaterial({ color: 0x354c63 });
const wheelMat = new THREE.MeshLambertMaterial({ color: 0x18191d });
function buildCar(spec, paint) {
  while (car.children.length) { const child = car.children[0]; car.remove(child); if (child.geometry) child.geometry.dispose(); if (child.material && child.material !== wheelMat && child.material !== glassMat) child.material.dispose(); }
  wheels = [];
  const detailed = asset(spec.id, spec.buggy ? 8 : 7);
  if (detailed) {
    // glTF vehicles face +Z; the game's fallback vehicle faces -Z.
    detailed.rotation.y = Math.PI;
    detailed.traverse(node=>{if(!node.isMesh)return;node.castShadow=true;
      if(spec.id==='volpe' && node.material?.name==='White') {node.material=node.material.clone();node.material.color.setHex(paint.body);}
    });
    car.add(detailed); body = null; roof = null; carId = spec.id; return;
  }
  const L = spec.L * 0.75, W = spec.W * 0.75;
  body = new THREE.Mesh(new THREE.BoxGeometry(W, spec.buggy ? 2.4 : 3.2, L), new THREE.MeshLambertMaterial({ color: paint.body }));
  body.position.y = 3.1;body.castShadow=true; car.add(body);
  roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, spec.buggy ? 1.8 : 3.2, L * (spec.buggy ? 0.34 : 0.42)), glassMat);
  roof.position.set(0, 5.7, spec.buggy ? -1 : 0);roof.castShadow=true; car.add(roof);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff5c1 });
  for (const x of [-W * 0.3, W * 0.3]) { const light = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1, 0.2), lightMat); light.position.set(x,3.4,-L/2-.1); car.add(light); }
  for (const x of [-W/2, W/2]) for (const z of [-L*0.34, L*0.34]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(spec.buggy ? 3 : 2.4, spec.buggy ? 3 : 2.4, 1.8, 10), wheelMat);
    wheel.rotation.z = Math.PI/2; wheel.position.set(x,2.3,z); car.add(wheel); wheels.push(wheel);
  }
  carId = spec.id;
}
function portalRanges(t) {
  const ranges = [[t.startI - 50, t.startI + 100], [t.finishI - 100, t.finishI + 30]];
  for (const split of t.splits) ranges.push([split - 60, split + 60]);
  for (const m of t.marks) if (['bridge','gorge','ford'].includes(m.t)) ranges.push([m.i-70,m.i+70]);
  for (const z of t.zones) if (z.t === 'village') ranges.push([z.i0-45,z.i1+45]);
  return ranges;
}
function nearPortal(run) {
  const fi = run.car.fi;
  return portalRanges(run.W.track).some(([a,b]) => fi >= a && fi <= b);
}
function populateScenery(W,centerFi){
  sceneryCenter=Math.round(centerFi);
  if(scenery)scene.remove(scenery);
  scenery=new THREE.Group();scene.add(scenery);
  const t=W.track,fi=Math.max(t.startI,Math.min(t.finishI,sceneryCenter));
  const x=t.x[fi],y=t.y[fi];
  for(const i of visibleObjects(W,x,y,315)){
    const model=W.models[W.om[i]],name=model.name;
    let item=null;
    // Detailed assets preserve the same placement; all remaining props use
    // their original voxel volume, including signs, animals and unique trees.
    const key=({pine:'pine',pineSmall:'pineSmall',oak:'oak',palm:'palm',cactus:'cactus',rock:'rock',rockSmall:'rockSmall'})[name];
    if(key)item=asset(key,model.h||20);
    if(!item){
      let geometry=voxelGeometries.get(name);
      if(!geometry){geometry=voxelGeometry(model.def.build(!!W.night));voxelGeometries.set(name,geometry);}
      item=new THREE.Mesh(geometry,voxelMat);
      item.receiveShadow=true;
    }
    item.position.x+=W.ox[i];item.position.z+=W.oy[i];item.rotation.y=-W.orot[i];
    scenery.add(item);
  }
  // Stage gates belong to the 3D view in both automatic and fixed modes.
  const addGate=(index,material)=>{
    if(Math.abs(index-fi)>125)return;
    const gate=new THREE.Group();
    const width=t.w[index]+3;
    gate.position.set(t.x[index],0,t.y[index]);gate.rotation.y=-t.a[index]-Math.PI/2;
    for(const side of [-1,1]){
      const post=new THREE.Mesh(gatePostGeometry,material);post.position.set(side*width,7,0);gate.add(post);
    }
    const bar=new THREE.Mesh(gateBarGeometry,material);bar.scale.x=width*2+1.8;bar.position.y=14;gate.add(bar);scenery.add(gate);
  };
  addGate(t.startI,gateMaterials[0]);for(const split of t.splits)addGate(split,gateMaterials[1]);addGate(t.finishI,gateMaterials[2]);
}
function buildScenery(W, centerFi) { populateScenery(W, centerFi); }
function buildWorldView(W) {
  if (road) { scene.remove(road); road.geometry.dispose(); }
  if (water) {scene.remove(water);for(const child of water.children)child.geometry.dispose();}
  for(const geometry of voxelGeometries.values())geometry.dispose();voxelGeometries.clear();
  const t=W.track, vertices=[], uvs=[], indices=[], groups=[]; let lastSurf=-1, groupStart=0, distance=0;
  for (let i=t.startI;i<=t.finishI;i+=4) {
    const a=t.a[i], nx=-Math.sin(a), nz=Math.cos(a), w=t.w[i];
    if(i>t.startI)distance+=Math.hypot(t.x[i]-t.x[Math.max(t.startI,i-4)],t.y[i]-t.y[Math.max(t.startI,i-4)]);
    vertices.push(t.x[i]-nx*w,.04,t.y[i]-nz*w,t.x[i]+nx*w,.04,t.y[i]+nz*w);
    uvs.push(0,distance/24,1,distance/24);
    if (vertices.length>6) { const k=vertices.length/3-4; indices.push(k,k+1,k+2,k+1,k+3,k+2); const surf=t.surf[i]; if (lastSurf<0) lastSurf=surf; if (surf!==lastSurf) { groups.push([groupStart,indices.length-groupStart-6,lastSurf]);groupStart=indices.length-6;lastSurf=surf; } }
  }
  groups.push([groupStart,indices.length-groupStart,lastSurf<0?0:lastSurf]);
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geo.setIndex(indices);for(const [start,count,mat] of groups)if(count>0)geo.addGroup(start,count,mat);geo.computeVertexNormals();
  road=new THREE.Mesh(geo,roadMaterials);road.receiveShadow=true;scene.add(road);
  water=new THREE.Group();scene.add(water);
  const waterMat=new THREE.MeshLambertMaterial({color:0x4989a0,transparent:true,opacity:.86,side:THREE.DoubleSide});
  for(const rv of W.rivers){
    const points=[],faces=[];
    for(let i=0;i<rv.n;i++){
      const prev=Math.max(0,i-1),next=Math.min(rv.n-1,i+1),a=Math.atan2(rv.y[next]-rv.y[prev],rv.x[next]-rv.x[prev]);
      const nx=-Math.sin(a),ny=Math.cos(a),w=rv.gorge?Math.min(9,rv.w[i]):rv.w[i];
      points.push(rv.x[i]-nx*w,-.12,rv.y[i]-ny*w,rv.x[i]+nx*w,-.12,rv.y[i]+ny*w);
      if(i){const k=i*2;faces.push(k-2,k-1,k,k-1,k+1,k);}
    }
    const riverGeo=new THREE.BufferGeometry();riverGeo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));riverGeo.setIndex(faces);riverGeo.computeVertexNormals();water.add(new THREE.Mesh(riverGeo,waterMat));
  }
  groundMat.color.setHex(W.country.id==='se'?0xdbe6ee:W.country.id==='ma'?0xc7a16c:W.country.id==='ke'?0xaa874f:0x55744b);
  const night=W.stage.tod==='night', fog=W.stage.weather==='fog', sand=W.stage.weather==='sand';
  sky.setHex(night?0x1b2840:fog?0x87989a:sand?0xb39677:W.stage.tod==='sunset'?0xc79478:0x92a6ad);
  scene.fog.density=fog?0.008:sand?0.005:night?0.004:0.002;
  ambient.intensity=night?0.65:2.2;sun.intensity=night?0.3:2.4;
  buildScenery(W, W.track.startI);
}
const target=new THREE.Vector3(), look=new THREE.Vector3();
function update(G,dt) {
  if (!renderer || !G.W || !G.run) return;
  try {
    if (world!==G.W) { world=G.W;buildWorldView(world);carId=''; }
    const racing=G.state==='race' && G.run.state==='run';
    const wanted=racing && (mode===2 || (mode===1 && nearPortal(G.run)));
    if(!racing || mode!==1){
      pending=null;warning.hidden=true;
      if(wanted!==active){active=wanted;canvas.style.opacity=active?'1':'0';camera.userData.ready=false;}
    }else if(wanted!==active){
      if(pending!==wanted){pending=wanted;pendingAt=performance.now();warning.textContent=wanted?'Atenção: a câmera mudará para 3D':'Atenção: a câmera voltará para 2D';warning.hidden=false;}
      if(performance.now()-pendingAt>=1900){
        active=wanted;canvas.style.opacity=active?'1':'0';camera.userData.ready=false;
        pending=null;warning.hidden=true;
      }
    }else{pending=null;warning.hidden=true;}
    if (!active) return;
    if (Math.abs(G.run.car.fi - sceneryCenter) > 75) buildScenery(G.W, G.run.car.fi);
    const r=G.run.car,a=r.a,paint=r.spec.paints[G.run.paint || 0] || r.spec.paints[0];
    if (carId!==r.spec.id) buildCar(r.spec,paint);
    if (body) body.material.color.setHex(paint.body);
    ground.position.set(r.x,-.35,r.y);
    terrainTexture.offset.set(r.x/66,-r.y/66);
    sun.position.set(r.x-200,340,r.y+130);sun.target.position.set(r.x,0,r.y);
    car.position.set(r.x,Math.max(0,r.z),r.y);car.rotation.y=-a-Math.PI/2;
    const dx=Math.cos(a),dz=Math.sin(a);
    target.set(r.x-dx*43,23,r.y-dz*43);
    if (!camera.userData.ready) { camera.position.copy(target);camera.userData.ready=true; }
    camera.position.lerp(target,Math.min(1,dt*4));
    look.set(r.x+dx*55,3,r.y+dz*55);camera.lookAt(look);
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w&&h&&(canvas.width!==Math.round(w*renderer.getPixelRatio())||canvas.height!==Math.round(h*renderer.getPixelRatio()))) {renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
    renderer.render(scene,camera);
  } catch(e) {mode=0;active=false;warning.hidden=true;canvas.style.opacity='0';console.error('3D view unavailable',e);}
}
window.Hybrid3D={update,setMode:v=>{mode=Number(v)||0;pending=null;warning.hidden=true;if(!mode){active=false;canvas.style.opacity='0';}},isAvailable:()=>!!renderer,isActive:()=>active};

// Model downloads are optional at runtime; geometry remains a complete fallback.
const loader = new GLTFLoader();
Promise.allSettled(Object.entries(modelPaths).map(async ([key, path]) => {
  const gltf = await loader.loadAsync('./assets/kenney/' + path + '.glb');
  models.set(key, gltf.scene);
})).then(() => { if (world) { buildScenery(world, sceneryCenter); carId = ''; } });
loader.loadAsync('./assets/quaternius/sports-car.glb').then(gltf=>{models.set('volpe',gltf.scene);carId='';}).catch(error=>console.warn('Sports car model unavailable',error));

if (import.meta.env.PROD && location.protocol.startsWith('http') && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Offline install unavailable', error));
}
