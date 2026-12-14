import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Formas suaves para o 3D: casas com telhado, muros de autódromo, arquibancadas, prédios,
// refletores, cones e pneus. O 2D guarda cada objeto como voxels; o jogo anexa a cada modelo
// uma descrição ("spec") com as medidas, e aqui ela vira geometria de verdade, na mesma escala.
// As funções devolvem [sólido, aceso]: o segundo grupo é o que brilha (janelas, lâmpadas).

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
}
const color = new THREE.Color();
function paint(geometry, hex, jitter = 0.05, random = Math.random) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, data = new Float32Array(n * 3);
  color.setHex(hex);
  for (let i = 0; i < n; i += 3) {
    const k = 1 + (random() - 0.5) * jitter;
    for (let j = 0; j < 3 && i + j < n; j++) { data[(i + j) * 3] = color.r * k; data[(i + j) * 3 + 1] = color.g * k; data[(i + j) * 3 + 2] = color.b * k; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return g;
}
// caixa com a base em y e centro em (x, z)
function box(out, w, h, d, x, y, z, hex, jitter = 0.05, random = Math.random) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y + h / 2, z);
  out.push(paint(g, hex, jitter, random));
}
function cylinder(out, r0, r1, h, x, y, z, hex, seg = 10, random = Math.random) {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg);
  g.translate(x, y + h / 2, z);
  out.push(paint(g, hex, 0.06, random));
}
// triângulos soltos: [x,y,z, x,y,z, x,y,z, ...]
function tris(out, list, hex, jitter = 0.04, random = Math.random) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
  g.computeVertexNormals();
  out.push(paint(g, hex, jitter, random));
}
const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
const join = (list) => {
  if (!list.length) return null;
  const merged = mergeGeometries(list);
  for (const g of list) g.dispose();
  return merged;
};
const shade = (hex, f) => { color.setHex(hex); color.multiplyScalar(f); return color.getHex(); };
const mix = (a, b, t) => { const c1 = new THREE.Color(a), c2 = new THREE.Color(b); return c1.lerp(c2, t).getHex(); };

