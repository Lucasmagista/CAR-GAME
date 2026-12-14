/* global CARS, SURFS, SURF, ROADS, Save, cam, V, SQ */
// ATENÇÃO (IAs e pessoas): leia AGENTS.md na raiz antes de reescrever o 3D.
import * as THREE from 'three';
import { createVehicle, loadBmw, bmwReady, carsState } from './bmw3d.js';
import { createTerrain } from './terrain3d.js';
import { createScenery } from './scenery3d.js';
import { createSky } from './sky3d.js';
import { createEffects } from './effects3d.js';
import { createShowroom } from './showroom3d.js';
import { createTransitions, ease } from './transitions3d.js';
import { createPosters } from './posters3d.js';
import { probeHardware, PROFILES } from './gpu3d.js';
import { createPost } from './post3d.js';

// Uma simulação, duas visões. Este módulo só lê o mundo e o carro do jogo.
const canvas = document.createElement('canvas');
canvas.id = 'game-3d';
canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0';
document.getElementById('stage').insertBefore(canvas, document.getElementById('hud'));

const hw = probeHardware();
let post = null;
let renderer = null, scene = null, camera = null, terrain = null, scenery = null, sky = null, effects = null, showroom = null, posters = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: hw.aa, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, hw.ratioCap, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 2, 2600);
  sky = createSky(scene, renderer);
  terrain = createTerrain(scene, renderer);
  scenery = createScenery(scene);
  effects = createEffects(scene);
  showroom = createShowroom();
  posters = createPosters();
  loadBmw();
  post = createPost(renderer, scene, camera);
} catch (e) { console.warn('Visão 3D indisponível; mantendo o 2D', e); renderer = null; }

let world = null, run = null, active = false, mode = window.dustlineHybridPref == null ? 0 : window.dustlineHybridPref;
let pending = null, pendingAt = 0, clock = 0, sceneryAt = 0, heading = 0, snap = true;
let slowTime = 0, fastTime = 0, lastSink = 0;
// "blend" é o quanto da visão 3D já apareceu (0 a 1) na transição escolhida.
const switcher = createTransitions(canvas, document.getElementById('stage'));
let blend = 0, style = 'fade', fogBase = 0;
const warning = document.getElementById('h-view-warning');
let playerCar = null, ghostCar = null, carKey = '', ghostKey = '';
const headlights = new THREE.SpotLight(0xffeec6, 0, 260, 0.5, 0.6, 0.9);
if (scene) scene.add(headlights, headlights.target);
const gates = [];

function portalRanges(t) {
  const ranges = [[t.startI - 50, t.startI + 100], [t.finishI - 100, t.finishI + 30]];
  for (const split of t.splits) ranges.push([split - 60, split + 60]);
  for (const m of t.marks) if (['bridge', 'gorge', 'ford'].includes(m.t)) ranges.push([m.i - 70, m.i + 70]);
  for (const z of t.zones) if (z.t === 'village') ranges.push([z.i0 - 45, z.i1 + 45]);
  return ranges;
}
function nearPortal(current) {
  const fi = current.car.fi;
  return portalRanges(current.W.track).some(([a, b]) => fi >= a && fi <= b);
}

function banner(text, colorHex) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#' + colorHex.toString(16).padStart(6, '0'); g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#15171c'; g.font = '900 52px "Saira Extra Condensed", Impact, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('DUSTLINE  ·  ' + text, 256, 35);
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map: texture });
}
// Pórticos de largada, parciais e chegada.
function buildGates(W) {
  for (const g of gates) { scene.remove(g); g.traverse(n => { if (!n.isMesh) return; n.geometry.dispose(); const m = n.material; (Array.isArray(m) ? m : [m]).forEach(x => { if (x.map) x.map.dispose(); x.dispose(); }); }); }
  gates.length = 0;
  const t = W.track;
  const add = (index, text, color) => {
    const gate = new THREE.Group(), width = t.w[index] + 5;
    gate.position.set(t.x[index], 0, t.y[index]);
    gate.rotation.y = -t.a[index] - Math.PI / 2;
    const steel = new THREE.MeshStandardMaterial({ color: 0xd8dbe2, metalness: 0.8, roughness: 0.3 });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 30, 12), steel);
      post.position.set(side * width, 15, 0); post.castShadow = true; gate.add(post);
    }
    const face = banner(text, color), edge = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(width * 2 + 2, (width * 2 + 2) / 8, 1.6), [edge, edge, edge, edge, face, face]);
    bar.position.y = 29; bar.castShadow = true; gate.add(bar);
    scene.add(gate); gates.push(gate);
  };
  add(t.startI, 'LARGADA', 0x46d98a);
  t.splits.forEach((split, i) => add(split, 'PARCIAL ' + (i + 1), 0xffd23f));
  add(t.finishI, 'CHEGADA', 0xff5a1f);
}

