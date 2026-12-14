/* global hash2, trackQuery, lakeAt, riverAt */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { visibleObjects } from './world3d.js';
import { smoothParts, roundVoxels } from './smooth3d.js';

// Os objetos ficam nas posições do mapa 2D. Árvores, arbustos e pedras ganham
// formas arredondadas com o tamanho e as cores do volume original; casas,
// pessoas, animais e placas continuam em voxel, que é a identidade do jogo.

const RADIUS = 600, CAPACITY = 900;

export function familyOf(name) {
  if (/^barebirch/.test(name)) return 'bare';
  if (/^(stonepine|acacia)/.test(name)) return 'umbrella';
  if (/^(pine|spruce|snowspruce|snowpine|sitka|cedar)/.test(name)) return 'conifer';
  if (/^(cypress|poplar)/.test(name)) return 'column';
  if (/^(birch|oak|olive|sakura|maple|baobab)/.test(name)) return 'broad';
  if (/^palm/.test(name)) return 'palm';
  if (/^(bush|berry|gorse|heather|drybush|hedge$|snowdrift)/.test(name)) return name === 'hedge' ? 'voxel' : 'bush';
  if (/^(savgrass|dunegrass|fern|agave)/.test(name)) return 'grass';
  if (/^(boulder|rock_|redrock|sandrock|snowrock|kopje)/.test(name)) return 'rock';
  return 'voxel';
}

// Cores e dimensões lidas do volume voxel que o 2D desenha.
function measure(v) {
  let top = 0, minX = v.sx, maxX = 0, minY = v.sy, maxY = 0;
  const leaves = [], trunk = [], snow = [];
  for (let z = 0; z < v.sz; z++) for (let y = 0; y < v.sy; y++) for (let x = 0; x < v.sx; x++) {
    if (!v.get(x, y, z)) continue;
    const c = v.col(x, y, z);
    top = Math.max(top, z + 1);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x + 1);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y + 1);
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    if (r > 200 && g > 210 && b > 220) snow.push(c);
    else (z < v.sz * 0.22 ? trunk : leaves).push(c);
  }
  const pick = (list, f, fallback) => {
    if (!list.length) return fallback;
    const sorted = list.slice().sort((a, b) => lum(a) - lum(b));
    return sorted[Math.floor((sorted.length - 1) * f)];
  };
  const lum = (c) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;
  const all = leaves.length ? leaves : trunk.length ? trunk : snow;
  return {
    h: top, r: Math.max(maxX - minX, maxY - minY) / 2,
    dark: pick(all, 0.15, 0x2f6a38), mid: pick(all, 0.5, 0x468841), light: pick(all, 0.85, 0x66a852),
    trunk: pick(trunk, 0.5, 0x6b4a30), snowy: snow.length > all.length * 0.12,
  };
}

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
}
const colour = new THREE.Color();
function tint(geometry, hex, jitter = 0, random = Math.random) {
  const n = geometry.attributes.position.count, data = new Float32Array(n * 3);
  colour.setHex(hex);
  for (let i = 0; i < n; i += 3) {
    const k = 1 + (random() - 0.5) * jitter;
    for (let j = 0; j < 3 && i + j < n; j++) { data[(i + j) * 3] = colour.r * k; data[(i + j) * 3 + 1] = colour.g * k; data[(i + j) * 3 + 2] = colour.b * k; }
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return geometry;
}
const flat = (g) => { const out = g.index ? g.toNonIndexed() : g; out.deleteAttribute('uv'); out.computeVertexNormals(); if (out !== g) g.dispose(); return out; };

// Esfera irregular: serve de copa, arbusto e pedra.
function blob(rx, ry, rz, x, y, z, hex, random, detail = 1, rough = 0.28) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + (random() - 0.5) * rough * 2;
    p.setXYZ(i, p.getX(i) * rx * k, p.getY(i) * ry * k, p.getZ(i) * rz * k);
  }
  g.translate(x, y, z);
  return tint(flat(g), hex, 0.16, random);
}
function trunkGeo(r0, r1, h, hex, random, lean = 0) {
  const g = new THREE.CylinderGeometry(r1, r0, h, 7, 3, true);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + lean * (p.getY(i) / h) ** 2);
  return tint(flat(g), hex, 0.2, random);
}

