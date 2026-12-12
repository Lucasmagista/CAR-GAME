import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { createCar } from './cars3d.js';
import { isGlbCar, glbReady, glbState, requestGlb, createGlbCar } from './glbcars3d.js';

// BMW M4 Competition (carro 'volpe'): modelo escolhido pelo dono do jogo, em
// public/assets/bmw/m4.glb. O arquivo é comprimido com Draco, por isso precisa
// do decodificador em public/draco/. Fica só neste PC (ver AGENTS.md).
// Enquanto carrega, ou se o arquivo faltar, vale o modelo próprio de cars3d.js.

let template = null, loading = null;
export const bmwReady = () => !!template;
export { glbReady };
// muda quando o BMW ou qualquer carro GLB termina de carregar: as vitrines e a pista recriam o carro
export const carsState = () => (template ? 'b' : '') + glbState();

const SPIN = /Wheel\w*_(Rim|Tire|Rotor)/;
const CALIPER = /Calliper/;

// Separa os triângulos de uma geometria pelo grupo que "classify" devolver.
function splitTriangles(geometry, classify) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = flat.attributes.position, buckets = new Map();
  for (let i = 0; i < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const key = classify(x, z);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(i, i + 1, i + 2);
  }
  const out = new Map();
  for (const [key, list] of buckets) {
    const part = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(flat.attributes)) {
      const data = new Float32Array(list.length * attr.itemSize);
      list.forEach((from, to) => { for (let c = 0; c < attr.itemSize; c++) data[to * attr.itemSize + c] = attr.getComponent(from, c); });
      part.setAttribute(name, new THREE.BufferAttribute(data, attr.itemSize));
    }
    out.set(key, part);
  }
  return out;
}

// Junta o arquivo em carroceria + quatro rodas, já na orientação do jogo (+Z à frente).
function prepare(root) {
  root.updateMatrixWorld(true);
  const body = [], rolling = [], calipers = [], whole = new THREE.Box3();
  root.traverse((node) => {
    if (!node.isMesh) return;
    const name = node.material.name || '';
    if (name.startsWith('wire_')) return;
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
    geometry.computeBoundingBox();
    whole.union(geometry.boundingBox);
    const part = { geometry, material: node.material };
    (SPIN.test(name) ? rolling : CALIPER.test(name) ? calipers : body).push(part);
  });
  const centre = whole.getCenter(new THREE.Vector3()), size = whole.getSize(new THREE.Vector3());
  const move = (part) => part.geometry.translate(-centre.x, -whole.min.y, -centre.z);
  [...body, ...rolling, ...calipers].forEach(move);

  const wheels = [0, 1, 2, 3].map(() => ({ spin: [], fixed: [], box: new THREE.Box3() }));
  const quadrant = (x, z) => (z > 0 ? 2 : 0) + (x > 0 ? 1 : 0);
  for (const [list, field] of [[rolling, 'spin'], [calipers, 'fixed']]) {
    for (const part of list) {
      for (const [q, geometry] of splitTriangles(part.geometry, quadrant)) {
        wheels[q][field].push({ geometry, material: part.material });
        if (field === 'spin') { geometry.computeBoundingBox(); wheels[q].box.union(geometry.boundingBox); }
      }
    }
  }
  for (const wheel of wheels) {
    wheel.centre = wheel.box.getCenter(new THREE.Vector3());
    wheel.radius = (wheel.box.max.y - wheel.box.min.y) / 2;
    for (const p of [...wheel.spin, ...wheel.fixed]) p.geometry.translate(-wheel.centre.x, -wheel.centre.y, -wheel.centre.z);
  }
  return { body, wheels, length: size.z };
}

export function loadBmw() {
  if (loading) return loading;
  const draco = new DRACOLoader().setDecoderPath((window.dustlinePackBase || './') + 'draco/');
  loading = new GLTFLoader().setDRACOLoader(draco).loadAsync((window.dustlinePackBase || './') + 'assets/bmw/m4.glb')
    .then((gltf) => { template = prepare(gltf.scene); })
    .catch((error) => { console.warn('BMW M4 indisponível; usando o modelo próprio', error); })
    .finally(() => draco.dispose());
  return loading;
}

function createBmw(spec, paint) {
  const scale = spec.L * 0.8 / template.length;
  const group = new THREE.Group(), model = new THREE.Group(), bodyGroup = new THREE.Group();
  model.rotation.y = Math.PI;
  model.scale.setScalar(scale);
  group.add(model); model.add(bodyGroup);

  const own = new Map();
  const materialFor = (source) => {
    const name = source.name;
    if (name !== 'CSR2_CarPaint' && name !== 'GlassRed' && name !== 'CSR2_Light') return source;
    if (!own.has(name)) {
      const m = source.clone();
      if (name === 'CSR2_CarPaint') m.color.setHex(paint.body);
      else if (m.emissive) m.emissive.setHex(name === 'GlassRed' ? 0xff1c22 : 0xfff0c0);
      own.set(name, m);
    }
    return own.get(name);
  };
  const add = (parent, part) => {
    const mesh = new THREE.Mesh(part.geometry, materialFor(part.material));
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
  };
  template.body.forEach((part) => add(bodyGroup, part));

  const wheels = template.wheels.map((wheel) => {
    const hub = new THREE.Group(), steer = new THREE.Group(), spin = new THREE.Group();
    hub.position.copy(wheel.centre);
    hub.add(steer); steer.add(spin);
    wheel.spin.forEach((part) => add(spin, part));
    wheel.fixed.forEach((part) => add(steer, part));
    model.add(hub);
    return { steer, spin, front: wheel.centre.z > 0, radius: wheel.radius * scale };
  });

  const tail = own.get('GlassRed'), head = own.get('CSR2_Light');
  let angle = 0;
  return {
    group, id: spec.id,
    update(car, dt, lightsOn) {
      angle = (angle + (car.vf || 0) / (wheels[0].radius || 2) * dt) % (Math.PI * 2);
      for (const w of wheels) {
        w.spin.rotation.x = angle;
        w.steer.rotation.y = w.front ? -(car.steer || 0) * 0.5 : 0;
      }
      bodyGroup.rotation.z = (car.roll || 0) * 0.4;
      bodyGroup.rotation.x = (car.pitch || 0) * 0.3;
      bodyGroup.position.y = (-(car.squash || 0) * 0.6) / scale;
      if (tail) tail.emissiveIntensity = car.brk > 0 || car.hb ? 2.2 : lightsOn ? 0.7 : 0.15;
      if (head) head.emissiveIntensity = lightsOn ? 1.1 : 0.1;
    },
    // As geometrias são do molde e continuam vivas; só as cópias de material saem.
    dispose() { for (const m of own.values()) m.dispose(); },
  };
}

export function createVehicle(spec, paint) {
  if (isGlbCar(spec.id)) { if (glbReady(spec.id)) return createGlbCar(spec, paint); requestGlb(spec.id); }
  return spec.id === 'volpe' && template ? createBmw(spec, paint) : createCar(spec, paint);
}
