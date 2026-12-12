import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// Modelos próprios dos seis carros do jogo. Nada é baixado: a carroceria é um
// perfil lateral extrudado e afinado, com as cores e a pintura do carro 2D.
// Coordenadas do modelo: +Z é a frente, +Y para cima, +X o lado esquerdo.

// "top" é a linha superior (posição no comprimento, altura). Sobre cada eixo ela
// precisa ter ao menos 2 × raio da roda + 0,6 para o para-lama caber na carroceria.
export const SHAPES = {
  pikku: { y0: 1.3, belt: 4.3, roof: 7.7, wheel: 1.9, top: [[0, 3.7], [0.035, 4.4], [0.22, 4.5], [0.63, 4.4], [0.8, 4.45], [0.9, 4.0], [0.97, 3.45], [1, 2.7]], cab: [0.035, 0.1, 0.5, 0.67], rim: 0xdedfe4, spokes: 4, flare: 0.22 },
  volpe: { y0: 1.15, belt: 4.1, roof: 6.5, wheel: 1.9, top: [[0, 3.5], [0.04, 4.3], [0.23, 4.45], [0.34, 4.3], [0.65, 4.1], [0.74, 4.38], [0.82, 4.4], [0.9, 3.7], [0.97, 2.95], [1, 2.2]], cab: [0.16, 0.34, 0.51, 0.69], rim: 0xc9ccd4, spokes: 10, flare: 0.28 },
  tundra: { y0: 2.1, belt: 5.7, roof: 9.5, wheel: 2.45, top: [[0, 5.2], [0.025, 5.75], [0.66, 5.75], [0.93, 5.45], [0.985, 4.8], [1, 3.8]], cab: [0.025, 0.055, 0.58, 0.69], rim: 0x8d9099, spokes: 6, flare: 0.55 },
  kestrel: { y0: 1.2, belt: 4.15, roof: 7.0, wheel: 1.9, top: [[0, 3.5], [0.045, 4.35], [0.21, 4.5], [0.64, 4.2], [0.74, 4.42], [0.81, 4.42], [0.9, 3.75], [0.975, 3.0], [1, 2.2]], cab: [0.14, 0.27, 0.51, 0.68], rim: 0xe3b23a, spokes: 6, flare: 0.5 },
  sabre: { y0: 1.05, belt: 4.0, roof: 6.4, wheel: 1.95, top: [[0, 3.6], [0.03, 4.45], [0.23, 4.65], [0.34, 4.4], [0.62, 4.05], [0.74, 4.5], [0.82, 4.55], [0.9, 3.6], [0.975, 2.55], [1, 1.85]], cab: [0.34, 0.45, 0.58, 0.75], rim: 0xf1f1f3, spokes: 5, flare: 0.65 },
  // reservas enquanto o modelo GLB (glbcars3d.js) carrega ou se o pacote 3D não tiver o arquivo
  corsa: { y0: 1.05, belt: 4.0, roof: 6.4, wheel: 1.95, top: [[0, 3.6], [0.03, 4.45], [0.23, 4.65], [0.34, 4.4], [0.62, 4.05], [0.74, 4.5], [0.82, 4.55], [0.9, 3.6], [0.975, 2.55], [1, 1.85]], cab: [0.34, 0.45, 0.58, 0.75], rim: 0xe8e9ee, spokes: 5, flare: 0.65 },
  aurora: { y0: 1.05, belt: 4.0, roof: 6.4, wheel: 1.95, top: [[0, 3.6], [0.03, 4.45], [0.23, 4.65], [0.34, 4.4], [0.62, 4.05], [0.74, 4.5], [0.82, 4.55], [0.9, 3.6], [0.975, 2.55], [1, 1.85]], cab: [0.34, 0.45, 0.58, 0.75], rim: 0x2a2c33, spokes: 5, flare: 0.65 },
  hopper: { y0: 2.0, belt: 4.6, roof: 8.6, wheel: 2.85, buggy: true, rim: 0xb9bcc6, spokes: 5 },
};
const STYLE = { side: 1, band: 2, center: 3, twin: 4, split: 5 };