function treeGeometry(name, m, seed) {
  const random = rng(seed), parts = [];
  const fam = familyOf(name), h = m.h, r = Math.max(2, m.r);
  if (fam === 'conifer') {
    parts.push(trunkGeo(r * 0.16, r * 0.1, h * 0.45, m.trunk, random));
    const tiers = 8, base = h * 0.16, span = h - base;
    for (let i = 0; i < tiers; i++) {
      const f = i / tiers, radius = r * (1.07 - f * 0.89), th = span * Math.min(1-f, 0.27);
      const count = 2 * (9 - Math.floor(i / 2));
      const g = new THREE.ConeGeometry(radius, th, count, 1, true);
      const p = g.attributes.position;
      // Alternar pontas e reentrâncias na borda de cada camada da copa.
      for (let k = 0; k <= count; k++) {
        const j = count + 1 + k, tip = k % 2;
        const reach = tip ? 0.84 + random() * 0.26 : 0.55;
        p.setXYZ(j, p.getX(j) * reach, -th * (tip ? 0.51 + random() * 0.22 : 0.34), p.getZ(j) * reach);
      }
      g.rotateY(i * 2.4); g.translate(0, base + f * span + th * 0.5, 0);
      const crown = tint(flat(g), i < 2 ? m.dark : i < 6 ? m.mid : m.snowy ? 0xe8f0f8 : m.light, 0.35, random);
      const colors = crown.attributes.color;
      for (let k = 0; k < colors.count; k++) {
        const y = crown.attributes.position.getY(k);
        const light = THREE.MathUtils.clamp(1.15 - (y - base - f * span) / th, 0.48, 1.22);
        colors.setXYZ(k, colors.getX(k)*light, colors.getY(k)*light, colors.getZ(k)*light);
      }
      parts.push(crown);
    }
  } else if (fam === 'column') {
    parts.push(trunkGeo(r * 0.2, r * 0.10, h * 0.6, m.trunk, random));
    parts.push(blob(r * 0.74, h * 0.38, r * 0.74, 0, h * 0.58, 0, m.dark, random, 2, 0.16));
    for (let i=0; i<7; i++) {
      const a=i*2.4, reach=r*(0.49-i*0.05);
      parts.push(blob(r*0.44,h*0.16,r*0.44,Math.cos(a)*reach,h*(0.32+i*0.083),Math.sin(a)*reach,i===6 ? m.light : m.mid,random,0,0.25));
    }
  } else if (fam === 'umbrella') {
    parts.push(trunkGeo(r * 0.14, r * 0.09, h * 0.7, m.trunk, random, r * 0.15));
    for (const [dx, dz, s] of [[0, 0, 1], [0.5, 0.25, 0.65], [-0.45, -0.2, 0.7], [0.05, -0.5, 0.55]]) {
      parts.push(blob(r * s, h * 0.12, r * s, dx * r, h * 0.78 + random() * h * 0.08, dz * r, s > 0.8 ? m.mid : m.light, random, 1, 0.2));
    }
    for (const side of [-1, 1]) { const g = trunkGeo(r * 0.07, r * 0.05, h * 0.3, m.trunk, random); g.rotateZ(side * 0.7); g.translate(r * 0.12, h * 0.5, 0); parts.push(g); }
  } else if (fam === 'broad') {
    const stout = /^baobab/.test(name);
    parts.push(trunkGeo(r * (stout ? 0.42 : 0.13), r * (stout ? 0.24 : 0.08), h * 0.55, m.trunk, random));
    const cy = h * (stout ? 0.76 : 0.64), cr = r * 0.72;
    parts.push(blob(cr, h * 0.22, cr, 0, cy, 0, m.mid, random, 2));
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2 + random();
      const limb = trunkGeo(r * 0.065, r * 0.018, Math.hypot(r * 0.53, h * 0.24), m.trunk, random);
      limb.rotateZ(-Math.atan2(r * 0.53, h * 0.24)); limb.rotateY(-a); limb.translate(0, h * (stout ? 0.50 : 0.39), 0);
      parts.push(limb);
      parts.push(blob(cr * 0.62, h * 0.14, cr * 0.62, Math.cos(a) * r * 0.52, cy + (random() - 0.55) * h * 0.22, Math.sin(a) * r * 0.52, i % 2 ? m.dark : m.light, random, 1));
    }
    parts.push(blob(cr * 0.6, h * 0.14, cr * 0.6, 0, h - h * 0.14, 0, m.light, random, 1));
  } else if (fam === 'bare') {
    parts.push(trunkGeo(r * 0.13, r * 0.05, h * 0.95, m.trunk, random));
    for (let i = 0; i < 7; i++) {
      const g = trunkGeo(r * 0.05, r * 0.015, h * (0.22 + random() * 0.16), m.trunk, random);
      g.rotateZ(0.65 + random() * 0.45); g.rotateY(i * 2.4); g.translate(0, h * (0.38 + i * 0.075), 0);
      parts.push(g);
    }
  } else if (fam === 'palm') {
    const lean = r * 0.35;
    parts.push(trunkGeo(r * 0.11, r * 0.07, h * 0.86, m.trunk, random, lean));
    for (let i = 0; i < 9; i++) {
      const frond = new THREE.PlaneGeometry(r * 1.2, r * 0.34, 6, 2);
      frond.rotateX(-Math.PI / 2); frond.translate(r * 0.6, 0, 0);
      const p = frond.attributes.position;
      for (let k = 0; k < p.count; k++) { const u = p.getX(k) / (r * 1.2); p.setY(k, u * r * 0.42 - u * u * r * 0.85 - Math.abs(p.getZ(k)) * 0.35); p.setZ(k, p.getZ(k) * (1 - u * 0.85)); }
      frond.rotateY(i / 9 * Math.PI * 2 + random() * 0.3); frond.translate(lean, h * 0.86, 0);
      parts.push(tint(flat(frond), i % 3 ? m.mid : m.light, 0.2, random));
    }
    parts.push(blob(r * 0.14, r * 0.14, r * 0.14, lean, h * 0.85, 0, m.trunk, random, 0));
  } else if (fam === 'bush') {
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2, d = i ? r * 0.45 : 0;
      parts.push(blob(r * 0.58, h * (i ? 0.36 : 0.52), r * 0.58, Math.cos(a) * d, h * (i ? 0.34 : 0.48), Math.sin(a) * d, i % 3 === 0 ? m.mid : i % 3 === 1 ? m.dark : m.light, random, 1));
    }
  } else if (fam === 'grass') {
    for (let i = 0; i < 18; i++) {
      const g = new THREE.ConeGeometry(Math.max(0.25, r * 0.09), h * (0.7 + random() * 0.5), 3, 1, true);
      g.translate(0, h * 0.42, 0); g.rotateZ((random() - 0.5) * 1.1); g.rotateY(random() * 6.3);
      g.translate((random() - 0.5) * r, 0, (random() - 0.5) * r);
      parts.push(tint(flat(g), i % 3 === 0 ? m.dark : i % 3 === 1 ? m.mid : m.light, 0.15, random));
    }
  } else {
    parts.push(blob(r * 0.95, h * 0.66, r * 0.85, 0, h * 0.34, 0, m.mid, random, 2, 0.2));
    parts.push(blob(r * 0.5, h * 0.38, r * 0.5, r * 0.5, h * 0.2, r * 0.25, m.dark, random, 1, 0.25));
    if (m.snowy) parts.push(blob(r * 0.72, h * 0.2, r * 0.62, 0, h * 0.86, 0, 0xf2f7fc, random, 1, 0.15));
  }
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return merged;
}