// ---------------------------------------------------------------- casas
function roofGable(parts, L, W, y, rise, ox, oz, hex, wallHex, random) {
  const xl = -L / 2 - ox, xr = L / 2 + ox, ze = W / 2 + oz, ye = y - rise * (oz / (W / 2)), yr = y + rise;
  tris(parts, quad([xl, ye, -ze], [xr, ye, -ze], [xr, yr, 0], [xl, yr, 0]), hex, 0.08, random);
  tris(parts, quad([xl, yr, 0], [xr, yr, 0], [xr, ye, ze], [xl, ye, ze]), shade(hex, 0.92), 0.08, random);
  for (const sx of [-1, 1]) tris(parts, sx > 0 ? [L / 2, y, W / 2, L / 2, y, -W / 2, L / 2, yr, 0] : [-L / 2, y, -W / 2, -L / 2, y, W / 2, -L / 2, yr, 0], wallHex, 0.05, random);
  // beiral: uma tábua escura sob a borda
  box(parts, L + ox * 2, 0.5, 0.4, 0, ye - 0.4, -ze, shade(hex, 0.6), 0.05, random);
  box(parts, L + ox * 2, 0.5, 0.4, 0, ye - 0.4, ze, shade(hex, 0.6), 0.05, random);
  // cumeeira
  box(parts, L + ox * 2 + 0.2, 0.5, 0.9, 0, yr - 0.1, 0, shade(hex, 0.78), 0.05, random);
}
function roofHip(parts, L, W, y, pitch, ox, hex, random) {
  const rise = Math.max(1.5, Math.min(L, W) / 2 * pitch), ridge = Math.max(0, L - W) / 2;
  const xl = -L / 2 - ox, xr = L / 2 + ox, zf = W / 2 + ox, yr = y + rise;
  tris(parts, quad([xl, y - 0.4, zf], [xr, y - 0.4, zf], [ridge, yr, 0], [-ridge, yr, 0]), hex, 0.08, random);
  tris(parts, quad([xr, y - 0.4, -zf], [xl, y - 0.4, -zf], [-ridge, yr, 0], [ridge, yr, 0]), shade(hex, 0.94), 0.08, random);
  tris(parts, [xr, y - 0.4, zf, xr, y - 0.4, -zf, ridge, yr, 0], shade(hex, 0.86), 0.08, random);
  tris(parts, [xl, y - 0.4, -zf, xl, y - 0.4, zf, -ridge, yr, 0], shade(hex, 0.86), 0.08, random);
  return yr;
}
function buildHouse(s, volume) {
  const random = rng((s.seed || 1) * 7919 + volume.sx * 31), solid = [], lit = [];
  const w = s.w, d = s.d, H = s.wallH, night = !!s.night, litC = 0xffd77a;
  const wall = s.wall, trim = s.trim || shade(s.wall, 1.25), roofC = s.snow ? mix(s.roofC, 0xf2f6fa, 0.78) : s.roofC;
  // paredes e soco
  box(solid, w, H, d, 0, 0, 0, wall, 0.05, random);
  box(solid, w + 0.5, 1.1, d + 0.5, 0, 0, 0, shade(wall, 0.72), 0.05, random);
  if (s.band) box(solid, w + 0.5, 1, d + 0.5, 0, H - 1, 0, trim, 0.03, random);
  if (s.timber) for (let x = -w / 2 + 3; x < w / 2; x += 6) for (const f of [-1, 1]) box(solid, 0.55, H - 1.2, 0.3, x, 1.1, f * (d / 2 + 0.12), s.timber, 0.04, random);
  if (s.brick) box(solid, w + 0.15, 0.4, d + 0.15, 0, H * 0.5, 0, shade(wall, 0.9), 0.05, random);
  // janelas, com moldura e (se houver) venezianas
  const floors = s.floors === 0 ? 0 : Math.max(1, s.floors || 1), doorFx = s.doorX != null ? s.doorX : Math.floor(w / 2);
  const window = (cx, cy, cz, sx, sz, face, key) => {
    const on = night && ((key * 2654435761 >>> 0) % 100) < 70;
    const target = on ? lit : solid;
    box(solid, sx + 0.6, 3.5, sz + 0.6, cx, cy - 0.25, cz, trim, 0.03, random);
    box(target, sx, 3, sz, cx, cy, cz, on ? litC : (s.glass || 0x2c3d57), 0.02, random);
    if (!on) box(solid, sx * 0.9, 0.3, sz, cx, cy + 1.45, cz, 0x6c86a8, 0.02, random);
    if (s.shutter != null) for (const sg of [-1, 1]) box(solid, face === 'z' ? 0.75 : sx, 3, face === 'z' ? sz : 0.75, cx + (face === 'z' ? sg * (sx / 2 + 0.75) : 0), cy, cz + (face === 'z' ? 0 : sg * (sz / 2 + 0.75)), s.shutter, 0.03, random);
  };
  for (let f = 0; f < floors; f++) {
    const y0 = 2 + f * 5;
    for (let fx = 2; fx < w - 3; fx += 5) {
      for (const front of [1, -1]) {
        if (front > 0 && f === 0 && Math.abs(fx + 1 - doorFx) <= 2) continue;
        window(fx + 1 - w / 2, y0, front * (d / 2 + 0.13), 2.2, 0.25, 'z', fx * 7 + f * 3 + (front > 0 ? 1 : 2));
      }
    }
    for (let fy = 2; fy < d - 3; fy += 5) for (const side of [-1, 1]) window(side * (w / 2 + 0.13), y0, fy + 1 - d / 2, 0.25, 2.2, 'x', fy * 5 + f * 3 + (side > 0 ? 3 : 4));
  }
  // porta
  const dx = doorFx + 1 - w / 2;
  box(solid, 4.2, 5.4, 0.3, dx, 0, d / 2 + 0.12, trim, 0.03, random);
  box(solid, 3.1, 5, 0.4, dx, 0, d / 2 + 0.2, s.door, 0.04, random);
  if (night) box(lit, 0.8, 0.8, 0.3, dx, 5.6, d / 2 + 0.3, litC, 0, random);
  // telhado
  let top = H;
  if (s.roof === 'gable') { const rise = d / 2 + 0.6; roofGable(solid, w + 0.4, d, H, rise, 1.2, 1.3, roofC, wall, random); top = H + rise; }
  else if (s.roof === 'hip') top = roofHip(solid, w + 0.4, d + 0.4, H, s.pitch || 1, 1.2, roofC, random);
  else { box(solid, w + 1, 0.8, d + 1, 0, H, 0, roofC, 0.04, random); for (const [bw, bd, bx, bz] of [[w + 1, 0.7, 0, d / 2 + 0.35], [w + 1, 0.7, 0, -d / 2 - 0.35], [0.7, d, w / 2 + 0.35, 0], [0.7, d, -w / 2 - 0.35, 0]]) box(solid, bw, 1.3, bd, bx, H + 0.8, bz, wall, 0.04, random); top = H + 1.5; }
  if (s.chimney) {
    const cx = 1 + Math.floor(w * 0.72) - 1 - w / 2, cz = 1 + Math.floor(d * 0.35) - 1 - d / 2;
    box(solid, 2.4, top + 2.2 - H * 0.6, 2.4, cx, H * 0.6, cz, s.chimC || 0x8a5a48, 0.1, random);
    box(solid, 3, 0.5, 3, cx, top + 1.7, cz, shade(s.chimC || 0x8a5a48, 0.7), 0.05, random);
  }
  return [join(solid), join(lit)];
}