const prefs = () => (typeof Save !== 'undefined' ? Save.d.set : {});
// Qualidade 3D: resolução máxima e tamanho das sombras (0 leve, 1 equilibrada, 2 alta).
const QUALITY = PROFILES;
const CAMERA = [{ back: 0.82, up: 0.82 }, { back: 1, up: 1 }, { back: 1.3, up: 1.35 }];
let quality = -1;
function applyQuality() {
  // "Automático" (padrão) usa o nível que o aparelho aguenta; celulares nunca passam de Alta
  const auto = prefs().auto3d !== 0, pick = auto ? hw.tier : (prefs().q3d == null ? 1 : prefs().q3d);
  const next = Math.max(0, Math.min(hw.mobile ? 2 : 3, pick));
  if (next !== quality) {
    quality = next;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, hw.ratioCap, QUALITY[quality].ratio));
    if (post) { post.configure({ bloom: QUALITY[quality].bloom, ao: QUALITY[quality].ao && (!hw.software || window.dustlineTestGpu), samples: hw.aa ? QUALITY[quality].samples : 0, ratio: renderer.getPixelRatio() }); post.setSize(canvas.clientWidth || 2, canvas.clientHeight || 2); }
    window.dustlineGpu = { tier: hw.tier, level: quality, gpu: hw.gpu, mobile: hw.mobile, rtClass: hw.rtClass, aa: hw.aa };
    const size = QUALITY[quality].shadow || 2048;
    if (sky.sun.shadow.mapSize.x !== size) {
      sky.sun.shadow.mapSize.set(size, size);
      if (sky.sun.shadow.map) { sky.sun.shadow.map.dispose(); sky.sun.shadow.map = null; }
    }
  }
  // "Sombras" desligadas ou qualidade leve valem também para o 3D.
  const shadows = prefs().gfx !== 0 && QUALITY[quality].shadow > 0;
  if (sky.sun.castShadow !== shadows) sky.sun.castShadow = shadows;
}

const paintOf = (spec, index) => spec.paints[index % spec.paints.length] || spec.paints[0];
const paintIndex = (model) => Number(String(model && model.name).split(':')[1]) || 0;

function syncCar(car) {
  const index = paintIndex(car.model), key = car.spec.id + ':' + index + ':' + carsState();
  if (key === carKey) return;
  if (playerCar) { scene.remove(playerCar.group); playerCar.dispose(); }
  playerCar = createVehicle(car.spec, paintOf(car.spec, index));
  scene.add(playerCar.group);
  carKey = key;
}
// O fantasma da melhor volta aparece translúcido, como no 2D.
function syncGhost(G) {
  const ghost = G.ghost;
  if (!ghost) { if (ghostCar) ghostCar.group.visible = false; return; }
  const [id, index] = String(ghost.model.name).split(':');
  const spec = CARS.find(c => c.id === id);
  if (!spec) return;
  const key = ghost.model.name + ':' + carsState();
  if (key !== ghostKey) {
    if (ghostCar) { scene.remove(ghostCar.group); ghostCar.dispose(); }
    ghostCar = createVehicle(spec, paintOf(spec, Number(index) || 0));
    const see = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.4 });
    // depthWrite ligado: aparece só a casca, como um carro translúcido.
    ghostCar.group.traverse(n => { if (n.isMesh) { n.material = see; n.castShadow = false; } });
    scene.add(ghostCar.group);
    ghostKey = key;
  }
  ghostCar.group.visible = true;
  ghostCar.group.position.set(ghost.x, 0, ghost.y);
  ghostCar.group.rotation.y = -ghost.a - Math.PI / 2;
}