// Voxels viram uma malha; os que brilham (janelas, lâmpadas) ficam separados.
export function voxelParts(v) {
  const sets = [{ position: [], normal: [], color: [] }, { position: [], normal: [], color: [] }];
  const faces = [
    [1, 0, 0, [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]]], [-1, 0, 0, [[0, 0, 1], [0, 0, 0], [0, 1, 0], [0, 1, 1]]],
    [0, 1, 0, [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]]], [0, -1, 0, [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]]],
    [0, 0, 1, [[0, 0, 1], [0, 1, 1], [1, 1, 1], [1, 0, 1]]], [0, 0, -1, [[1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 0]]],
  ];
  const c = new THREE.Color();
  for (let z = 0; z < v.sz; z++) for (let y = 0; y < v.sy; y++) for (let x = 0; x < v.sx; x++) {
    const flag = v.get(x, y, z);
    if (!flag) continue;
    const out = sets[flag === 2 ? 1 : 0];
    c.setHex(v.col(x, y, z));
    for (const [dx, dy, dz, quad] of faces) {
      if (v.get(x + dx, y + dy, z + dz)) continue;
      for (const k of [0, 2, 1, 0, 3, 2]) {
        const p = quad[k];
        out.position.push(x + p[0] - v.sx / 2, z + p[2], y + p[1] - v.sy / 2);
        out.normal.push(dx, dz, dy);
        out.color.push(c.r, c.g, c.b);
      }
    }
  }
  return sets.map((s) => {
    if (!s.position.length) return null;
    const g = new THREE.BufferGeometry();
    for (const key of ['position', 'normal', 'color']) g.setAttribute(key, new THREE.Float32BufferAttribute(s[key], 3));
    return g;
  });
}