// ---------------------------------------------------------------- pista
function buildBarrier(s) {
  const random = rng(11), solid = [];
  const profile = new THREE.Shape();
  const P = [[-2, 0], [2, 0], [2, 0.9], [1.25, 3.2], [0.95, s.h - 0.4], [0.7, s.h], [-0.7, s.h], [-0.95, s.h - 0.4], [-1.25, 3.2], [-2, 0.9]];
  profile.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) profile.lineTo(P[i][0], P[i][1]);
  const seg = s.len / 4;
  for (let i = 0; i < 4; i++) {
    const g = new THREE.ExtrudeGeometry(profile, { depth: seg - 0.06, bevelEnabled: false });
    g.rotateY(Math.PI / 2); g.translate(-s.len / 2 + i * seg + 0.03, 0, 0);
    // topo colorido (faixas), base em concreto
    const out = g.toNonIndexed(); out.deleteAttribute('uv'); out.computeVertexNormals();
    const p = out.attributes.position, data = new Float32Array(p.count * 3), a = new THREE.Color(i % 2 ? s.b : s.a), c = new THREE.Color(s.base);
    for (let k = 0; k < p.count; k++) { const hi = p.getY(k) > 2.4 ? 1 : 0, col = hi ? a : c, j = (hi ? 1 : p.getY(k) < 0.5 ? 0.36 : 0.68) + (random() - 0.5) * 0.11; data[k * 3] = col.r * j; data[k * 3 + 1] = col.g * j; data[k * 3 + 2] = col.b * j; }
    out.setAttribute('color', new THREE.BufferAttribute(data, 3));
    solid.push(out);
    if (i === 0) {
      const x = -s.len / 2 + seg / 2;
      box(solid, 1.6, 0.32, 1.9, x, s.h, 0, 0x282c35, 0.03, random);
      box(solid, 1.2, 0.48, 1.5, x, s.h + 0.32, 0, 0xffae34, 0.02, random);
    }
  }
  return [join(solid), null];
}
function buildTires(s) {
  const random = rng(13), solid = [], R = s.r, tube = 0.95, rowH = s.h / s.rows;
  for (let r = 0; r < s.rows; r++) {
    const g = new THREE.TorusGeometry(R - tube, tube, 9, 20);
    g.rotateX(Math.PI / 2); g.translate(0, r * rowH + tube, 0);
    solid.push(paint(g, r % 2 ? s.b : s.a, 0.1, random));
  }
  cylinder(solid, R - 1.2, R - 1.2, s.h - 0.4, 0, 0.2, 0, 0x0c0c10, 10, random);
  return [join(solid), null];
}
function buildGuard(s) {
  const random = rng(17), solid = [];
  for (const x of [-7, 0, 6]) { box(solid, 0.5, 4.6, 0.5, x, 0, 0.15, 0x6a6a72, 0.04, random); box(solid, 0.4, 0.5, 0.9, x, 2.8, 0.45, 0x55555c, 0.04, random); }
  for (const [y, h, c] of [[2.7, 0.9, 0xe6e8ee], [3.7, 0.9, 0xc4c8d0]]) {
    const g = new THREE.CylinderGeometry(0.62, 0.62, s.len, 3, 1, true);
    g.rotateZ(Math.PI / 2); g.scale(1, h / 1.24, 1); g.translate(0, y + h / 2, 0.75);
    solid.push(paint(g, c, 0.04, random));
  }
  return [join(solid), null];
}
function buildWoodRail(s) {
  const random = rng(19), solid = [];
  for (const x of [-7.5, 0, 7]) cylinder(solid, 0.55, 0.5, 6.6, x, 0, 0, 0x6b4a30, 8, random);
  for (const y of [2.4, 5.2]) { const g = new THREE.CylinderGeometry(0.45, 0.45, s.len + 0.4, 8); g.rotateZ(Math.PI / 2); g.translate(0, y, 0.7); solid.push(paint(g, 0x8a6240, 0.08, random)); }
  return [join(solid), null];
}
function buildWall(s) {
  const random = rng(23), solid = [];
  const rows = Math.max(2, Math.round((s.h - 1) / 2.4));
  for (let r = 0; r < rows; r++) {
    let x = -s.len / 2;
    while (x < s.len / 2 - 0.5) {
      const w = Math.min(s.len / 2 - x, 1.8 + random() * 2.4), h = (s.h - 1) / rows + (random() - 0.5) * 0.4;
      box(solid, w - 0.12, h, s.d + (random() - 0.5) * 0.5, x + w / 2 + (r % 2 ? 0.7 : 0), r * (s.h - 1) / rows, 0, random() < 0.5 ? s.a : s.b, 0.14, random);
      x += w;
    }
  }
  box(solid, s.len + 0.4, 1, s.d + 0.7, 0, s.h - 1, 0, s.cap, 0.08, random);
  return [join(solid), null];
}
function buildCone(s) {
  const random = rng(29), solid = [];
  box(solid, s.r * 2.2, 0.7, s.r * 2.2, 0, 0, 0, 0xd8571d, 0.04, random);
  const g = new THREE.CylinderGeometry(0.35, s.r * 0.95, s.h - 0.7, 14); g.translate(0, 0.7 + (s.h - 0.7) / 2, 0); solid.push(paint(g, 0xf06a1e, 0.04, random));
  const band = new THREE.CylinderGeometry(s.r * 0.58, s.r * 0.68, 1.5, 14, 1, true); band.translate(0, 0.7 + (s.h - 0.7) * 0.5, 0); solid.push(paint(band, 0xf5f1e6, 0.02, random));
  return [join(solid), null];
}
function buildLamp(s, night) {
  const random = rng(31), solid = [], lit = [];
  cylinder(solid, 0.55, 0.38, s.h - 1, -2, 0, 0, 0x3a3a42, 8, random);
  cylinder(solid,0.95,0.64,2.8,-2,0,0,0x252a33,12,random);
  const arc = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-2,s.h-1.5,0),new THREE.Vector3(-2,s.h+1.6,0),new THREE.Vector3(2.6,s.h-0.6,0));
  solid.push(paint(new THREE.TubeGeometry(arc,8,0.25,6,false),0x434954,0.03,random));
  sphere(solid,1.85,0.56,0.95,2.6,s.h-0.88,0,0x434954,random,2);
  sphere(night ? lit : solid,1.52,0.32,0.79,2.6,s.h-1.26,0,night ? 0xfff0b8 : 0xd8d8de,random,2);
  return [join(solid), join(lit)];
}
function buildBench(s) {
  const random = rng(37), solid = [];
  box(solid, s.len, 0.7, 3, 0, 2, 0, 0x8a6240, 0.08, random);
  box(solid, s.len, 2.2, 0.6, 0, 2.7, -1.2, 0x8a6240, 0.08, random);
  for (const x of [-s.len / 2 + 0.8, s.len / 2 - 0.8]) box(solid, 0.6, 2, 2.8, x, 0, 0, 0x3a3a42, 0.04, random);
  return [join(solid), null];
}
function buildFlood(s) {
  const random = rng(41), solid = [], lit = [];
  cylinder(solid, 1.1, 0.7, s.h - 3, 0, 0, 0, 0x4a4a52, 8, random);
  cylinder(solid, 1.8, 1.8, 0.8, 0, 0, 0, 0x33333a, 8, random);
  box(solid, 11, 3.4, 1.2, 0, s.h - 2.8, 0.8, 0x2c2c33, 0.04, random);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) box(lit, 2, 1.2, 0.3, -3.9 + i * 2.6, s.h - 2.3 + j * 1.5, 1.5, s.night ? 0xfff6d0 : 0xdfe3e8, 0, random);
  return [join(solid), join(lit)];
}
function buildStand(s) {
  const random = rng(43), solid = [], lit = [], W = s.w - 4, tierD = 3;
  const colors = [0xd9372e, 0x2456c9, 0xf6c62c, 0xf5f1e6];
  const shirts = [0xd9483b, 0x2f7fd0, 0xf2c230, 0x3fa66b, 0xf0ede4, 0x8a4fc9, 0xf08a2c, 0x35a8a0], skins = [0xf0c8a0, 0xc68e5e, 0x8a5a3c, 0xe8b88c];
  for (let t = 0; t < s.tiers; t++) {
    const z = s.d / 2 - 4.5 - t * tierD, top = 3 + t * 3;
    box(solid, W, top - 0.9, tierD, 0, 0, z, 0x7e8088, 0.05, random);
    for (let x = -W / 2; x < W / 2 - 0.1; x += 3.6) box(solid, 3.4, 0.9, tierD - 0.5, x + 1.8, top - 0.9, z + 0.1, colors[(Math.floor((x + W / 2) / 3.6) + t) % 4], 0.05, random);
    for (let x = -W / 2 + 1; x < W / 2 - 0.5; x += 1.9) if (random() < 0.62) {
      box(solid, 1.1, 1.7, 0.9, x, top, z - 0.2, shirts[(random() * 8) | 0], 0.1, random);
      const head = new THREE.IcosahedronGeometry(0.5, 0); head.translate(x, top + 2.1, z - 0.2); solid.push(paint(head, skins[(random() * 4) | 0], 0.1, random));
    }
  }
  // corrimão da frente, muro de trás e a cobertura
  box(solid, W, 1.6, 0.4, 0, 0, s.d / 2 - 2.6, 0xdcdde2, 0.03, random);
  box(solid, W + 4, s.roof - 2, 0.8, 0, 0, -s.d / 2 + 0.6, 0x4a4f5c, 0.04, random);
  for (const x of [-W / 2 - 1, 0, W / 2 + 1]) cylinder(solid, 0.55, 0.55, s.roof, x, 0, -s.d / 2 + 1.4, 0x4a4f5c, 8, random);
  box(solid, s.w, 1.1, s.d - 2, 0, s.roof, -1, 0x3b4150, 0.04, random);
  for (let x = -s.w / 2; x < s.w / 2 - 0.1; x += 4) box(solid, 4, 2.4, 0.6, x + 2, s.roof - 1.4, s.d / 2 - 1.2, (Math.floor((x + s.w / 2) / 4) % 2) ? 0xd9372e : 0xf5f1e6, 0.03, random);
  if (s.night) for (let x = -W / 2 + 2; x < W / 2; x += 6) box(lit, 1.6, 0.4, 1.2, x, s.roof - 0.3, 2, 0xfff2c0, 0, random);
  return [join(solid), join(lit)];
}
function buildTower(s) {
  const random = rng(s.seed * 97 + 5), solid = [], lit = [];
  const split = s.step ? s.h - s.step : s.h, topW = s.step ? s.w * 0.7 : s.w, topD = s.step ? s.d * 0.7 : s.d;
  // O mesmo contorno guia as lajes e os vidros, inclusive nas esquinas curvas.
  const style = s.seed % 3;
  function contour(w, d, inset = 0) {
    const r = Math.min(w,d) * [0.33,0.21,0.14][style];
    const points = [];
    for (let i=0; i<4; i++) {
      const cx = (i===0 || i===3 ? 1 : -1)*(w/2-r);
      const cz = (i<2 ? 1 : -1)*(d/2-r);
      for (let j=0; j<=4; j++) {
        const angle = (i+j/4)*Math.PI/2;
        points.push([cx+Math.cos(angle)*(r+inset), cz+Math.sin(angle)*(r+inset)]);
      }
    }
    return points;
  }
  function slab(w,d,y,h,inset,hex) {
    const shape = new THREE.Shape(contour(w,d,inset).map(([x,z])=>new THREE.Vector2(x,-z)));
    const g = new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false});
    g.rotateX(-Math.PI/2);
    g.translate(0,y,0);
    solid.push(paint(g,hex,0.025,random));
  }
  function floors(w,d,base,end) {
    slab(w,d,base,end-base,0,s.wall);
    const outline = contour(w,d,0.1);
    const glass = [], lights = [], warm = [];
    for (let y=base+0.55; y+2.5<end; y+=4) {
      const ledge = style===2 && y+4<end ? 0.78 : 0.29;
      slab(w,d,y-0.42,0.28,ledge,shade(s.wall,0.62));
      for (let i=0; i<outline.length; i++) {
        const [x,z]=outline[i], [ex,ez]=outline[(i+1)%outline.length];
        const dx=ex-x, dz=ez-z, panes=Math.max(1,Math.round(Math.hypot(dx,dz)/2.6));
        const gap = style===2 ? 0.14 : 0.045;
        for (let k=0; k<panes; k++) {
          const a=(k+gap)/panes, b=(k+1-gap)/panes;
          const hi=y+(style===0 ? 2.95 : 2.45);
          const target = s.night && random()<0.43 ? (random()<0.28 ? lights : warm) : glass;
          target.push(...quad([x+a*dx,y,z+a*dz],[x+a*dx,hi,z+a*dz],[x+b*dx,hi,z+b*dz],[x+b*dx,y,z+b*dz]));
        }
      }
    }
    if (glass.length) tris(solid,glass,s.glass,0.23,random);
    if (lights.length) tris(lit,lights,0xafd9fc,0.24,random);
    if (warm.length) tris(lit,warm,0xffd695,0.32,random);
  }
  slab(s.w,s.d,0,3.5,0,0x233346);
  slab(s.w,s.d,3.1,0.45,1.4,s.crown);
  slab(s.w,s.d,2.94,0.15,1.18,0xc79c59);
  for (const side of [-1,1]) {
    const z = side*(s.d/2+0.25);
    box(s.night ? lit : solid,s.w*0.36,2.7,0.3,0,0,z,s.night ? 0xffce80 : s.glass,0.02,random);
    for (const x of [-1,0,1]) cylinder(solid,0.2,0.2,3.1,x*s.w*0.19,0,z+side*0.24,s.crown,8,random);
  }
  floors(s.w,s.d,3.5,split);
  if (s.step) {
    slab(s.w,s.d,split,0.6,0.35,s.crown);
    floors(topW,topD,split+0.6,s.h);
  }
  slab(topW,topD,s.h,1.1,0.5,s.crown);
  slab(topW,topD,s.h+1.1,0.22,0.3,style===2 ? 0xe49951 : 0x83bfcc);
  if (style===0) cylinder(solid,topW*0.36,topW*0.25,3.2,0,s.h+1.3,0,s.glass,18,random);
  if (s.antenna) {
    cylinder(solid,0.4,0.16,9,0,s.h+1.4,0,0x55555c,8,random);
    cylinder(lit,0.28,0.28,0.65,0,s.h+10.4,0,0xff5646,8,random);
  }
  return [join(solid), join(lit)];
}
function buildPit(s) {
  const random = rng(47), solid = [], lit = [];
  box(solid, s.w, s.h, s.d - 3, 0, 0, -1.5, 0xe8e6e0, 0.04, random);
  const bay = s.w / s.bays;
  for (let i = 0; i < s.bays; i++) {
    const x = -s.w / 2 + bay * (i + 0.5);
    box(solid, bay - 1.2, 7.4, 0.3, x, 0, s.d / 2 - 2.9, 0x24304a, 0.03, random);
    box(solid, bay - 0.8, 0.5, 0.4, x, 7.4, s.d / 2 - 2.9, 0xf5f1e6, 0.02, random);
    for (let y = 1; y < 7; y += 1.3) box(solid, bay - 1.4, 0.12, 0.18, x, y, s.d / 2 - 2.69, 0x536078, 0.03, random);
    box(solid, bay - 2.2, 1.2, 0.25, x, 4.4, s.d / 2 - 2.55, 0x7da3ba, 0.03, random);
    if (s.night) box(lit, bay - 1.8, 0.6, 0.3, x, 8.1, s.d / 2 - 2.8, 0xffe9a8, 0, random);
  }
  box(solid, s.w + 2, 1.2, s.d + 1, 0, s.h, 0, 0x3b4150, 0.04, random);
  for (let x = -s.w / 2; x < s.w / 2 - 0.1; x += 4) box(solid, 4, 2.6, 0.5, x + 2, s.h - 1.2, s.d / 2 + 0.5, (Math.floor((x + s.w / 2) / 4) % 2) ? 0xd9372e : 0xf5f1e6, 0.03, random);
  for (const x of [-s.w / 2 + 3, 0, s.w / 2 - 3]) cylinder(solid, 0.5, 0.5, s.h, x, 0, s.d / 2 + 0.2, 0x4a4f5c, 8, random);
  return [join(solid), join(lit)];
}
function buildHangar(s) {
  const random = rng(53), solid = [];
  const shell = new THREE.CylinderGeometry(1, 1, s.w, 22, 1, true, 0, Math.PI);
  shell.rotateZ(Math.PI / 2); shell.scale(1, s.h, s.d / 2); solid.push(paint(shell, 0xc7ccd2, 0.05, random));
  for (let x = -s.w / 2 + 4; x < s.w / 2; x += 6.2) {
    const rib = new THREE.CylinderGeometry(1, 1, 0.7, 22, 1, true, 0, Math.PI); rib.rotateZ(Math.PI / 2); rib.scale(1, s.h * 1.025, s.d / 2 * 1.025); rib.translate(x, 0, 0);
    solid.push(paint(rib, 0xa1a8b0, 0.04, random));
  }
  for (const sx of [-1, 1]) {
    const cap = new THREE.CircleGeometry(1, 22, 0, Math.PI); cap.scale(s.d / 2, s.h, 1); cap.rotateY(sx * Math.PI / 2); cap.translate(sx * s.w / 2, 0, 0);
    solid.push(paint(cap, 0xb9bfc7, 0.04, random));
  }
  box(solid, s.d * 0.62, s.h * 0.62, 0.4, 0, 0, s.d / 2 - 0.6, 0x2f3846, 0.03, random);
  return [join(solid), null];
}

