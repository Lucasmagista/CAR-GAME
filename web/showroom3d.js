/* global CARS, Save */
import * as THREE from 'three';
import { createVehicle, bmwReady } from './bmw3d.js';

// Garagem e lobby: o carro 3D no pódio, no lugar do desenho em pixels. Gira sozinho e
// pode ser arrastado. Se o WebGL falhar, o desenho 2D original continua visível.
export function createShowroom() {
  const canvas = document.createElement('canvas');
  canvas.id = 'garage-3d';
  canvas.setAttribute('aria-label', 'Carro em 3D. Arraste para girar.');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch (e) { console.warn('Garagem 3D indisponível', e); return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 4 / 3, 1, 400);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x30323c, 1.1));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
  key.position.set(25, 45, 30); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 140 });
  key.shadow.mapSize.set(1024, 1024);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb4ff, 1.6); rim.position.set(-35, 18, -25); scene.add(rim);
  // Painéis de luz para os reflexos da pintura
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x1c1f29);
  for (const [x, y, z, sx, sz, v] of [[0, 30, 0, 40, 24, 3], [-30, 8, 10, 3, 30, 1.6], [30, 10, -8, 3, 30, 1.2], [0, 6, 34, 30, 3, 0.8]]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(sx, 1, sz), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v) }));
    panel.position.set(x, y, z); panel.lookAt(0, 0, 0); panel.rotateX(Math.PI / 2);
    studio.add(panel);
  }
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(studio, 0.03).texture;

  // Pódio com um anel na cor de destaque da pintura escolhida
  const podium = new THREE.Mesh(new THREE.CylinderGeometry(15.5, 16.5, 1.4, 64),
    new THREE.MeshStandardMaterial({ color: 0x23262f, metalness: 0.6, roughness: 0.42 }));
  podium.position.y = -0.72; podium.receiveShadow = true; scene.add(podium);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(15.6, 0.16, 8, 96), ringMat);
  ring.rotation.x = Math.PI / 2; ring.position.y = -0.02; scene.add(ring);

  let car = null, keyNow = '', angle = 0.7, speed = 0.45, dragX = null, rest = 0;
  const idle = { vf: 0, steer: 0, brk: 0, hb: false, roll: 0, pitch: 0, bump: 0, squash: 0 };
  canvas.addEventListener('pointerdown', (e) => { dragX = e.clientX; speed = 0; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* sem captura */ } });
  canvas.addEventListener('pointermove', (e) => {
    if (dragX == null) return;
    const delta = (e.clientX - dragX) * 0.011;
    dragX = e.clientX; angle += delta; speed = delta * 30;
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, () => { dragX = null; rest = 2.5; });

  function update(dt) {
    const turn = document.getElementById('turn');
    // O mesmo id é usado no troféu do campeonato; só a garagem e o lobby informam o carro.
    const spec = turn && CARS.find((c) => c.id === turn.dataset.car);
    if (!spec) return;
    if (canvas.nextSibling !== turn) {
      turn.style.display = 'none';
      turn.parentNode.insertBefore(canvas, turn);
      turn.closest('.gstage, .lstage').classList.add('has3d');
    }
    const index = (Save.d.paint[spec.id] || 0) % spec.paints.length;
    const k = spec.id + ':' + index + (bmwReady() ? ':b' : '');
    if (k !== keyNow) {
      if (car) { scene.remove(car.group); car.dispose(); }
      car = createVehicle(spec, spec.paints[index]);
      scene.add(car.group);
      ringMat.color.setHex(spec.paints[index].acc);
      if (ringMat.color.getHSL({ h: 0, s: 0, l: 0 }).l < 0.2) ringMat.color.setHex(0xff5a1f);
      keyNow = k;
    }
    if (dragX == null) {
      // Depois de arrastar, o impulso morre e o giro lento volta.
      rest = Math.max(0, rest - dt);
      const goal = rest > 0 ? 0 : 0.45;
      speed += (goal - speed) * Math.min(1, dt * 2.2);
      angle += speed * dt;
    }
    car.group.rotation.y = angle;
    idle.steer = Math.sin(angle * 0.9) * 0.4;
    car.update(idle, dt, true);
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = renderer.getPixelRatio();
    if (!w || !h) return;
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Em telas estreitas a câmera recua para o carro caber inteiro.
      const far = Math.max(1, 1.55 / camera.aspect);
      camera.position.set(0, 16 * far, 45 * far);
      camera.lookAt(0, 2.4, 0);
      camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);
  }
  return { update };
}
