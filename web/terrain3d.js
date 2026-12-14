/* global STEP, getChunk, riverAt, lakeAt, trackQuery, SURF, ROADS, CS */
import * as THREE from 'three';

// O chão 3D usa a mesma pintura do mapa 2D (pista, linhas, lagos, rios), com
// textura fina e relevo do Poly Haven por cima. Assim as duas visões batem.

const RADIUS = 620, SEG = 16;
const DETAIL = ['asphalt_01', 'gravel_ground_01', 'terrain_red_01', 'sand_01', 'snow_01', 'brown_mud_02', 'cobblestone_01', 'wooden_planks', 'leafy_grass', 'withered_grass'];
const ROAD_DETAIL = ['asphalt_01', 'gravel_ground_01', 'terrain_red_01', 'sand_01', 'snow_01', 'snow_01', 'brown_mud_02', 'cobblestone_01', 'wooden_planks', 'gravel_ground_01', 'gravel_ground_01'];
const GROUND_DETAIL = { fi: 'leafy_grass', it: 'leafy_grass', ke: 'withered_grass', se: 'snow_01', wa: 'leafy_grass', ma: 'sand_01', jp: 'leafy_grass' };
const STRENGTH = { asphalt_01: [0.55, 0.45], gravel_ground_01: [0.7, 1.0], terrain_red_01: [0.6, 0.9], sand_01: [0.5, 0.8], snow_01: [0.3, 0.55], brown_mud_02: [0.65, 1.0], cobblestone_01: [0.5, 1.0], wooden_planks: [0.55, 0.8], leafy_grass: [0.65, 0.8], withered_grass: [0.65, 0.8] };

function flatTexture(r, g, b) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}
const white = flatTexture(190, 190, 190), flatNormal = flatTexture(128, 128, 255);

function meanLuminance(image) {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data;
  const lin = (v) => Math.pow(v / 255, 2.2);
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += lin(d[i]) * 0.299 + lin(d[i + 1]) * 0.587 + lin(d[i + 2]) * 0.114;
  return Math.max(0.02, sum / 256);
}