// ---------------------------------------------------------------- pessoas, placas, cercas, barris
function sphere(out, rx, ry, rz, x, y, z, hex, random, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail); g.scale(rx, ry, rz); g.translate(x, y, z);
  out.push(paint(g, hex, 0.05, random));
}
function capsule(out, r, len, x, y, z, hex, random, rotZ = 0, rotX = 0, scaleZ = 1) {
  const g = new THREE.CapsuleGeometry(r, len, 3, 8);
  g.scale(1, 1, scaleZ); g.rotateZ(rotZ); g.rotateX(rotX); g.translate(x, y, z);
  out.push(paint(g, hex, 0.05, random));
}
function buildPerson(s) {
  const random = rng(s.seed || 5), solid = [];
  const { shirt, skin, hair, legs } = s;
  for (const dx of [-1, 1]) capsule(solid, 0.62, 1.7, dx * 0.95, 1.9, 0, legs, random);
  for (const dx of [-1, 1]) box(solid, 1.4, 0.5, 1.8, dx * 0.95, 0, 0.25, 0x23232a, 0.04, random);
  capsule(solid, 1.3, 1.9, 0, 5.1, 0, shirt, random, 0, 0, 0.78);
  // braços: levantados (acenando) ou caídos
  for (const dx of [-1, 1]) {
    if (s.up) { capsule(solid, 0.46, 2.6, dx * 2.2, 7.1, 0.1, shirt, random, -dx * 0.28); sphere(solid, 0.5, 0.5, 0.5, dx * 2.55, 9, 0.1, skin, random, 1); }
    else { capsule(solid, 0.46, 2.2, dx * 1.9, 4.6, 0.1, shirt, random, dx * 0.06); sphere(solid, 0.5, 0.5, 0.5, dx * 2.0, 2.9, 0.1, skin, random, 1); }
  }
  sphere(solid, 1.18, 1.3, 1.1, 0, 8.4, 0, skin, random, 2);
  // cabelo / boné: calota na parte de cima e atrás
  const cap = new THREE.SphereGeometry(1.28, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52); cap.scale(1, 1.05, 1.1); cap.translate(0, 8.75, -0.1);
  solid.push(paint(cap, hair, 0.06, random));
  if (s.flag != null) { cylinder(solid, 0.12, 0.12, 4.4, 2.55, 8.6, 0.1, 0x2a2a2a, 5, random); box(solid, 2.3, 1.7, 0.18, 3.7, 11.3, 0.1, s.flag, 0.03, random); }
  return [join(solid), null];
}
function clipPoly(poly, f) {                       // f(p) >= 0 mantém
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
function fillPoly(out, poly, z, flipped, hex, random) {
  if (poly.length < 3) return;
  const list = [];
  for (let i = 1; i < poly.length - 1; i++) {
    const a = poly[0], b = poly[i], c = poly[i + 1];
    list.push(a[0], a[1], z, ...(flipped ? [c[0], c[1], z, b[0], b[1], z] : [b[0], b[1], z, c[0], c[1], z]));
  }
  tris(out, list, hex, 0.02, random);
}
function buildSign(s) {
  const random = rng(61), solid = [];
  const x0 = -s.w / 2, x1 = s.w / 2, y0 = s.y0, y1 = s.y1, d = s.d || 0.7;
  for (const px of s.posts || [x0 + 1.5, x1 - 1.5]) cylinder(solid, 0.55, 0.55, y0 + 0.5, px, 0, 0, s.post || 0x6a6a72, 8, random);
  box(solid, s.w + 0.4, y1 - y0 + 0.4, d, 0, y0 - 0.2, 0, s.edge || 0x1b1b20, 0.03, random);   // moldura / verso
  const rect = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const face = (zf, flipped) => {
    fillPoly(solid, rect, zf, flipped, s.a, random);
    if (s.pattern === 'chevron') {
      const apexY = (y0 + y1) / 2, step = 5;
      for (let c = -Math.ceil(s.h2 || 12); c < s.w + 14; c += step) {
        for (const sign of [1, -1]) {
          let p = rect.map((q) => q.slice());
          const g = (q) => (q[0] - x0) + sign * (q[1] - apexY);
          p = clipPoly(p, (q) => sign * (q[1] - apexY));
          p = clipPoly(p, (q) => g(q) - c);
          p = clipPoly(p, (q) => c + 2 - g(q));
          fillPoly(solid, p, zf + (flipped ? -0.02 : 0.02), flipped, s.b, random);
        }
      }
    } else if (s.pattern === 'bars') {
      for (const bx of [-2, 0, 2]) fillPoly(solid, [[bx - 0.5, y0 + 1.3], [bx + 0.5, y0 + 1.3], [bx + 0.5, y1 - 1.3], [bx - 0.5, y1 - 1.3]], zf + (flipped ? -0.02 : 0.02), flipped, s.b, random);
      const inset = 0.9;
      for (const [ax, ay, bx2, by2] of [[x0, y0, x1, y0 + inset], [x0, y1 - inset, x1, y1], [x0, y0, x0 + inset, y1], [x1 - inset, y0, x1, y1]]) fillPoly(solid, [[ax, ay], [bx2, ay], [bx2, by2], [ax, by2]], zf + (flipped ? -0.02 : 0.02), flipped, s.b, random);
    }
  };
  face(d / 2 + 0.01, false); face(-d / 2 - 0.01, true);
  return [join(solid), null];
}
function buildTriSign(s) {
  const random = rng(67), solid = [], cx = 0, base = s.y0, top = s.y1, hw = s.w / 2;
  cylinder(solid, 0.5, 0.5, base + 0.5, cx, 0, 0, 0x6a6a72, 8, random);
  const tri = (hw2, b2, t2, zf, flipped, hex) => fillPoly(solid, [[cx - hw2, b2], [cx + hw2, b2], [cx, t2]], zf, flipped, hex, random);
  for (const [zf, fl] of [[0.4, false], [-0.4, true]]) {
    tri(hw, base, top, zf, fl, 0xd9372e);
    tri(hw * 0.68, base + 0.7, top - 1.6, zf + (fl ? -0.02 : 0.02), fl, 0xf6c62c);
    fillPoly(solid, [[-0.4, base + 2.2], [0.4, base + 2.2], [0.35, base + 3.9], [-0.35, base + 3.9]], zf + (fl ? -0.04 : 0.04), fl, 0x1b1b20, random);
    fillPoly(solid, [[-0.4, base + 1.2], [0.4, base + 1.2], [0.4, base + 1.9], [-0.4, base + 1.9]], zf + (fl ? -0.04 : 0.04), fl, 0x1b1b20, random);
  }
  return [join(solid), null];
}
function buildFence(s) {
  const random = rng(71), solid = [];
  for (let i = 0; i < s.posts; i++) { const x = -s.len / 2 + 0.5 + i * (s.len - 1) / (s.posts - 1); cylinder(solid, 0.55, 0.45, s.h, x, 0, 0, s.post, 7, random); box(solid, 1.2, 0.3, 1.2, x, s.h, 0, shade(s.post, 0.8), 0.03, random); }
  for (const y of s.rails) { const g = new THREE.BoxGeometry(s.len, 0.9, 0.55); g.translate(0, y + 0.1, 0.55); solid.push(paint(g, s.rail, 0.06, random)); }
  return [join(solid), null];
}
function buildBarrel(s) {
  const random = rng(73), solid = [];
  const g = new THREE.CylinderGeometry(s.r * 0.94, s.r * 0.94, s.h, 14); g.translate(0, s.h / 2, 0);
  // barriga levemente abaulada
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + 0.07 * (1 - Math.abs(p.getY(i) / s.h * 2 - 1) ** 2); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); }
  solid.push(paint(g, s.a, 0.05, random));
  for (const y of [0.22, 0.5, 0.78]) { const r = new THREE.TorusGeometry(s.r * 0.98, 0.2, 5, 16); r.rotateX(Math.PI / 2); r.translate(0, s.h * y, 0); solid.push(paint(r, s.b, 0.05, random)); }
  const top = new THREE.CircleGeometry(s.r * 0.84, 14); top.rotateX(-Math.PI / 2); top.translate(0, s.h + 0.02, 0); solid.push(paint(top, shade(s.a, 0.8), 0.04, random));
  return [join(solid), null];
}
function buildBale(s) {
  const random = rng(79), solid = [];
  const g = new THREE.CylinderGeometry(s.r, s.r, s.len, 16); g.rotateZ(Math.PI / 2); g.translate(0, s.r, 0); solid.push(paint(g, s.a, 0.1, random));
  for (const x of [-s.len * 0.3, s.len * 0.3]) { const r = new THREE.TorusGeometry(s.r * 1.005, 0.14, 5, 18); r.rotateY(Math.PI / 2); r.translate(x, s.r, 0); solid.push(paint(r, s.b, 0.05, random)); }
  for (const sx of [-1, 1]) { const c = new THREE.CircleGeometry(s.r * 0.98, 16); c.rotateY(sx * Math.PI / 2); c.translate(sx * s.len / 2, s.r, 0); solid.push(paint(c, shade(s.a, 1.08), 0.12, random)); }
  return [join(solid), null];
}