const shared = {};
function mat(key, make) { return shared[key] || (shared[key] = make()); }
const darkMat = () => mat('dark', () => new THREE.MeshStandardMaterial({ color: 0x17181d, roughness: 0.72, metalness: 0.25 }));
const tyreMat = () => mat('tyre', () => new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.93 }));
const glassMat = () => mat('glass', () => new THREE.MeshPhysicalMaterial({ color: 0x0f1c2b, roughness: 0.05, metalness: 0.65, clearcoat: 1, envMapIntensity: 1.6 }));
const chromeMat = () => mat('chrome', () => new THREE.MeshStandardMaterial({ color: 0xcfd3da, roughness: 0.22, metalness: 0.95 }));
const discMat = () => mat('disc', () => new THREE.MeshStandardMaterial({ color: 0x6b6e76, roughness: 0.45, metalness: 0.8 }));
const caliperMat = () => mat('caliper', () => new THREE.MeshStandardMaterial({ color: 0xd22f2a, roughness: 0.4 }));
const flapMat = () => mat('flap', () => new THREE.MeshStandardMaterial({ color: 0xc23a30, roughness: 0.8, side: THREE.DoubleSide }));

// Pintura com as faixas da versão 2D, calculada por posição na carroceria.
function paintMaterial(paint, dims) {
  const m = new THREE.MeshPhysicalMaterial({ color: paint.body, roughness: 0.34, metalness: 0.22, clearcoat: 1, clearcoatRoughness: 0.07 });
  const u = {
    uAcc: { value: new THREE.Color(paint.acc) },
    uAcc2: { value: new THREE.Color(paint.acc2 != null ? paint.acc2 : paint.acc) },
    uStyle: { value: STYLE[paint.style] || 0 },
    uDim: { value: new THREE.Vector4(dims.L, dims.W, dims.y0, dims.belt) },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCarP; varying vec3 vCarN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarP = position; vCarN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCarP; varying vec3 vCarN; uniform vec3 uAcc; uniform vec3 uAcc2; uniform int uStyle; uniform vec4 uDim;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float L = uDim.x, W = uDim.y, y0 = uDim.z, belt = uDim.w;
        float ax = abs(vCarP.x), y = vCarP.y, z = vCarP.z;
        bool top = vCarN.y > 0.55;
        bool side = abs(vCarN.x) > 0.55;
        float h = (y - y0) / max(0.1, belt - y0);
        if (uStyle == 1) { if (side && h > 0.30 && h < 0.52) diffuseColor.rgb = uAcc; if (side && h >= 0.56 && h < 0.70 && z < L * 0.1) diffuseColor.rgb = uAcc2; }
        else if (uStyle == 2) { if (z > L * 0.19 && z < L * 0.30) diffuseColor.rgb = uAcc; }
        else if (uStyle == 3) { if (top && ax < W * 0.12) diffuseColor.rgb = uAcc; else if (top && ax < W * 0.19) diffuseColor.rgb = uAcc2; }
        else if (uStyle == 4) { if (top && ax > W * 0.08 && ax < W * 0.23) diffuseColor.rgb = uAcc; }
        else if (uStyle == 5) { float lim = -L * 0.12 + (y - y0) * 1.25; if (z < lim) diffuseColor.rgb = uAcc; else if (z < lim + 0.9) diffuseColor.rgb = uAcc * 1.35 + 0.03; }
        if (h < 0.13 && vCarN.y < 0.4) diffuseColor.rgb = vec3(0.012, 0.012, 0.016);
      }`);
  };
  m.customProgramCacheKey = () => 'dustline-paint';
  return m;
}

const smooth = (a, b, v) => { const t = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Liga uma lista de pontos com segmentos curtos para a afinação ficar suave.
function densify(points, step = 0.7) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i], [bx, by] = points[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 0; k < n; k++) out.push(new THREE.Vector2(ax + (bx - ax) * k / n, ay + (by - ay) * k / n));
  }
  out.push(new THREE.Vector2(...points[points.length - 1]));
  return out;
}

// Extruda um perfil (x = comprimento, y = altura) pela largura e ajusta os vértices.
function extrudeProfile(points, width, bevel, shapeX) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points), {
    depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelOffset: -bevel * 0.8, bevelSegments: 3, curveSegments: 12,
  });
  g.rotateY(-Math.PI / 2);
  g.translate(width / 2 - bevel, 0, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * shapeX(p.getY(i), p.getZ(i)));
  g.deleteAttribute('uv');
  const out = toCreasedNormals(g, Math.PI / 4.2);
  g.dispose();
  return out;
}

function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (parent, material, sx, sy, sz, x, y, z) => mesh(new THREE.BoxGeometry(sx, sy, sz), material, parent, x, y, z);
function strut(parent, material, a, b, r) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va);
  const m = mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), material, parent);
  m.position.copy(va).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

function makeWheel(R, width, rimColor, spokes, knobby) {
  const hub = new THREE.Group(), steer = new THREE.Group(), spin = new THREE.Group();
  hub.add(steer); steer.add(spin);
  const w2 = width / 2;
  const profile = [[R * 0.6, -w2 * 0.86], [R * 0.86, -w2], [R * 0.97, -w2 * 0.72], [R, -w2 * 0.4], [R, w2 * 0.4], [R * 0.97, w2 * 0.72], [R * 0.86, w2], [R * 0.6, w2 * 0.86]].map(p => new THREE.Vector2(...p));
  const tyre = new THREE.LatheGeometry(profile, 28);
  tyre.rotateZ(Math.PI / 2);
  mesh(tyre, tyreMat(), spin);
  if (knobby) {
    const blocks = [];
    for (let i = 0; i < 16; i++) {
      const b = new THREE.BoxGeometry(width * 0.92, R * 0.11, R * 0.2);
      b.translate(0, R, 0); b.rotateX(i / 16 * Math.PI * 2); blocks.push(b);
    }
    mesh(mergeGeometries(blocks), tyreMat(), spin);
  }
  const rim = new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.28, metalness: 0.88 });
  const barrel = new THREE.CylinderGeometry(R * 0.62, R * 0.62, width * 0.7, 24, 1, true);
  barrel.rotateZ(Math.PI / 2);
  mesh(barrel, darkMat(), spin);
  for (const side of [-1, 1]) {
    const parts = [];
    const ring = new THREE.TorusGeometry(R * 0.6, R * 0.07, 8, 28);
    ring.rotateY(Math.PI / 2); ring.translate(side * w2 * 0.82, 0, 0); parts.push(ring);
    for (let i = 0; i < spokes; i++) {
      const s = new THREE.BoxGeometry(width * 0.12, R * 0.52, R * (spokes > 7 ? 0.09 : 0.17));
      s.translate(side * w2 * 0.8, R * 0.34, 0); s.rotateX(i / spokes * Math.PI * 2); parts.push(s);
    }
    const cap = new THREE.CylinderGeometry(R * 0.16, R * 0.16, width * 0.2, 12);
    cap.rotateZ(Math.PI / 2); cap.translate(side * w2 * 0.86, 0, 0); parts.push(cap);
    mesh(mergeGeometries(parts), rim, spin);
  }
  const disc = new THREE.CylinderGeometry(R * 0.46, R * 0.46, width * 0.16, 20);
  disc.rotateZ(Math.PI / 2);
  mesh(disc, discMat(), spin);
  box(steer, caliperMat(), width * 0.3, R * 0.28, R * 0.3, 0, R * 0.24, -R * 0.3);
  return { hub, steer, spin, rim };
}

function decal(text, number, bg) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 112;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 112);
  g.fillStyle = '#ff5a1f'; g.fillRect(0, 0, 256, 20);
  g.fillStyle = '#15171c';
  g.font = '900 78px "Saira Extra Condensed", Impact, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(number, 66, 70);
  g.font = '800 34px "Saira Extra Condensed", Impact, sans-serif';
  g.fillText(text, 180, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
}

export function createCar(spec, paint) {
  const shape = SHAPES[spec.id] || SHAPES.volpe;
  const L = spec.L * 0.8, W = spec.W * 0.76;
  const group = new THREE.Group(), model = new THREE.Group(), bodyGroup = new THREE.Group();
  model.rotation.y = Math.PI;
  group.add(model); model.add(bodyGroup);
  const head = new THREE.MeshStandardMaterial({ color: 0xf6f4e6, emissive: 0xfff0b8, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.4 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x8c0f14, emissive: 0xff1c22, emissiveIntensity: 0.35, roughness: 0.2 });
  const accent = new THREE.MeshPhysicalMaterial({ color: paint.acc, roughness: 0.35, metalness: 0.2, clearcoat: 1 });
  const wheels = [];
  const R = shape.wheel;
  const zOf = (u) => (u - 0.5) * L;
  const zRear = zOf((spec.wr + 2.8) / spec.L), zFront = zOf((spec.wf + 2.5) / spec.L);

  if (shape.buggy) buildBuggy(bodyGroup, { spec, shape, paint, L, W, zRear, zFront, head, tail, accent });
  else buildShell(bodyGroup, { spec, shape, paint, L, W, zOf, zRear, zFront, head, tail, accent });

  const tyreW = spec.buggy ? 2.5 : spec.wide ? 2.3 : 1.85;
  for (const [z, front] of [[zRear, false], [zFront, true]]) for (const side of [-1, 1]) {
    const w = makeWheel(R, tyreW, shape.rim, shape.spokes, spec.buggy || spec.id === 'tundra');
    w.hub.position.set(side * (W / 2 - tyreW * (spec.buggy ? -0.15 : 0.44)), R, z);
    w.front = front;
    model.add(w.hub); wheels.push(w);
  }

  let spinAngle = 0;
  return {
    group, id: spec.id,
    // Gira e esterça as rodas, inclina a carroceria e acende freio e faróis.
    update(car, dt, lightsOn) {
      spinAngle = (spinAngle + (car.vf || 0) / R * dt) % (Math.PI * 2);
      for (const w of wheels) {
        w.spin.rotation.x = spinAngle;
        w.steer.rotation.y = w.front ? -(car.steer || 0) * 0.5 : 0;
      }
      const squash = (car.squash || 0) * 0.6;
      bodyGroup.rotation.z = (car.roll || 0) * 0.55;
      bodyGroup.rotation.x = (car.pitch || 0) * 0.45;
      bodyGroup.position.y = -squash + (car.bump ? (Math.random() - 0.5) * car.bump * 0.22 : 0);
      tail.emissiveIntensity = car.brk > 0 || car.hb ? 2.6 : lightsOn ? 0.9 : 0.3;
      head.emissiveIntensity = lightsOn ? 2.4 : 0.35;
    },
    dispose() {
      group.traverse((node) => {
        if (!node.isMesh) return;
        node.geometry.dispose();
        const m = node.material;
        if (!Object.values(shared).includes(m)) { if (m.map) m.map.dispose(); m.dispose(); }
      });
    },
  };
}

function buildShell(group, o) {
  const { spec, shape, paint, L, W, zOf, zRear, zFront, head, tail, accent } = o;
  const { y0, belt, roof, wheel: R, flare } = shape;
  const dims = { L, W, y0, belt };
  const body = paintMaterial(paint, dims);
  const dark = darkMat(), glass = glassMat();
  const arch = R + 0.28;
  const topAt = (u) => {
    const t = shape.top, i = Math.max(1, t.findIndex(p => p[0] >= u));
    return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (u - t[i - 1][0]) / (t[i][0] - t[i - 1][0]);
  };

  // Carroceria: fundo com caixas de roda, depois a linha superior de trás para a frente.
  const outline = [[-L / 2, y0 + 0.35], [-L / 2 + 0.5, y0]];
  for (const cz of [zRear, zFront]) {
    const t0 = Math.asin(THREE.MathUtils.clamp((y0 - R) / arch, -1, 1));
    for (let k = 0; k <= 14; k++) {
      const a = (Math.PI - t0) + (t0 - (Math.PI - t0)) * k / 14;
      outline.push([cz + Math.cos(a) * arch, R + Math.sin(a) * arch]);
    }
  }
  outline.push([L / 2 - 0.55, y0], [L / 2, y0 + 0.5]);
  for (let i = shape.top.length - 1; i >= 0; i--) outline.push([zOf(shape.top[i][0]), shape.top[i][1]]);
  outline.push([-L / 2, y0 + 0.35]);

  const noseTuck = spec.id === 'tundra' ? 0.08 : spec.id === 'pikku' ? 0.14 : 0.2;
  const widthAt = (y, z) => {
    const nose = noseTuck * smooth(zFront + arch * 0.55, L * 0.52, z);
    const rear = 0.09 * smooth(-zRear + arch * 0.55, L * 0.52, -z);
    const shoulder = 0.07 * smooth(belt - 1.3, belt + 0.2, y);
    const waist = 0.035 * Math.max(0, 1 - Math.abs(z - (zRear + zFront) / 2) / (L * 0.22));
    return 1 - nose - rear - shoulder - waist;
  };
  mesh(extrudeProfile(densify(outline), W, 0.75, widthAt), body, group);
  // Fundo escuro dentro das caixas de roda
  box(group, dark, W * 0.64, belt - y0 - 0.9, L * 0.9, 0, (belt + y0) / 2 - 0.45, 0);
  for (const z of [zRear, zFront]) strut(group, dark, [-W * 0.4, R, z], [W * 0.4, R, z], 0.3);

  // Para-lamas alargados
  for (const cz of [zRear, zFront]) for (const side of [-1, 1]) {
    const t = new THREE.TorusGeometry(arch + 0.05, 0.2 + flare * 0.35, 8, 24, Math.PI);
    t.rotateY(Math.PI / 2);
    t.scale(0.7 + flare, 1, 1);
    mesh(t, spec.wide || spec.id === 'kestrel' ? body : dark, group, side * (W / 2 * widthAt(R + 1, cz) - 0.12), R, cz);
  }

  // Cabine envidraçada com teto pintado e colunas
  const [bz0, rz0, rz1, bz1] = shape.cab.map(zOf);
  const base = belt - 0.35;
  const cabinWidth = W * 0.86;
  const tumble = (y) => 1 - 0.2 * smooth(base, roof + 0.2, y);
  mesh(extrudeProfile(densify([[bz0, base], [rz0, roof - 0.25], [rz1, roof - 0.25], [bz1, base], [bz0, base]]), cabinWidth, 0.45, tumble), glass, group);
  const roofShape = densify([[rz0 - 0.35, roof - 0.5], [rz0 + 0.25, roof + 0.02], [(rz0 + rz1) / 2, roof + 0.22], [rz1 - 0.2, roof + 0.02], [rz1 + 0.4, roof - 0.5], [rz0 - 0.35, roof - 0.5]], 0.5);
  mesh(extrudeProfile(roofShape, cabinWidth * 0.81, 0.35, () => 1), body, group);
  const halfBase = cabinWidth / 2 * tumble(base + 0.4) - 0.1, halfTop = cabinWidth / 2 * tumble(roof - 0.3) - 0.1;
  const midZ = (rz0 + rz1) / 2;
  for (const s of [-1, 1]) {
    strut(group, body, [s * halfBase, base + 0.25, bz1 - 0.15], [s * halfTop, roof - 0.28, rz1 + 0.12], 0.24);
    strut(group, body, [s * halfBase, base + 0.25, bz0 + 0.15], [s * halfTop, roof - 0.28, rz0 - 0.12], spec.id === 'pikku' || spec.id === 'tundra' ? 0.42 : 0.3);
    strut(group, dark, [s * halfBase, base + 0.25, midZ - 0.2], [s * halfTop, roof - 0.28, midZ - 0.1], 0.19);
    strut(group, chromeMat(), [s * (halfBase + 0.06), belt + 0.06, bz0 + 0.4], [s * (halfBase + 0.06), belt - 0.06, bz1 - 0.4], 0.09);
    // Retrovisor
    strut(group, dark, [s * halfBase, belt + 0.1, bz1 - 0.75], [s * (W / 2 + 0.35), belt + 0.4, bz1 - 0.9], 0.14);
    box(group, body, 0.85, 0.72, 0.6, s * (W / 2 + 0.55), belt + 0.5, bz1 - 0.9);
  }

  // Frente
  const frontY = shape.top[shape.top.length - 1][1], frontHalf = W / 2 * widthAt(frontY, L / 2);
  for (const s of [-1, 1]) {
    box(group, dark, frontHalf * 0.66, 0.9, 0.3, s * frontHalf * 0.56, frontY - 0.32, L / 2 - 0.06);
    box(group, head, frontHalf * 0.5, 0.52, 0.34, s * frontHalf * 0.56, frontY - 0.3, L / 2 + 0.02);
  }
  box(group, dark, frontHalf * 1.05, Math.max(0.5, frontY - y0 - 1.15), 0.28, 0, (frontY + y0) / 2 - 0.45, L / 2 + 0.01);
  box(group, dark, frontHalf * 2.04, 0.34, 1.3, 0, y0 + 0.12, L / 2 - 0.35);
  if (spec.id !== 'tundra') for (const x of [-1.9, -0.65, 0.65, 1.9]) {
    // Faróis auxiliares de rali
    const lampZ = zOf(0.91);
    const lampY = topAt(0.91) + 0.34;
    const can = new THREE.CylinderGeometry(0.52, 0.45, 0.55, 14); can.rotateX(Math.PI / 2);
    mesh(can, dark, group, x, lampY, lampZ);
    const lens = new THREE.CircleGeometry(0.43, 14);
    mesh(lens, head, group, x, lampY, lampZ + 0.29);
  }

  // Traseira
  const rearY = shape.top[0][1], rearHalf = W / 2 * widthAt(rearY, -L / 2);
  for (const s of [-1, 1]) box(group, tail, rearHalf * 0.55, 0.62, 0.3, s * rearHalf * 0.62, rearY - 0.35, -L / 2 - 0.02);
  box(group, mat('plate', () => new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: 0.85, envMapIntensity: 0.3 })), 2.3, 0.7, 0.16, 0, rearY - 1.25, -L / 2 - 0.02);
  // Tampa traseira: friso escuro entre as lanternas e terceira luz de freio
  box(group, dark, rearHalf * 0.66, 0.62, 0.2, 0, rearY - 0.35, -L / 2 - 0.01);
  box(group, tail, 1.5, 0.22, 0.24, 0, belt + 0.12, -L / 2 + 0.2);
  box(group, dark, rearHalf * 1.9, 0.6, 0.9, 0, y0 + 0.3, -L / 2 + 0.3);
  for (const x of [-rearHalf * 0.6, -rearHalf * 0.6 + 1]) {
    const pipe = new THREE.CylinderGeometry(0.34, 0.34, 1, 12); pipe.rotateX(Math.PI / 2);
    mesh(pipe, discMat(), group, x, y0 + 0.28, -L / 2 - 0.15);
  }
  for (const s of [-1, 1]) box(group, flapMat(), 1.7, 1.55, 0.14, s * (W / 2 - 0.75), y0 - 0.25, zRear - arch - 0.15);

  // Aerofólios e acessórios
  if (spec.spoiler === 'lip') box(group, accent, cabinWidth * 0.8, 0.3, 1.6, 0, roof - 0.12, rz0 - 0.75);
  if (spec.spoiler === 'duck') { const d = box(group, body, rearHalf * 1.85, 0.32, 1.5, 0, rearY + 0.78, -L / 2 + 0.75); d.rotation.x = 0.2; }
  if (spec.spoiler === 'wing' || spec.spoiler === 'bigwing') {
    const big = spec.spoiler === 'bigwing';
    const wy = big ? roof - 0.25 : roof - 0.9, wz = -L / 2 + (big ? 1.5 : 1.25), span = W * (big ? 1.03 : 0.96);
    const blade = box(group, accent, span, 0.28, big ? 2.7 : 2.0, 0, wy, wz); blade.rotation.x = 0.13;
    for (const s of [-1, 1]) {
      box(group, dark, 0.2, big ? 1.7 : 1.2, big ? 3 : 2.3, s * span / 2, wy - 0.05, wz);
      strut(group, dark, [s * W * 0.27, belt, wz + 0.7], [s * W * 0.27, wy - 0.1, wz + 0.15], 0.2);
    }
  }
  if (spec.scoop) {
    box(group, body, 2.5, 0.7, 2, 0, roof + 0.45, rz1 - 1.1);
    box(group, dark, 2.1, 0.45, 0.12, 0, roof + 0.47, rz1 - 0.07);
  }
  if (spec.wide) for (const s of [-1, 1]) box(group, dark, 0.35, 1.2, 2.6, s * W / 2 * widthAt(belt - 1, -1.4), belt - 1.2, zRear + arch + 1.35);
  if (spec.spoiler === 'rack') {
    const ry = roof + 0.75;
    for (const s of [-1, 1]) {
      strut(group, dark, [s * W * 0.3, ry, rz0 + 0.2], [s * W * 0.3, ry, rz1 - 0.2], 0.17);
      for (const z of [rz0 + 0.5, midZ, rz1 - 0.5]) strut(group, dark, [s * W * 0.3, roof, z], [s * W * 0.3, ry, z], 0.14);
    }
    for (let i = 0; i <= 4; i++) { const z = rz0 + 0.3 + (rz1 - rz0 - 0.6) * i / 4; strut(group, dark, [-W * 0.3, ry, z], [W * 0.3, ry, z], 0.1); }
    const spare = new THREE.TorusGeometry(1.6, 0.65, 10, 24); spare.rotateX(Math.PI / 2);
    mesh(spare, tyreMat(), group, 0, ry + 0.7, rz0 + 2.6);
    for (const x of [-2.4, -0.8, 0.8, 2.4]) box(group, head, 1.05, 0.65, 0.35, x, ry + 0.45, rz1 - 0.15);
    // Quebra-mato
    for (const x of [-1.9, 1.9]) strut(group, chromeMat(), [x, y0 + 0.2, L / 2 + 0.55], [x, frontY + 0.15, L / 2 + 0.55], 0.24);
    for (const y of [y0 + 0.65, frontY - 0.1]) strut(group, chromeMat(), [-W * 0.36, y, L / 2 + 0.55], [W * 0.36, y, L / 2 + 0.55], 0.24);
  }

  // Número nas portas e no teto
  const number = String(({ pikku: 12, volpe: 23, tundra: 47, kestrel: 7, sabre: 4 })[spec.id] || 9);
  const plate = decal('DUSTLINE', number, '#f7f5ee');
  const doorZ = (zRear + zFront) / 2 - 0.2, doorY = (belt + y0) / 2 + 0.15;
  for (const s of [-1, 1]) {
    const p = mesh(new THREE.PlaneGeometry(4.6, 2), plate, group, s * (W / 2 * widthAt(doorY, doorZ) + 0.1), doorY, doorZ);
    p.rotation.y = s * Math.PI / 2;
    p.castShadow = false;
  }
}

function buildBuggy(group, o) {
  const { shape, paint, L, W, zRear, zFront, head, tail, accent } = o;
  const body = paintMaterial(paint, { L, W, y0: shape.y0, belt: shape.belt });
  const dark = darkMat();
  const tube = new THREE.MeshStandardMaterial({ color: 0x2c2d35, roughness: 0.35, metalness: 0.8 });
  const w = W * 0.62;
  const tub = densify([[-L * 0.3, 1.9], [L * 0.36, 1.9], [L * 0.5, 2.9], [L * 0.46, 3.5], [L * 0.18, 4.5], [L * 0.12, 3.7], [-L * 0.26, 3.9], [-L * 0.34, 3.0], [-L * 0.3, 1.9]]);
  mesh(extrudeProfile(tub, w, 0.55, (y, z) => 1 - 0.28 * smooth(L * 0.15, L * 0.5, z)), body, group);
  box(group, accent, w * 0.5, 0.18, L * 0.16, 0, 4.08, L * 0.33).rotation.x = 0.28;
  // Motor traseiro
  box(group, discMat(), w * 0.72, 2, 4, 0, 3.4, -L * 0.37);
  box(group, chromeMat(), w * 0.5, 0.7, 2.4, 0, 4.7, -L * 0.37);
  for (const x of [-1.1, 1.1]) {
    const pipe = new THREE.CylinderGeometry(0.4, 0.4, 2.6, 12); pipe.rotateX(Math.PI / 2);
    mesh(pipe, chromeMat(), group, x, 4.1, -L * 0.52);
    box(group, tail, 0.8, 0.5, 0.3, x * 2.2, 3.2, -L * 0.47);
  }
  // Bancos e piloto
  for (const x of [-1.6, 1.6]) box(group, dark, 2.2, 3, 0.8, x, 4.7, -L * 0.15);
  box(group, accent, 2.1, 2.3, 1.3, 1.6, 4.9, -L * 0.08);
  mesh(new THREE.SphereGeometry(1.05, 18, 14), body, group, 1.6, 6.8, -L * 0.07);
  box(group, glassMat(), 1.5, 0.55, 0.35, 1.6, 6.85, -L * 0.07 + 0.92);
  // Gaiola
  const top = shape.roof, hx = w * 0.52;
  for (const s of [-1, 1]) {
    const x = s * hx;
    strut(group, tube, [x, 3.6, L * 0.17], [x * 0.9, top, L * 0.04], 0.34);
    strut(group, tube, [x * 0.9, top, L * 0.04], [x * 0.9, top, -L * 0.2], 0.34);
    strut(group, tube, [x * 0.9, top, -L * 0.2], [x, 3.6, -L * 0.44], 0.34);
    strut(group, tube, [x * 0.9, top, -L * 0.2], [x, 2.4, -L * 0.2], 0.3);
    strut(group, tube, [x * 1.25, 2.1, -L * 0.28], [x * 1.25, 2.1, L * 0.3], 0.3);
    // Braços de suspensão
    for (const z of [zRear, zFront]) {
      strut(group, tube, [s * w * 0.45, 3.4, z], [s * (W / 2 + 0.2), 2.9, z], 0.24);
      strut(group, chromeMat(), [s * w * 0.42, 5, z - 0.4], [s * (W / 2 - 0.5), 3, z], 0.3);
    }
  }
  for (const z of [L * 0.04, -L * 0.2]) strut(group, tube, [-hx * 0.9, top, z], [hx * 0.9, top, z], 0.34);
  strut(group, tube, [-w * 0.45, 2.7, L * 0.52], [w * 0.45, 2.7, L * 0.52], 0.34);
  box(group, accent, hx * 1.75, 0.25, L * 0.22, 0, top + 0.3, -L * 0.08);
  for (const x of [-2.1, -0.7, 0.7, 2.1]) box(group, head, 0.95, 0.65, 0.5, x, top + 0.6, L * 0.045);
  for (const x of [-1.2, 1.2]) box(group, head, 1.1, 0.5, 0.3, x, 3.05, L * 0.505);
  const plate = decal('DUSTLINE', '33', '#f7f5ee');
  for (const s of [-1, 1]) {
    const p = mesh(new THREE.PlaneGeometry(4, 1.75), plate, group, s * (w / 2 + 0.08), 2.95, -L * 0.04);
    p.rotation.y = s * Math.PI / 2;
  }
}