function rippleTexture() {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n);
  const k = Math.PI * 2 / n;
  const height = (x, y) => Math.sin((x * 3 + y) * k) + Math.sin((y * 4 - x * 2) * k + 1.7) * 0.7 + Math.sin((x * 7 + y * 5) * k + 4) * 0.35;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = height(x + 1, y) - height(x - 1, y), dy = height(x, y + 1) - height(x, y - 1);
    const v = new THREE.Vector3(-dx * 1.6, -dy * 1.6, 1).normalize(), i = (y * n + x) * 4;
    img.data[i] = (v.x * 0.5 + 0.5) * 255; img.data[i + 1] = (v.y * 0.5 + 0.5) * 255; img.data[i + 2] = (v.z * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function createTerrain(scene, renderer) {
  const detail = new Map();
  const loader = new THREE.TextureLoader();
  let loading = null;
  const root = new THREE.Group(); scene.add(root);
  const tiles = new Map();
  let extras = null, world = null, base = null;
  const ripple = rippleTexture();
  const water = new THREE.MeshStandardMaterial({ color: 0x5d9ec4, roughness: 0.06, metalness: 0.55, transparent: true, opacity: 0.46, normalMap: ripple, normalScale: new THREE.Vector2(0.45, 0.45), depthWrite: false, side: THREE.DoubleSide });
  const ice = new THREE.MeshStandardMaterial({ color: 0xcfe8f6, roughness: 0.1, metalness: 0.35, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 0.85 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x8d877b, roughness: 0.92 });
  const kerbPaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide });

  function preload() {
    if (loading) return loading;
    loading = Promise.allSettled(DETAIL.map(async (id) => {
      const [diff, normal] = await Promise.all([loader.loadAsync(`${window.dustlinePackBase || './'}assets/polyhaven/${id}_diff.jpg`), loader.loadAsync(`${window.dustlinePackBase || './'}assets/polyhaven/${id}_normal.jpg`)]);
      diff.colorSpace = THREE.SRGBColorSpace;
      for (const t of [diff, normal]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); }
      detail.set(id, { diff, normal, mean: meanLuminance(diff.image) });
      for (const tile of tiles.values()) applyDetail(tile);
    }));
    return loading;
  }

  function applyDetail(tile) {
    const u = tile.uniforms, g = detail.get(tile.groundId), r = detail.get(tile.roadId);
    if (g) { u.uDetailG.value = g.diff; u.uNormalG.value = g.normal; u.uMeanG.value = g.mean; u.uStrG.value.set(...STRENGTH[tile.groundId]); }
    if (r) { u.uDetailR.value = r.diff; u.uNormalR.value = r.normal; u.uMeanR.value = r.mean; u.uStrR.value.set(...STRENGTH[tile.roadId]); }
  }

  function tileMaterial(map, mask) {
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.93, metalness: 0 });
    const uniforms = {
      uMask: { value: mask },
      uCity: { value: world.theme.circuit?.city ? 1 : 0 },
      uRoad: { value: new THREE.Vector3(world.theme.circuit ? 1 : 0, world.theme.field === 'rice' ? 1 : 0, world.stage.weather === 'rain' ? 1 : 0) },
      uDetailG: { value: white }, uNormalG: { value: flatNormal }, uMeanG: { value: 0.5 }, uStrG: { value: new THREE.Vector2(0, 0) },
      uDetailR: { value: white }, uNormalR: { value: flatNormal }, uMeanR: { value: 0.5 }, uStrR: { value: new THREE.Vector2(0, 0) },
    };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGroundW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundW = (modelMatrix * vec4(position, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vGroundW;
          uniform sampler2D uMask, uDetailG, uNormalG, uDetailR, uNormalR;
          uniform vec3 uRoad; uniform float uMeanG, uMeanR, uCity; uniform vec2 uStrG, uStrR;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          // Amostras com um texel compartilhado entre blocos.
          vec4 route = texture2D(uMask, (vMapUv * ${CS + 2}.0 + 1.0) / ${CS + 4}.0);
          float inside = route.r * 64.0 - 16.0;
          float lateral = abs(route.g * 255.0 - 128.0) * 0.5;
          float paved = route.b;
          float roadness = smoothstep(-1.6, 1.6, inside);
          float aa = clamp(fwidth(inside) * 0.65, 0.10, 1.2);
          vec2 uvG = vGroundW.xz / 34.0, uvR = vGroundW.xz / 21.0;
          float lumG = dot(texture2D(uDetailG, uvG).rgb, vec3(0.299, 0.587, 0.114)) / uMeanG;
          float lumR = dot(texture2D(uDetailR, uvR).rgb, vec3(0.299, 0.587, 0.114)) / uMeanR;
          float shadeG = mix(1.0, clamp(lumG, 0.35, 1.9), uStrG.x);
          // Sample the same ground at a wider, rotated scale to break up visible repeats.
          vec2 patchUV = mat2(0.8, -0.6, 0.6, 0.8) * uvG * 0.23;
          float patchLight = dot(texture2D(uDetailG, patchUV).rgb, vec3(0.299, 0.587, 0.114)) / uMeanG;
          shadeG *= mix(1.0, clamp(patchLight, 0.68, 1.32), 0.45 * uStrG.x);
          vec2 macroUV = mat2(0.6, 0.8, -0.8, 0.6) * uvR * 0.27;
          float mottling = dot(texture2D(uDetailR, macroUV).rgb, vec3(0.299,0.587,0.114)) / uMeanR;
          float shadeR = mix(1.0, clamp(lumR, 0.35, 1.9), uStrR.x);
          shadeR *= 1.0 + clamp(mottling - 1.0, -0.5, 0.5) * 0.55 * uStrR.x;
          float tracks = 1.0 - smoothstep(0.7, 3.8, abs(lateral - 0.30 * (inside + lateral)));
          float asphalt = paved * smoothstep(-0.35, 0.5, inside);
          // Conservar as marcas especiais do mapa, reconstruir só as faixas longitudinais.
          vec3 tar = vec3(0.058,0.063,0.072) * (1.0 - tracks * (0.12 + uRoad.x * 0.18));
          float shoulder = 1.0 - smoothstep(0.0, 1.65, inside);
          tar = mix(tar, vec3(0.17,0.15,0.12), shoulder * 0.62);
          // Depósito de poeira junto à margem e desgaste irregular da trajetória.
          float grit = clamp(0.6*lumG + 0.4*mottling, 0.35, 1.65);
          float dust = smoothstep(0.5,1.4,grit) * (1.0-smoothstep(1.0,7.0,inside));
          tar = mix(tar, vec3(0.18,0.15,0.105), dust*0.56);
          tar *= 1.0 - tracks * clamp(1.45-mottling,0.0,0.9)*0.24;
          float side = 1.0 - smoothstep(0.68-aa, 0.68+aa, abs(inside - 2.4));
          float dash = (1.0 - smoothstep(0.59-aa,0.59+aa,lateral)) * smoothstep(0.44,0.56,route.a) * (1.0-uRoad.x);
          vec3 paint = mix(vec3(0.72,0.71,0.63), vec3(0.84,0.48,0.055), uRoad.y*dash);
          tar = mix(tar, paint, max(side,dash) * clamp(lumR*0.66+0.30-dust*0.21,0.28,1.0));
          float keep = smoothstep(0.11,0.34,diffuseColor.r) * smoothstep(4.0,5.5,inside);
          keep *= mix(smoothstep(1.6,2.8,lateral),1.0,uRoad.x);
          diffuseColor.rgb = mix(diffuseColor.rgb, tar, asphalt * (1.0-keep));
          if (uCity > 0.5) {
            // Passeio em placas de concreto, com juntas suavizadas à distância.
            vec2 slab = vGroundW.xz / vec2(5.0,3.2);
            slab.x += 0.5 * mod(floor(slab.y),2.0);
            vec2 seam = abs(fract(slab+0.5)-0.5);
            float line = min(seam.x,seam.y);
            float tile = smoothstep(0.0,0.036+min(0.12,fwidth(line)),line);
            float walk = smoothstep(5.6,6.6,-inside)*(1.0-smoothstep(13.0,15.5,-inside));
            vec3 paving = vec3(0.21,0.215,0.23)*(0.61+0.39*tile);
            paving *= 0.87 + 0.13*clamp(mottling,0.55,1.6);
            diffuseColor.rgb = mix(diffuseColor.rgb,paving,walk);
            shadeG = mix(shadeG,1.0,walk*0.84);
            float channel = 1.0-smoothstep(0.18,0.32+aa,abs(inside-0.85));
            diffuseColor.rgb *= 1.0-0.48*channel*asphalt;
          }
          shadeR *= 1.0 - asphalt * uRoad.z * 0.27;
          diffuseColor.rgb *= mix(shadeG, shadeR, roadness);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, mix(0.81,0.37,uRoad.z) - 0.09*tracks + 0.09*clamp(mottling-1.0,-1.0,1.0), asphalt);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            vec3 ng = texture2D(uNormalG, uvG).xyz * 2.0 - 1.0;
            vec3 nr = texture2D(uNormalR, uvR).xyz * 2.0 - 1.0;
            vec2 bend = mix(ng.xy * uStrG.y, nr.xy * uStrR.y, roadness);
            normal = normalize(normal + (viewMatrix * vec4(bend.x, 0.0, -bend.y, 0.0)).xyz);
          }`);
    };
    material.customProgramCacheKey = () => 'dustline-ground';
    return { material, uniforms };
  }

  // Máscara onde há pista: decide qual textura fina usar em cada ponto.
  function roadMask(W, cx, cy) {
    const t = W.track, x0 = cx * CS, y0 = cy * CS;
    const n = CS / 2 + 2, data = new Uint8Array(n * n * 4);
    let surf = 1, best = Infinity, near = false;
    for (let i = 0; i < t.n; i += 3) {
      const dx = t.x[i] - x0 - CS / 2, dy = t.y[i] - y0 - CS / 2;
      const reach = CS / 2 + t.w[i] + 12;
      if (Math.abs(dx) <= reach && Math.abs(dy) <= reach) near = true;
      if (dx*dx + dy*dy < best) { best = dx*dx + dy*dy; surf = t.surf[i]; }
    }
    if (near) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const q = trackQuery(t, x0 + 2*x - 1, y0 + 2*y - 1, query);
      if (q.i < 0) continue;
      const edge = t.w[q.i] - q.ad;
      if (edge < -16) continue;
      const k = (y*n + x)*4;
      data[k] = Math.min(255, Math.round((edge + 16) * 255 / 64));
      data[k+1] = Math.max(0, Math.min(255, Math.round(128 + q.d * 2)));
      if (t.surf[q.i] !== 0) continue;
      // A pintura original tem prioridade nas pontes, parciais e bandeiradas.
      if (Math.abs(q.fi - t.startI + 0.8) < 1.6 || Math.abs(q.fi - t.finishI + 0.8) < 1.6 ||
          t.splits.some(i => Math.abs(q.fi-i) < 1.4) ||
          W.rivers.some(rv => rv.bridge && Math.abs(q.fi - rv.mark.i) < rv.span + 1)) continue;
      data[k+2] = 255;
      data[k+3] = Math.round(127.5 + 127.5 * Math.sin(q.fi * STEP * Math.PI / 13));
    }
    const texture = new THREE.DataTexture(data, n, n);
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return { texture, surf };
  }

  const query = { i: -1, fi: 0, d: 0, ad: 1e9 };
  // Só desfiladeiros e leitos de rio afundam; o resto fica plano como na simulação.
  function heightAt(W, x, z) {
    if (!W.rivers.length) return 0;
    const depth = riverAt(W, x, z);
    if (depth <= 0) return 0;
    const river = W._rv;
    const q = trackQuery(W.track, x, z, query);
    if (q.i >= 0 && q.ad <= W.track.w[q.i] + 5) return 0;
    if (river.gorge) return -Math.min(24, depth * 1.4);
    return -Math.min(1.6, depth * 0.2);
  }

  function buildTile(W, cx, cy) {
    const chunk = getChunk(W, cx, cy, true);
    const copy = document.createElement('canvas'); copy.width = copy.height = CS + 2;
    copy.getContext('2d').drawImage(chunk.cv, 0, 0);
    const map = new THREE.CanvasTexture(copy);
    map.colorSpace = THREE.SRGBColorSpace; map.flipY = false;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter;
    const mask = roadMask(W, cx, cy);
    const positions = [], uvs = [], indices = [], normals = [];
    const x0 = cx * CS, z0 = cy * CS, step = CS / SEG;
    for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) {
      const x = x0 + i * step, z = z0 + j * step;
      positions.push(x, heightAt(W, x, z), z);
      uvs.push((x - chunk.x0) / (CS + 2), (z - chunk.y0) / (CS + 2));
      normals.push(0, 1, 0);
    }
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
      const a = j * (SEG + 1) + i, b = a + 1, c = a + SEG + 1, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setIndex(indices);
    if (W.rivers.length) geometry.computeVertexNormals();
    const { material, uniforms } = tileMaterial(map, mask.texture);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    root.add(mesh);
    renderer.initTexture(map);
    const tile = { mesh, uniforms, map, mask: mask.texture, groundId: GROUND_DETAIL[W.country.id] || 'leafy_grass', roadId: ROAD_DETAIL[mask.surf], water: lakeMesh(W, cx, cy), cx, cy };
    applyDetail(tile);
    return tile;
  }

  // Lâmina d'água (ou gelo) só onde o mapa tem lago.
  function lakeMesh(W, cx, cy) {
    if (W.theme.lake >= 1) return null;
    const positions = [], uvs = [], step = CS / SEG;
    const wet = (x, z) => {
      const q = trackQuery(W.track, x, z, query);
      return lakeAt(W, x, z, q.ad) > 0.002;
    };
    const grid = [];
    for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) grid.push(wet(cx * CS + i * step, cy * CS + j * step));
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
      const a = j * (SEG + 1) + i;
      if (!(grid[a] && grid[a + 1] && grid[a + SEG + 1] && grid[a + SEG + 2])) continue;
      const x = cx * CS + i * step, z = cy * CS + j * step;
      for (const [px, pz] of [[x, z], [x, z + step], [x + step, z], [x + step, z], [x, z + step], [x + step, z + step]]) {
        positions.push(px, 0.12, pz); uvs.push(px / 70, pz / 70);
      }
    }
    if (!positions.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, W.theme.frozen ? ice : water);
    root.add(mesh);
    return mesh;
  }

  function dropTile(key) {
    const t = tiles.get(key);
    root.remove(t.mesh);
    t.mesh.geometry.dispose(); t.mesh.material.dispose(); t.map.dispose(); t.mask.dispose();
    if (t.water) { root.remove(t.water); t.water.geometry.dispose(); }
    tiles.delete(key);
  }

  function addBox(group, material, sx, sy, sz, x, y, z, ry) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }

  // Perfil baixo de concreto, com juntas a cada 7 unidades, como a pintura do mapa.
  function buildKerbs(W, group) {
    if (!W.theme.kerbs) return;
    const t = W.track, profile = [[-0.12,0.045],[0.8,0.32],[4.9,0.45],[5.5,0.04]];
    const paint = [new THREE.Color(0xf0ede4), new THREE.Color(0xd9372e)];
    const positions = [], colors = [], indices = [];
    function row(i, f, side, color, joint) {
      const a = t.a[i], b = t.a[i+1];
      for (const [offset, height] of profile) {
        const w0 = side*(t.w[i]+offset), w1 = side*(t.w[i+1]+offset);
        const x = (t.x[i]-Math.sin(a)*w0)*(1-f) + (t.x[i+1]-Math.sin(b)*w1)*f;
        const z = (t.y[i]+Math.cos(a)*w0)*(1-f) + (t.y[i+1]+Math.cos(b)*w1)*f;
        positions.push(x, height * (joint ? 0.68 : 1), z);
        const k = (joint ? 0.48 : 1) * (offset > 4 ? 0.78 : 1);
        colors.push(color.r*k, color.g*k, color.b*k);
      }
    }
    for (let i = 0; i < t.n-1; i++) {
      if (t.surf[i] !== 0 || Math.abs(t.k[i]) <= 1/90 ||
          W.rivers.some(rv => rv.bridge && Math.abs(i-rv.mark.i) <= rv.span)) continue;
      for (let d = i*STEP; d < (i+1)*STEP;) {
        const slab = Math.floor(d/7), phase = d%7;
        const end = Math.min((i+1)*STEP, slab*7 + (phase < 1 ? 1 : phase < 6 ? 6 : 7));
        for (const side of [-1,1]) {
          const p = positions.length/3;
          row(i, d/STEP-i, side, paint[slab%2], phase === 0);
          row(i, end/STEP-i, side, paint[slab%2], end%7 === 0);
          for (let j=p; j<p+3; j++) indices.push(j,j+4,j+1, j+1,j+4,j+5);
        }
        d = end;
      }
    }
    if (!indices.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, kerbPaint);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Rios, pontes e guarda-corpos são montados uma vez por especial.
  function buildExtras(W) {
    const group = new THREE.Group(); root.add(group);
    buildKerbs(W, group);
    for (const rv of W.rivers) {
      const positions = [], uvs = [], indices = [];
      for (let i = 0; i < rv.n; i++) {
        const p = Math.max(0, i - 1), n = Math.min(rv.n - 1, i + 1), a = Math.atan2(rv.y[n] - rv.y[p], rv.x[n] - rv.x[p]);
        const nx = -Math.sin(a), nz = Math.cos(a), w = rv.gorge ? Math.min(11, rv.w[i]) : rv.w[i], y = rv.gorge ? -21 : 0.1;
        positions.push(rv.x[i] - nx * w, y, rv.y[i] - nz * w, rv.x[i] + nx * w, y, rv.y[i] + nz * w);
        uvs.push(0, i / 7, w / 35, i / 7);
        if (i) { const k = i * 2; indices.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(indices); g.computeVertexNormals();
      // Sob uma ponte, a água não pode cobrir o tabuleiro.
      if (rv.bridge && !rv.gorge) { const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const t = trackQuery(W.track, q.getX(i), q.getZ(i), query); if (t.i >= 0 && t.ad < W.track.w[t.i] + 4) q.setY(i, -0.4); } }
      group.add(new THREE.Mesh(g, water));
      if (!rv.bridge) continue;
      const t = W.track, rail = rv.gorge ? stone : wood, mark = rv.mark.i;
      for (let i = mark - rv.span; i < mark + rv.span; i += 3) {
        if (i < 0 || i + 3 >= t.n) continue;
        const a = t.a[i], nx = -Math.sin(a), nz = Math.cos(a), w = t.w[i] + 1.5;
        const len = Math.hypot(t.x[i + 3] - t.x[i], t.y[i + 3] - t.y[i]) + 0.4, mx = (t.x[i] + t.x[i + 3]) / 2, mz = (t.y[i] + t.y[i + 3]) / 2;
        for (const s of [-1, 1]) {
          addBox(group, rail, 1.1, 6, 1.1, t.x[i] + nx * w * s, 3, t.y[i] + nz * w * s, -a);
          addBox(group, rail, len, 0.9, 0.7, mx + nx * w * s, 5.4, mz + nz * w * s, -a);
          addBox(group, rail, len, 0.7, 0.5, mx + nx * w * s, 3.1, mz + nz * w * s, -a);
          addBox(group, rail, len, 3.4, 1.6, mx + nx * w * s, -1.75, mz + nz * w * s, -a);
        }
      }
    }
    return group;
  }

  function setWorld(W) {
    for (const key of [...tiles.keys()]) dropTile(key);
    if (extras) { root.remove(extras); extras.traverse(n => { if (n.isMesh) n.geometry.dispose(); }); }
    if (base) { scene.remove(base); base.geometry.dispose(); base.material.dispose(); }
    world = W;
    extras = buildExtras(W);
    base = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200), new THREE.MeshStandardMaterial({ color: W.theme.ground[1], roughness: 1 }));
    base.rotation.x = -Math.PI / 2; base.position.y = -27;
    scene.add(base);
    water.color.setHex(W.theme.water[2]);
  }

  // Cria os blocos mais próximos primeiro, poucos por quadro para não engasgar.
  function update(x, z, hx, hz, dt, budgetMs) {
    if (!world) return;
    const wanted = [];
    const r = Math.ceil(RADIUS / CS);
    const ccx = Math.floor(x / CS), ccy = Math.floor(z / CS);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const cx = ccx + i, cy = ccy + j, mx = (cx + 0.5) * CS - x, mz = (cy + 0.5) * CS - z;
      const d = Math.hypot(mx, mz), ahead = mx * hx + mz * hz;
      if (d > RADIUS || (ahead < -220 && d > 220)) continue;
      const key = cx + ':' + cy;
      if (!tiles.has(key)) wanted.push([d - ahead * 0.5, key, cx, cy]);
    }
    wanted.sort((a, b) => a[0] - b[0]);
    const start = performance.now();
    for (const [, key, cx, cy] of wanted) {
      tiles.set(key, buildTile(world, cx, cy));
      if (performance.now() - start > budgetMs) break;
    }
    for (const [key, t] of tiles) if (Math.hypot((t.cx + 0.5) * CS - x, (t.cy + 0.5) * CS - z) > RADIUS + 260) dropTile(key);
    base.position.x = x; base.position.z = z;
    ripple.offset.x += dt * 0.025; ripple.offset.y += dt * 0.04;
  }

  return { preload, setWorld, update, tileCount: () => tiles.size };
}