// ---------------------------------------------------------------- voxels arredondados
// Quem não tem forma própria (pessoas, bichos, placas, barracas...) continua feito de voxels,
// mas a malha é suavizada (filtro de Taubin: arredonda as quinas sem encolher a peça) e as
// normais são médias por vértice. O resultado perde o aspecto de bloco sem mudar o tamanho.
// Recebe [sólido, aceso] de voxelParts e devolve o par já suavizado, junto (as janelas não descolam).
export function roundVoxels(sets, passes = 3) {
  const list = sets.filter(Boolean);
  if (!list.length) return sets;
  const total = list.reduce((n, g) => n + g.attributes.position.count, 0);
  if (total > 450000) return sets;
  const key = new Map(), owner = [], xs = [], ys = [], zs = [];
  const ids = list.map((g) => {
    const p = g.attributes.position, out = new Int32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const kx = Math.round(p.getX(i) * 4) + 1024, ky = Math.round(p.getY(i) * 4) + 1024, kz = Math.round(p.getZ(i) * 4) + 1024;
      const k = (kx * 4096 + ky) * 4096 + kz;
      let id = key.get(k);
      if (id === undefined) { id = xs.length; key.set(k, id); xs.push(p.getX(i)); ys.push(p.getY(i)); zs.push(p.getZ(i)); }
      out[i] = id;
    }
    return out;
  });
  const n = xs.length, nb = Array.from({ length: n }, () => new Set());
  list.forEach((g, gi) => {
    const id = ids[gi];
    for (let i = 0; i + 2 < id.length; i += 3) {
      const a = id[i], b = id[i + 1], c = id[i + 2];
      nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b);
    }
  });
  const adj = nb.map((set) => Int32Array.from(set));
  const fixed = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (ys[i] < 0.01) fixed[i] = 1;   // o pé do objeto fica no chão
  let X = Float32Array.from(xs), Y = Float32Array.from(ys), Z = Float32Array.from(zs);
  let X2 = new Float32Array(n), Y2 = new Float32Array(n), Z2 = new Float32Array(n);
  const relax = (lambda) => {
    for (let i = 0; i < n; i++) {
      const a = adj[i];
      if (fixed[i] || !a.length) { X2[i] = X[i]; Y2[i] = Y[i]; Z2[i] = Z[i]; continue; }
      let sx = 0, sy = 0, sz = 0;
      for (let j = 0; j < a.length; j++) { sx += X[a[j]]; sy += Y[a[j]]; sz += Z[a[j]]; }
      X2[i] = X[i] + lambda * (sx / a.length - X[i]);
      Y2[i] = Y[i] + lambda * (sy / a.length - Y[i]);
      Z2[i] = Z[i] + lambda * (sz / a.length - Z[i]);
    }
    [X, X2] = [X2, X]; [Y, Y2] = [Y2, Y]; [Z, Z2] = [Z2, Z];
  };
  for (let k = 0; k < passes; k++) { relax(0.5); relax(-0.53); }
  // normais médias por vértice
  const NX = new Float32Array(n), NY = new Float32Array(n), NZ = new Float32Array(n);
  list.forEach((g, gi) => {
    const id = ids[gi];
    for (let i = 0; i + 2 < id.length; i += 3) {
      const a = id[i], b = id[i + 1], c = id[i + 2];
      const ux = X[b] - X[a], uy = Y[b] - Y[a], uz = Z[b] - Z[a], vx = X[c] - X[a], vy = Y[c] - Y[a], vz = Z[c] - Z[a];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const v of [a, b, c]) { NX[v] += nx; NY[v] += ny; NZ[v] += nz; }
    }
  });
  list.forEach((g, gi) => {
    const id = ids[gi], pos = g.attributes.position, nor = g.attributes.normal ? g.attributes.normal : null;
    const keepN = nor ? nor.array : new Float32Array(id.length * 3);
    for (let i = 0; i < id.length; i++) {
      const v = id[i];
      pos.setXYZ(i, X[v], Y[v], Z[v]);
      // a normal original (da face do voxel) entra com peso, para as quinas continuarem legíveis
      let nx = NX[v], ny = NY[v], nz = NZ[v];
      const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
      const ox = keepN[i * 3], oy = keepN[i * 3 + 1], oz = keepN[i * 3 + 2];
      nx = nx * 0.7 + ox * 0.3; ny = ny * 0.7 + oy * 0.3; nz = nz * 0.7 + oz * 0.3;
      const l2 = Math.hypot(nx, ny, nz) || 1;
      keepN[i * 3] = nx / l2; keepN[i * 3 + 1] = ny / l2; keepN[i * 3 + 2] = nz / l2;
    }
    if (!nor) g.setAttribute('normal', new THREE.BufferAttribute(keepN, 3));
    pos.needsUpdate = true; g.attributes.normal.needsUpdate = true;
  });
  return sets;
}

export function smoothParts(spec, volume, night) {
  switch (spec.kind) {
    case 'house': return buildHouse(spec, volume);
    case 'barrier': return buildBarrier(spec);
    case 'tires': return buildTires(spec);
    case 'guard': return buildGuard(spec);
    case 'woodrail': return buildWoodRail(spec);
    case 'wall': return buildWall(spec);
    case 'cone': return buildCone(spec);
    case 'lamp': return buildLamp(spec, night);
    case 'bench': return buildBench(spec);
    case 'flood': return buildFlood(spec);
    case 'stand': return buildStand(spec);
    case 'tower': return buildTower(spec);
    case 'pit': return buildPit(spec);
    case 'hangar': return buildHangar(spec);
    case 'person': return buildPerson(spec);
    case 'sign': return buildSign(spec);
    case 'trisign': return buildTriSign(spec);
    case 'fence': return buildFence(spec);
    case 'barrel': return buildBarrel(spec);
    case 'bale': return buildBale(spec);
    default: return null;
  }
}