// Adversários da corrida: mesmos modelos do jogador, só desenhados quando perto.
let field = [], fieldRace = null, fieldBmw = false;
function syncRivals(G, dt, lamps) {
  const race = G.race || null;
  if (race !== fieldRace || (race && fieldBmw !== carsState())) {
    for (const v of field) { scene.remove(v.group); v.dispose(); }
    field = race ? race.rivals.map(({ run: r }) => {
      const v = createVehicle(r.car.spec, paintOf(r.car.spec, paintIndex(r.car.model)));
      scene.add(v.group);
      return v;
    }) : [];
    fieldRace = race; fieldBmw = carsState();
  }
  if (!race) return;
  const me = G.run.car;
  field.forEach((v, i) => {
    const car = race.rivals[i].run.car;
    const distance = Math.hypot(car.x - me.x, car.y - me.y);
    v.group.visible = distance < 750;
    if (!v.group.visible) return;
    v.group.position.set(car.x, Math.max(0, car.z) - Math.min(4, (car.sink || 0) * 6), car.y);
    v.group.rotation.y = -car.a - Math.PI / 2;
    v.update(car, dt, lamps);
    if (distance < 320) effects.trail(car, surfaceInfo(car), dt);
  });
}

function setWorld(W) {
  world = W;
  sky.setStage(W);
  terrain.setWorld(W);
  scenery.setWorld(W);
  effects.setStage(W);
  buildGates(W);
  fogBase = scene.fog ? scene.fog.density : 0;
  snap = true;
}

function surfaceInfo(car) {
  const surf = SURFS[car.surf] || SURFS[0];
  const theme = world.theme.road[surf.key] || ROADS[surf.key];
  const tone = car.surf === SURF.rough ? world.theme.ground[2] : car.surf === SURF.snow ? 0xeef4fc : theme ? theme.c[3] : 0xb8ad98;
  return { dusty: !!surf.dust, tone };
}

