import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// Carros 3D feitos a partir de arquivos GLB de licença livre (créditos em assets/ASSETS.md). Cada carro tem aqui o que o
// arquivo chama de "tinta", faróis, lanternas e rodas. O modelo só carrega quando alguém pede o carro (garagem ou corrida);
// enquanto isso vale o modelo próprio de cars3d.js. O arquivo vai no pacote 3D (3d/assets/cars-extra).
const CONFIG = {
  // "Corsa Spider": cupê esportivo conversível (ferrari.glb, CC BY 4.0, vicent091036). Nome fictício no jogo.
  corsa: { file: 'assets/cars-extra/ferrari.glb', paint: ['Body_Color'], head: ['Projector_Glass'], tail: ['Taillight_Glass'], wheel: /^wheel_(f|r)[lr]$/i, front: /_f[lr]$/i, strip: /^$/ },
  // "Aurora X1": hipercarro conceito (CarConcept.glb, CC BY 4.0, Eric Chadwick / Darmstadt Graphics Group). Nome fictício no jogo.
  aurora: { file: 'assets/cars-extra/CarConcept.glb', paint: ['Paint 1 Carmine', 'Paint 2 Carmine'], head: ['Headlight'], tail: ['Brakelight'], wheel: /^Wheel(Front|Rear)[LR]$/, front: /Front/, strip: /^(BodyWindshieldWipers|InteriorSeatsFrame|InteriorRearPanels|Engine)/ },
};
const templates = new Map(), loading = new Map();
export const isGlbCar = (id) => !!CONFIG[id];
export const glbReady = (id) => templates.has(id);
export const glbState = () => [...templates.keys()].join(',');

function prepare(root, cfg) {
  // tira o que não aparece na pista (motor, painéis internos) para aliviar o desenho
  const drop = [];
  root.traverse((n) => { if (cfg.strip.test(n.name || '')) drop.push(n); });
  drop.forEach((n) => n.parent && n.parent.remove(n));
  root.updateMatrixWorld(true);
  // para onde aponta o nariz? compara as rodas da frente com as de trás
  const centres = { f: [], r: [] };
  root.traverse((n) => { if (cfg.wheel.test(n.name || '')) centres[cfg.front.test(n.name) ? 'f' : 'r'].push(new THREE.Box3().setFromObject(n).getCenter(new THREE.Vector3())); });
  const mean = (list) => list.reduce((s, v) => s + v.z, 0) / Math.max(1, list.length);
  const nose = mean(centres.f) >= mean(centres.r) ? 1 : -1;
  const rot = new THREE.Group(), norm = new THREE.Group();
  rot.rotation.y = nose > 0 ? 0 : Math.PI; rot.add(root); norm.add(rot); norm.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(norm), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  norm.position.set(-c.x, -box.min.y, -c.z);
  return { norm, length: size.z };
}

export function requestGlb(id) {
  const cfg = CONFIG[id];
  if (!cfg || templates.has(id)) return null;
  if (loading.has(id)) return loading.get(id);
  const draco = new DRACOLoader().setDecoderPath((window.dustlinePackBase || './') + 'draco/');
  const p = new GLTFLoader().setDRACOLoader(draco).loadAsync((window.dustlinePackBase || './') + cfg.file)
    .then((gltf) => { templates.set(id, prepare(gltf.scene, cfg)); window.dispatchEvent(new Event('glbcar')); })
    .catch((e) => { console.warn('Carro 3D indisponível: ' + id, e); })
    .finally(() => draco.dispose());
  loading.set(id, p);
  return p;
}

export function createGlbCar(spec, paint) {
  const cfg = CONFIG[spec.id], tpl = templates.get(spec.id);
  const scale = spec.L * 0.8 / tpl.length;
  const group = new THREE.Group(), model = new THREE.Group(), bodyGroup = new THREE.Group();
  model.rotation.y = Math.PI; model.scale.setScalar(scale);
  group.add(model); model.add(bodyGroup);
  const body = tpl.norm.clone(true);
  bodyGroup.add(body); model.updateMatrixWorld(true);

  // materiais próprios desta cópia: tinta e luzes
  const own = new Map(), tails = [], heads = [];
  body.traverse((n) => {
    if (!n.isMesh) return;
    n.castShadow = true; n.receiveShadow = true;
    const name = n.material.name;
    const isPaint = cfg.paint.includes(name), isTail = cfg.tail.includes(name), isHead = cfg.head.includes(name);
    if (!isPaint && !isTail && !isHead) return;
    if (!own.has(name)) {
      const m = n.material.clone();
      if (isPaint) m.color.setHex(paint.body);
      else { m.emissive = m.emissive || new THREE.Color(); m.emissive.setHex(isTail ? 0xff1c22 : 0xfff0c0); m.emissiveIntensity = isTail ? 0.15 : 0.1; (isTail ? tails : heads).push(m); }
      own.set(name, m);
    }
    n.material = own.get(name);
  });

  // rodas: cada uma vira um eixo que gira (e esterça, se for da frente)
  const wheels = [];
  const found = [];
  body.traverse((n) => { if (cfg.wheel.test(n.name || '')) found.push(n); });
  for (const node of found) {
    // a caixa vem em coordenadas do mundo (com escala e giro do modelo): converte para o espaço local do modelo
    const box = new THREE.Box3().setFromObject(node);
    const centre = model.worldToLocal(box.getCenter(new THREE.Vector3()));
    const hub = new THREE.Group(), steer = new THREE.Group(), spin = new THREE.Group();
    hub.position.copy(centre); hub.add(steer); steer.add(spin);
    model.add(hub); hub.updateMatrixWorld(true);
    spin.attach(node);
    wheels.push({ steer, spin, front: centre.z > 0, radius: (box.max.y - box.min.y) / 2 });
  }
  const r0 = (wheels[0] && wheels[0].radius) || 2;
  let angle = 0;
  return {
    group, id: spec.id,
    update(car, dt, lightsOn) {
      angle = (angle + (car.vf || 0) / r0 * dt) % (Math.PI * 2);
      for (const w of wheels) { w.spin.rotation.x = angle; w.steer.rotation.y = w.front ? -(car.steer || 0) * 0.5 : 0; }
      bodyGroup.rotation.z = (car.roll || 0) * 0.4;
      bodyGroup.rotation.x = (car.pitch || 0) * 0.3;
      bodyGroup.position.y = (-(car.squash || 0) * 0.6) / scale;
      const brake = car.brk > 0 || car.hb;
      for (const t of tails) t.emissiveIntensity = brake ? 2.2 : lightsOn ? 0.7 : 0.15;
      for (const h of heads) h.emissiveIntensity = lightsOn ? 1.1 : 0.1;
    },
    dispose() { for (const m of own.values()) m.dispose(); },
  };
}