const TUFTS = 2600, TUFT_STEP = 7, TUFT_RADIUS = 190;

// Tufos de capim perto do carro, para o chão ter volume e não parecer liso.
function tuftGeometry() {
  const random = rng(31), parts = [];
  for (let i = 0; i < 7; i++) {
    const h = 1.1 + random()*1.7, lean = 0.4 + random()*1.2;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      -0.19,0,0, 0.19,0,0, -0.11,h*0.6,lean*0.24, 0.11,h*0.6,lean*0.24, 0,h,lean
    ],3));
    g.setAttribute('color', new THREE.Float32BufferAttribute([
      0.32,0.38,0.25, 0.32,0.38,0.25, 0.92,0.98,0.84, 0.92,0.98,0.84, 1.55,1.32,0.84
    ],3));
    g.setIndex([0,1,2, 2,1,3, 2,3,4]);
    g.rotateY(i*2.4);
    g.translate((random()-0.5)*2,0,(random()-0.5)*2);
    parts.push(flat(g));
  }
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return merged;
}

// Uma malha por lote, inclusive quando as sombras dinâmicas estão desligadas.
function contactBatch(root, limit, exponent, opacity, glow = false) {
  const n = 64, pixels = new Uint8Array(n*n*4);
  for (let j=0; j<n; j++) for (let i=0; i<n; i++) {
    const d = Math.abs((i+0.5)/32-1)**exponent + Math.abs((j+0.5)/32-1)**exponent;
    const k = (j*n+i)*4;
    if (glow) pixels.fill(255,k,k+3);
    pixels[k+3] = Math.round(255*Math.max(0,1-d)**2);
  }
  const map = new THREE.DataTexture(pixels,n,n);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({map, transparent:true, opacity, depthWrite:false});
  if (glow) {
    material.color.setHex(0xffd69c);
    material.blending = THREE.AdditiveBlending;
    material.toneMapped = false;
  }
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),material,limit);
  mesh.count = 0;
  mesh.frustumCulled = false;
  root.add(mesh);
  const transform = new THREE.Object3D();
  return {
    reset() { mesh.count = 0; },
    add(x,z,width,length,angle) {
      if (mesh.count >= limit) return;
      transform.position.set(x,0.075,z);
      transform.rotation.y = angle;
      transform.scale.set(width,1,length);
      transform.updateMatrix();
      mesh.setMatrixAt(mesh.count++,transform.matrix);
    },
    flush() { mesh.instanceMatrix.needsUpdate = true; }
  };
}