const target = new THREE.Vector3(), look = new THREE.Vector3(), lookNow = new THREE.Vector3();
// "eye" e "lens" são a câmera de perseguição; o mergulho mistura com a visão de cima.
const eye = new THREE.Vector3(), aim = new THREE.Vector3(), topEye = new THREE.Vector3(), topLook = new THREE.Vector3();
let lens = 62;
const TOP_FOV = 42;
function updateCamera(G, car, dt) {
  const moving = car.speed > 25 && car.vf > 0;
  // A câmera segue um meio-termo entre o bico e o rumo, para a derrapagem aparecer.
  const travel = moving ? Math.atan2(car.vy, car.vx) : car.a;
  const diff = Math.atan2(Math.sin(travel - car.a), Math.cos(travel - car.a));
  const wanted = car.a + diff * 0.6;
  if (snap) heading = wanted;
  else heading += Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading)) * Math.min(1, dt * 4.2);
  const speed = Math.min(1, car.speed / 260);
  const narrow = camera.aspect < 1;
  const view = CAMERA[prefs().cam3d == null ? 1 : prefs().cam3d] || CAMERA[1];
  const distance = ((narrow ? 52 : 39) - speed * 3) * view.back, height = ((narrow ? 24 : 18) - speed * 1.5) * view.up;
  const dx = Math.cos(heading), dz = Math.sin(heading);
  target.set(car.x - dx * distance, height + Math.max(0, car.z) * 0.6, car.y - dz * distance);
  look.set(car.x + dx * 21, 4.5 + Math.max(0, car.z) * 0.8, car.y + dz * 21);
  if (snap) { eye.copy(target); lookNow.copy(look); }
  else { eye.lerp(target, Math.min(1, dt * 9)); lookNow.lerp(look, Math.min(1, dt * 14)); }
  const shake = (typeof cam !== 'undefined' ? cam.shake : 0) * 1.4 + (car.bump || 0) * 0.28;
  const wide = (narrow ? 70 : 58) + speed * 12;
  lens += (wide - lens) * (snap ? 1 : Math.min(1, dt * 3));
  camera.position.copy(eye);
  aim.copy(lookNow);
  let fov = lens, fog = 1;
  if (style === 'dive' && blend < 1) {
    // Começa onde a câmera 2D está (mesmo rumo, mesma área) e desce até o carro.
    const k = ease(blend), fx = Math.cos(cam.ang), fz = Math.sin(cam.ang), tilt = Math.asin(SQ);
    const ahead = (V.ay - V.H / 2) / SQ, far = V.H / 2 / Math.tan(TOP_FOV * Math.PI / 360);
    topLook.set(cam.x + fx * ahead, 0, cam.y + fz * ahead);
    topEye.set(topLook.x - fx * Math.cos(tilt) * far, Math.sin(tilt) * far, topLook.z - fz * Math.cos(tilt) * far);
    camera.position.lerpVectors(topEye, eye, k);
    aim.lerpVectors(topLook, lookNow, k);
    fov = TOP_FOV + (lens - TOP_FOV) * k;
    fog = 0.12 + 0.88 * k; // de longe a neblina esconderia o chão
  }
  if (scene.fog && fogBase) scene.fog.density = fogBase * fog;
  camera.lookAt(aim.x + (Math.random() - 0.5) * shake, aim.y + (Math.random() - 0.5) * shake, aim.z);
  if (Math.abs(fov - camera.fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  return [dx, dz];
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight, ratio = renderer.getPixelRatio();
  if (w && h && (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio))) {
    renderer.setSize(w, h, false);
    if (post) post.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
}

// A troca 2D <-> 3D é uma transição de tela cheia (ScreenFx, no jogo): a imagem toda vira pixels,
// a visão muda no ponto mais pixelado e volta. Na contagem a troca é direta.
let desired = false, fxBusy = false;
function put(next) { active = next; blend = next ? 1 : 0; if (next) snap = true; }
function show(next, instant) {
  desired = next;
  if (next === active) return;
  if (fxBusy) return;
  if (instant || !window.ScreenFx) { put(next); return; }
  fxBusy = true;
  window.ScreenFx.run(window.dustlineTransition || 0, () => put(desired), () => { fxBusy = false; });
}
// Sai do 3D na hora: menus, nova largada e 2D escolhido na pausa.
function hide() { desired = false; active = false; blend = 0; switcher.clear(); }
function advance(dt) {
  const goal = active ? 1 : 0;
  if (blend !== goal) blend = Math.max(0, Math.min(1, blend + (active ? dt : -dt) / switcher.seconds(style)));
  switcher.apply(style, blend);
}

function renderView(G, dt) {
  const current = G.run, car = current.car;
  applyQuality();
  resize();
  clock += dt;
  syncCar(car);
  const [hx, hz] = updateCamera(G, car, dt);
  // Na contagem há tempo para montar o cenário; correndo, poucos blocos por quadro.
  terrain.update(car.x, car.y, hx, hz, dt, snap ? 140 : current.state === 'count' ? 30 : 7);
  if (snap || clock - sceneryAt > 0.18) { scenery.refresh(car.x, car.y, hx, hz); sceneryAt = clock; }
  playerCar.group.position.set(car.x, Math.max(0, car.z) - Math.min(4, (car.sink || 0) * 6), car.y);
  playerCar.group.rotation.y = -car.a - Math.PI / 2;
  const dark = world.stage.tod === 'night' || world.stage.tod === 'dusk';
  const lamps = dark || world.stage.weather === 'fog';
  playerCar.update(car, dt, lamps);
  headlights.intensity = dark ? 760 : lamps ? 220 : 0;
  headlights.position.set(car.x + Math.cos(car.a) * 9, 7 + car.z, car.y + Math.sin(car.a) * 9);
  headlights.target.position.set(car.x + Math.cos(car.a) * 110, 0, car.y + Math.sin(car.a) * 110);
  syncGhost(G);
  syncRivals(G, dt, lamps);
  scenery.carShadows(car, G.race);
  if (car.sink > 0 && lastSink === 0) effects.splash(car.x, car.y);
  lastSink = car.sink;
  effects.update(car, surfaceInfo(car), camera, dt, canvas.height);
  sky.update(camera, car.x, car.y, clock);
  if (post && post.active) { post.night(world && world.stage ? ({ night: 1, dusk: 0.6, sunset: 0.5 })[world.stage.tod] || 0 : 0); post.render(dt); } else renderer.render(scene, camera);
  snap = false;
  // Aparelho lento: reduz a resolução antes de engasgar.
  slowTime = G.fps < 40 ? slowTime + dt : 0;
  if (slowTime > 2.5 && renderer.getPixelRatio() > 0.7) { renderer.setPixelRatio(Math.max(0.7, renderer.getPixelRatio() - 0.2)); if (post) { post.configure({ bloom: QUALITY[quality].bloom, ao: QUALITY[quality].ao, samples: hw.aa ? QUALITY[quality].samples : 0, ratio: renderer.getPixelRatio() }); post.setSize(canvas.clientWidth, canvas.clientHeight); } slowTime = 0; fastTime = 0; }
  // folga de sobra por alguns segundos: devolve a resolução escolhida, um degrau por vez
  fastTime = G.fps > 57 ? fastTime + dt : 0;
  const goal = Math.min(devicePixelRatio || 1, QUALITY[quality < 0 ? 1 : quality].ratio);
  if (fastTime > 8 && renderer.getPixelRatio() < goal - 0.01) { renderer.setPixelRatio(Math.min(goal, renderer.getPixelRatio() + 0.2)); fastTime = 0; }
}

function update(G, dt) {
  if (showroom) showroom.update(dt);
  if (posters) posters.update();
  if (!renderer || !G.W || !G.run) return;
  try {
    const paused = G.state === 'paused';
    const driving = G.state === 'race';
    if (!driving && !paused) { pending = null; warning.hidden = true; hide(); return; }
    if (mode && world !== G.W) setWorld(G.W);
    if (run !== G.run) { run = G.run; snap = true; hide(); if (effects) effects.reset(); }
    if (paused) { warning.hidden = true; pending = null; if (!mode) hide(); return; }
    const wanted = mode === 2 || (mode === 1 && nearPortal(G.run));
    if (mode !== 1 || G.run.state !== 'run') {
      // Contagem e chegada entram direto, sem aviso no meio da pilotagem.
      pending = null; warning.hidden = true; show(wanted, G.run.state === 'count');
    } else if (wanted !== active) {
      if (pending !== wanted) { pending = wanted; pendingAt = performance.now(); warning.textContent = wanted ? 'Atenção: a câmera mudará para 3D' : 'Atenção: a câmera voltará para 2D'; warning.hidden = false; }
      if (performance.now() - pendingAt >= 1900) { show(wanted, false); pending = null; warning.hidden = true; }
    } else { pending = null; warning.hidden = true; }
    advance(dt);
    // No automático o cenário é montado antes da troca de câmera.
    if (blend > 0 && world === G.W) renderView(G, dt);
    else if (mode === 1) terrain.update(G.run.car.x, G.run.car.y, Math.cos(G.run.car.a), Math.sin(G.run.car.a), dt, 4);
  } catch (e) { mode = 0; hide(); warning.hidden = true; console.error('Visão 3D indisponível', e); }
}

window.Hybrid3D = {
  update,
  setMode: (v) => {
    const next = Number(v) || 0;
    if (next === mode) return;
    mode = next; pending = null; warning.hidden = true;
    if (mode && terrain) terrain.preload();
    if (!mode) show(false, false);
  },
  isAvailable: () => !!renderer,
  // com o 3D cobrindo a tela inteira o desenho 2D por baixo é trabalho jogado fora: o jogo só atualiza a câmera
  skips2d: () => active && blend >= 1 && !!renderer,
  posters: () => posters,
  isActive: () => active,
  stats: () => renderer ? { tiles: terrain.tileCount(), objects: scenery.count(), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } : null,
};
if (mode && terrain) terrain.preload();

// O cache offline (sw.js) é registrado pelo jogo-base, não por este pacote.
