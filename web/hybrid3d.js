import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// One simulation, two views. This module only reads the game's world and car.
const canvas = document.createElement('canvas');
canvas.id = 'game-3d';
canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0;transition:opacity .9s ease';
document.getElementById('stage').insertBefore(canvas, document.getElementById('hud'));
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
} catch (e) { console.warn('3D view unavailable; keeping 2D', e); }
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 1, 1, 1100);
const sky = new THREE.Color(0x92a6ad);
scene.background = sky;
scene.fog = new THREE.FogExp2(sky, 0.002);
const ambient = new THREE.HemisphereLight(0xe8f4ff, 0x6b553f, 2.2); scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffe1a3, 2.4); sun.position.set(-200, 340, 130); scene.add(sun);
const groundMat = new THREE.MeshLambertMaterial({ color: 0x55744b });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), groundMat);
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.35; scene.add(ground);
let road = null, scenery = null, world = null, sceneryCenter = -1, active = false, mode = window.dustlineHybridPref == null ? 1 : window.dustlineHybridPref;
const roadMaterials = [0x696e76,0x938872,0xa85e3a,0xc6a875,0xb6c9d9,0xb2d2e7,0x574a3c,0x77736c,0x76593c,0x666450,0x50718a].map(color => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
const models = new Map();
const modelPaths = {
  pikku: 'cars/hatchback-sports', volpe: 'cars/sedan-sports', tundra: 'cars/suv',
  kestrel: 'cars/race', sabre: 'cars/race-future', hopper: 'cars/suv-luxury',
  pine: 'nature/tree_pineTallA', pineSmall: 'nature/tree_pineSmallA', oak: 'nature/tree_oak',
  palm: 'nature/tree_palmTall', cactus: 'nature/cactus_tall', rock: 'nature/rock_largeA', rockSmall: 'nature/rock_smallA',
  houseA: 'city/building-type-a', houseC: 'city/building-type-c',
  houseF: 'city/building-type-f', houseK: 'city/building-type-k',
  bridgeWood: 'nature/bridge_wood', bridgeStone: 'nature/bridge_stone'
};
const car = new THREE.Group(); scene.add(car);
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
  if (detailed) { car.add(detailed); body = null; roof = null; carId = spec.id; return; }
  const L = spec.L * 0.75, W = spec.W * 0.75;
  body = new THREE.Mesh(new THREE.BoxGeometry(W, spec.buggy ? 2.4 : 3.2, L), new THREE.MeshLambertMaterial({ color: paint.body }));
  body.position.y = 3.1; car.add(body);
  roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, spec.buggy ? 1.8 : 3.2, L * (spec.buggy ? 0.34 : 0.42)), glassMat);
  roof.position.set(0, 5.7, spec.buggy ? -1 : 0); car.add(roof);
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
function rand(seed) { let x = seed|0; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x>>>0)/4294967296; }; }
function buildScenery(W, centerFi) {
  sceneryCenter = Math.round(centerFi);
  if (scenery) { scene.remove(scenery); for (const item of scenery.userData.disposables || []) item.dispose(); }
  scenery = new THREE.Group(); scene.add(scenery);
  const t = W.track, local = [Math.max(t.startI, sceneryCenter - 125), Math.min(t.finishI, sceneryCenter + 125)];
  const ranges = mode === 2 ? [local] : portalRanges(t).map(([a,b]) => [Math.max(a,local[0]),Math.min(b,local[1])]).filter(([a,b]) => a < b);
  const random = rand(W.seed + Math.floor(sceneryCenter / 100) * 97 + 101);
  const snow = W.country.id === 'se', desert = W.country.id === 'ma' || W.country.id === 'ke';
  const trunkMat = new THREE.MeshLambertMaterial({ color: desert ? 0x785c3d : 0x594735 });
  const leafMat = new THREE.MeshLambertMaterial({ color: snow ? 0xd4e7e6 : desert ? 0x6b783d : 0x315d3d });
  const wallMat = new THREE.MeshLambertMaterial({ color: desert ? 0xc39b6f : snow ? 0xb9c9cc : 0xc8bba4 });
  const roofMat = new THREE.MeshLambertMaterial({ color: snow ? 0x8b3130 : desert ? 0x986d4a : 0x6a4538 });
  const trunkGeo = new THREE.CylinderGeometry(1.1, 1.6, 10, 5), leafGeo = new THREE.ConeGeometry(desert ? 9 : 6, desert ? 12 : 21, 6);
  const wallGeo = new THREE.BoxGeometry(19, 12, 16), roofGeo = new THREE.ConeGeometry(14, 8, 4), rockGeo = new THREE.DodecahedronGeometry(4,0), rockMat = new THREE.MeshLambertMaterial({color:desert?0x9b7352:0x888b85});
  scenery.userData.disposables = [trunkMat,leafMat,wallMat,roofMat,rockMat,trunkGeo,leafGeo,wallGeo,roofGeo,rockGeo];
  let count = 0;
  for (const [lo,hi] of ranges) for (let i=Math.max(t.startI,lo);i<Math.min(t.finishI,hi);i+=14) {
    const a=t.a[i], nx=-Math.sin(a), nz=Math.cos(a);
    for (const side of [-1,1]) {
      const distance=t.w[i]+16+random()*38, x=t.x[i]+nx*distance*side, z=t.y[i]+nz*distance*side;
      const village=t.zones.some(v=>v.t==='village' && i>=v.i0 && i<=v.i1);
      if (village && random()<0.38) {
        const key=['houseA','houseC','houseF','houseK'][Math.floor(random()*4)];
        const detailed=asset(key,18);
        if (detailed) { detailed.position.x+=x; detailed.position.z+=z; detailed.rotation.y=random()*Math.PI*2; scenery.add(detailed); }
        else { const house=new THREE.Mesh(wallGeo,wallMat);house.position.set(x,6,z);scenery.add(house); const top=new THREE.Mesh(roofGeo,roofMat);top.rotation.y=Math.PI/4;top.position.set(x,16,z);scenery.add(top); }
      } else if (random()<0.70) {
        const key=desert?(random()<.6?'palm':'cactus'):(snow?'pine':random()<.45?'oak':'pineSmall');
        const detailed=asset(key,desert?22:29);
        if (detailed) { detailed.position.x+=x;detailed.position.z+=z;detailed.rotation.y=random()*Math.PI*2;scenery.add(detailed); }
        else { const trunk=new THREE.Mesh(trunkGeo,trunkMat);trunk.position.set(x,5,z);scenery.add(trunk);const leaves=new THREE.Mesh(leafGeo,leafMat);leaves.position.set(x,desert?17:20,z);scenery.add(leaves); }
      }
      else if (random()<0.55) {
        const detailed=asset(random()<.55?'rock':'rockSmall',random()*5+4);
        if (detailed) { detailed.position.x+=x;detailed.position.z+=z;detailed.rotation.y=random()*Math.PI*2;scenery.add(detailed); }
        else {const rock=new THREE.Mesh(rockGeo,rockMat);rock.position.set(x,2,z);scenery.add(rock);}
      }
      if (++count>700) break;
    }
    if (count>700) break;
  }
  for (const mark of t.marks) {
    if ((mark.t !== 'bridge' && mark.t !== 'gorge') || mark.i < local[0] || mark.i > local[1]) continue;
    const bridge = asset(W.country.id === 'it' || W.country.id === 'wa' ? 'bridgeStone' : 'bridgeWood', 1.6);
    if (!bridge) continue;
    const bounds = new THREE.Box3().setFromObject(bridge), width = bounds.getSize(new THREE.Vector3()).x;
    if (width <= 0) continue;
    const factor = (t.w[mark.i] * 2) / width;
    bridge.scale.x *= factor; bridge.scale.z *= factor;
    bridge.position.x += t.x[mark.i]; bridge.position.z += t.y[mark.i];
    bridge.rotation.y = -t.a[mark.i] - Math.PI / 2;
    scenery.add(bridge);
  }
  const gatePost = new THREE.BoxGeometry(1.8, 14, 1.8);
  const gateTop = new THREE.BoxGeometry(1, 2.2, 1.4);
  const gateColors = [new THREE.MeshLambertMaterial({ color: 0x46d98a }), new THREE.MeshLambertMaterial({ color: 0xffd23f }), new THREE.MeshLambertMaterial({ color: 0xff5a1f })];
  scenery.userData.disposables.push(gatePost, gateTop, ...gateColors);
  const addGate = (index, kind) => {
    if (index < local[0] || index > local[1]) return;
    const gate = new THREE.Group(), material = gateColors[kind], width = t.w[index] + 3;
    gate.position.set(t.x[index], 0, t.y[index]);
    gate.rotation.y = -t.a[index] - Math.PI / 2;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(gatePost, material);
      post.position.set(side * width, 7, 0);
      gate.add(post);
    }
    const bar = new THREE.Mesh(gateTop, material);
    bar.scale.x = width * 2 + 1.8;
    bar.position.y = 14;
    gate.add(bar);
    scenery.add(gate);
  };
  addGate(t.startI, 0);
  for (const split of t.splits) addGate(split, 1);
  addGate(t.finishI, 2);
}
function buildWorldView(W) {
  if (road) { scene.remove(road); road.geometry.dispose(); }
  const t=W.track, vertices=[], indices=[], groups=[]; let lastSurf=-1, groupStart=0;
  for (let i=t.startI;i<=t.finishI;i+=4) {
    const a=t.a[i], nx=-Math.sin(a), nz=Math.cos(a), w=t.w[i];
    vertices.push(t.x[i]-nx*w,.04,t.y[i]-nz*w,t.x[i]+nx*w,.04,t.y[i]+nz*w);
    if (vertices.length>6) { const k=vertices.length/3-4; indices.push(k,k+1,k+2,k+1,k+3,k+2); const surf=t.surf[i]; if (lastSurf<0) lastSurf=surf; if (surf!==lastSurf) { groups.push([groupStart,indices.length-groupStart-6,lastSurf]);groupStart=indices.length-6;lastSurf=surf; } }
  }
  groups.push([groupStart,indices.length-groupStart,lastSurf<0?0:lastSurf]);
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(indices);for(const [start,count,mat] of groups)if(count>0)geo.addGroup(start,count,mat);geo.computeVertexNormals();
  road=new THREE.Mesh(geo,roadMaterials);scene.add(road);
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
    const wanted=mode > 0 && G.state==='race' && G.run.state==='run' && (mode === 2 || nearPortal(G.run));
    if (wanted!==active) { active=wanted;canvas.style.opacity=active?'1':'0'; }
    if (!active) return;
    if (Math.abs(G.run.car.fi - sceneryCenter) > 75) buildScenery(G.W, G.run.car.fi);
    const r=G.run.car,a=r.a,paint=r.spec.paints[G.run.paint || 0] || r.spec.paints[0];
    if (carId!==r.spec.id) buildCar(r.spec,paint);
    if (body) body.material.color.setHex(paint.body);
    ground.position.set(r.x,-.35,r.y);
    car.position.set(r.x,Math.max(0,r.z),r.y);car.rotation.y=-a-Math.PI/2;
    const dx=Math.cos(a),dz=Math.sin(a);
    target.set(r.x-dx*43,23,r.y-dz*43);
    if (!camera.userData.ready) { camera.position.copy(target);camera.userData.ready=true; }
    camera.position.lerp(target,Math.min(1,dt*4));
    look.set(r.x+dx*55,3,r.y+dz*55);camera.lookAt(look);
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w&&h&&(canvas.width!==Math.round(w*renderer.getPixelRatio())||canvas.height!==Math.round(h*renderer.getPixelRatio()))) {renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
    renderer.render(scene,camera);
  } catch(e) {mode=0;active=false;canvas.style.opacity='0';console.error('3D view unavailable',e);}
}
window.Hybrid3D={update,setMode:v=>{const old=mode;mode=Number(v)||0;if(!mode){active=false;canvas.style.opacity='0';}if(world&&old!==mode)buildScenery(world,sceneryCenter);},isAvailable:()=>!!renderer,isActive:()=>active};

// Model downloads are optional at runtime; geometry remains a complete fallback.
const loader = new GLTFLoader();
Promise.allSettled(Object.entries(modelPaths).map(async ([key, path]) => {
  const gltf = await loader.loadAsync('./assets/kenney/' + path + '.glb');
  models.set(key, gltf.scene);
})).then(() => { if (world) { buildScenery(world, sceneryCenter); carId = ''; } });

if (import.meta.env.PROD && location.protocol.startsWith('http') && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Offline install unavailable', error));
}