export function createScenery(scene) {
  const root = new THREE.Group(); scene.add(root);
  const shade = contactBatch(root,1600,2,0.37);
  const pools = contactBatch(root,100,2,0.15,true);
  const cars = contactBatch(root,8,4,0.68);
  function carShadows(player,race) {
    cars.reset();
    function add(car) {
      if (car.sink > 0 || car.z > 9) return;
      const s = 1 - Math.max(0,car.z)/10;
      cars.add(car.x,car.y,car.spec.W*1.13*s,car.spec.L*1.01*s,-car.a-Math.PI/2);
    }
    add(player);
    if (race) for (const {run} of race.rivals) {
      if (Math.hypot(run.car.x-player.x,run.car.y-player.y)<320) add(run.car);
    }
    cars.flush();
  }
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
  const kinds = new Map();
  let world = null;
  const grassMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const grass = new THREE.InstancedMesh(tuftGeometry(), grassMaterial, TUFTS);
  grass.count = 0; grass.frustumCulled = false; grass.receiveShadow = true;
  root.add(grass);
  const query = { i: -1, fi: 0, d: 0, ad: 1e9 }, grassColour = new THREE.Color();
  function scatterGrass(x, z, hx, hz) {
    const theme = world.theme, kindOfGround = theme.tuft;
    let count = 0;
    if (kindOfGround !== 'snow') {
      const r = Math.ceil(TUFT_RADIUS / TUFT_STEP), cx = Math.floor(x / TUFT_STEP), cz = Math.floor(z / TUFT_STEP);
      const sparse = kindOfGround === 'ripple' ? 0.9 : 0.42;
      for (let j = -r; j <= r && count < TUFTS; j++) for (let i = -r; i <= r && count < TUFTS; i++) {
        const gx = cx + i, gz = cz + j, h = hash2(gx, gz, world.seed + 77);
        if ((h & 255) / 255 < sparse) continue;
        const px = (gx + ((h >>> 8) & 255) / 255) * TUFT_STEP, pz = (gz + ((h >>> 16) & 255) / 255) * TUFT_STEP;
        const dx = px - x, dz = pz - z, d = dx * dx + dz * dz;
        if (d > TUFT_RADIUS * TUFT_RADIUS || (dx * hx + dz * hz < -50 && d > 50 * 50)) continue;
        const q = trackQuery(world.track, px, pz, query);
        if (q.i >= 0 && q.ad < world.track.w[q.i] + (theme.circuit?.city ? 16 : 7)) continue;
        if (theme.lake < 1 && lakeAt(world, px, pz, q.ad) > -0.012) continue;
        if (world.rivers.length && riverAt(world, px, pz) > -4) continue;
        const s = 0.6 + (h >>> 24) / 255 * 0.9;
        matrix.compose(position.set(px, 0, pz), quaternion.setFromAxisAngle(up, (h & 63) / 10), scale.setScalar(s));
        grass.setMatrixAt(count, matrix);
        grass.setColorAt(count, grassColour.setHex(theme.ground[1 + (h & 1)]));
        count++;
      }
    }
    grass.count = count;
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  }
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  function kind(index) {
    const model = world.models[world.om[index]], name = model.name;
    let k = kinds.get(name);
    if (k) return k;
    const volume = model.def.build(!!world.night);
    const fam = familyOf(name);
    // casas, muros, arquibancadas, prédios e afins ganham formas suaves a partir da "spec" do modelo
    let smooth = null;
    const spec = volume.spec || model.def.spec;
    if (spec) { try { smooth = smoothParts(spec, volume, !!world.night); } catch (e) { console.warn('Forma suave indisponível para ' + name, e); } }
    if (smooth && !smooth[0]) smooth = null;
    const geometries = smooth || (fam === 'voxel' ? roundVoxels(voxelParts(volume)) : [treeGeometry(name, measure(volume), name.length * 977 + name.charCodeAt(name.length - 1)), null]);
    const meshes = geometries.map((g, i) => {
      if (!g) return null;
      const mesh = new THREE.InstancedMesh(g, i ? lit : solid, CAPACITY);
      mesh.count = 0; mesh.frustumCulled = false;
      mesh.castShadow = !i; mesh.receiveShadow = !i;
      root.add(mesh);
      return mesh;
    });
    k = { meshes, count: 0, natural: fam !== 'voxel' && !smooth };
    k.tower = spec?.kind === 'tower';
    k.lamp = world.night && (name === 'floodlight' || name === 'lamp');
    if ((k.natural && fam !== 'grass') || k.tower) {
      meshes[0].geometry.computeBoundingBox();
      const size = meshes[0].geometry.boundingBox.getSize(new THREE.Vector3());
      k.footprint = Math.max(size.x,size.z)*1.32;
    }
    kinds.set(name, k);
    return k;
  }

  function setWorld(W) {
    for (const k of kinds.values()) for (const m of k.meshes) if (m) { root.remove(m); m.geometry.dispose(); m.dispose(); }
    kinds.clear();
    shade.reset(); cars.reset(); pools.reset();
    world = W;
  }

  function refresh(x, z, hx, hz) {
    if (!world) return;
    shade.reset(); pools.reset();
    for (const k of kinds.values()) k.count = 0;
    for (const i of visibleObjects(world, x, z, RADIUS, 2600)) {
      const dx = world.ox[i] - x, dz = world.oy[i] - z;
      if (dx * hx + dz * hz < -140 && dx * dx + dz * dz > 140 * 140) continue;
      const k = kind(i);
      if (k.count >= CAPACITY) continue;
      // Pequena variação de tamanho para a vegetação não parecer carimbada.
      const s = k.natural ? 0.9 + ((i * 2654435761) >>> 24) / 255 * 0.26 : 1;
      if (k.footprint && dx*dx + dz*dz < 300*300) {
        const span = k.footprint*s;
        shade.add(world.ox[i],world.oy[i],span,span,0);
      }
      quaternion.setFromAxisAngle(up, k.natural ? i * 2.399 : -world.orot[i]);
      if (k.lamp) pools.add(world.ox[i],world.oy[i],76,76,0);
      scale.setScalar(s);
      if (k.tower) scale.y = 0.82 + ((i * 2246822519) >>> 24) / 255 * 0.38;
      matrix.compose(position.set(world.ox[i], 0, world.oy[i]), quaternion, scale);
      for (const m of k.meshes) if (m) {
        m.setMatrixAt(k.count, matrix);
        if (k.natural) {
          const tone = ((i * 2246822519) >>> 24) / 255;
          m.setColorAt(k.count, grassColour.setRGB(0.76 + tone*0.36, 0.84 + tone*0.21, 0.98 - tone*0.21));
        }
      }
      k.count++;
    }
    for (const k of kinds.values()) for (const m of k.meshes) if (m) {
      m.count = k.count; m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    shade.flush(); pools.flush();
    scatterGrass(x, z, hx, hz);
  }

  return { setWorld, refresh, carShadows, count: () => [...kinds.values()].reduce((a, k) => a + k.count, 0) };
}
