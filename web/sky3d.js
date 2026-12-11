import * as THREE from 'three';

// Céu em degradê, sol, estrelas, aurora e serras ao fundo, conforme o horário
// e o clima de cada especial.

const LOOKS = {
  day: { top: 0x2f6fc4, horizon: 0xbcd8ec, sun: 0xfff1cf, sunI: 2.6, hemi: 1.25, ground: 0x7a6a4a, dir: [-0.45, 0.72, 0.3], exposure: 1.05 },
  sunset: { top: 0x39508c, horizon: 0xf4a566, sun: 0xffb060, sunI: 2.5, hemi: 0.95, ground: 0x6a4a3a, dir: [-0.62, 0.26, -0.55], exposure: 1.05 },
  dusk: { top: 0x1e2a52, horizon: 0x7a6a90, sun: 0xaab4ff, sunI: 0.9, hemi: 0.8, ground: 0x34303c, dir: [-0.5, 0.3, -0.5], exposure: 1.1 },
  night: { top: 0x050a1c, horizon: 0x1b2c4c, sun: 0x9cb4ff, sunI: 0.8, hemi: 0.85, ground: 0x24283a, dir: [0.3, 0.6, -0.45], exposure: 1.28 },
};
const MOUNTAINS = {
  fi: [0x3d6a52, 46, false], it: [0x6f8a6a, 90, false], ke: [0x9a7a5a, 52, false], se: [0x8ea8c4, 130, true],
  wa: [0x4a6a50, 85, false], ma: [0xb98a5c, 110, false], jp: [0x4f7a78, 150, true],
};

const vertex = `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const fragment = `
uniform vec3 uTop, uHorizon, uSun, uDir; uniform float uStars, uAurora, uDisc, uTime, uCloud;
varying vec3 vDir;
float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = hash(vec3(i, 0.0)), b = hash(vec3(i + vec2(1.0, 0.0), 0.0)), c = hash(vec3(i + vec2(0.0, 1.0), 0.0)), e = hash(vec3(i + vec2(1.0), 0.0));
  return mix(mix(a, b, f.x), mix(c, e, f.x), f.y); }
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(h, 0.55));
  float s = max(0.0, dot(d, normalize(uDir)));
  col += uSun * (pow(s, 900.0) * 3.0 * uDisc + pow(s, 12.0) * 0.28 * uDisc);
  if (uCloud > 0.0 && d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.16) * 1.7 + vec2(uTime * 0.006, 0.0);
    float n = noise(p) * 0.55 + noise(p * 2.3) * 0.28 + noise(p * 5.1) * 0.17;
    float cover = smoothstep(0.48, 0.74, n) * smoothstep(0.0, 0.1, d.y);
    vec3 lit = mix(uHorizon, vec3(1.0), 0.55) + uSun * pow(s, 6.0) * 0.35;
    col = mix(col, lit * (0.86 + 0.22 * noise(p * 3.0)), cover * uCloud);
  }
  if (uStars > 0.0 && d.y > 0.03) { vec3 c = floor(d * 190.0); col += vec3(step(0.9965, hash(c))) * uStars * smoothstep(0.03, 0.25, d.y) * (0.4 + 0.6 * hash(c + 1.0)); }
  if (uAurora > 0.0) {
    // Cortinas: borda de baixo marcada, brilho sumindo para cima, em manchas.
    float a = atan(d.x, d.z);
    float band = 0.17 + sin(a * 3.0 + uTime * 0.12) * 0.06 + sin(a * 7.0 - uTime * 0.2) * 0.025;
    float dy = d.y - band;
    float v = dy < 0.0 ? exp(-dy * dy * 1400.0) : exp(-dy * 13.0);
    float patches = smoothstep(-0.5, 0.9, sin(a * 2.0 + uTime * 0.05) + 0.6 * sin(a * 5.0 - uTime * 0.09));
    float rays = 0.74 + 0.18 * sin(a * 31.0 + sin(a * 9.0) * 3.0 + uTime * 0.5) + 0.08 * sin(a * 83.0 - uTime);
    col += mix(vec3(0.06, 0.8, 0.42), vec3(0.35, 0.2, 0.7), smoothstep(0.03, 0.22, dy)) * v * (0.18 + 0.82 * patches) * rays * uAurora * 0.6;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function ridge(radius, height, seed, color, snowColor) {
  const n = 160, positions = [], colors = [], c = new THREE.Color(color), s = new THREE.Color(snowColor);
  const h = (i) => {
    const a = i / n * Math.PI * 2;
    return height * (0.55 + 0.25 * Math.sin(a * 3 + seed) + 0.18 * Math.sin(a * 7 + seed * 2.3) + 0.1 * Math.sin(a * 17 + seed * 5) + 0.05 * Math.sin(a * 41 + seed));
  };
  const point = (i, y) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * radius, y, Math.sin(a) * radius]; };
  const push = (p, col) => { positions.push(...p); colors.push(col.r, col.g, col.b); };
  for (let i = 0; i < n; i++) {
    const a = h(i), b = h(i + 1), line = height * 0.68;
    for (const [p0, p1, p2, p3, col] of [[point(i, -30), point(i + 1, -30), point(i + 1, Math.min(b, line)), point(i, Math.min(a, line)), c], [point(i, Math.min(a, line)), point(i + 1, Math.min(b, line)), point(i + 1, b), point(i, a), snowColor == null ? c : s]]) {
      push(p0, col); push(p1, col); push(p2, col); push(p0, col); push(p2, col); push(p3, col);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
}

export function createSky(scene, renderer) {
  const uniforms = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSun: { value: new THREE.Color() },
    uDir: { value: new THREE.Vector3(0, 1, 0) }, uStars: { value: 0 }, uAurora: { value: 0 }, uDisc: { value: 1 }, uTime: { value: 0 }, uCloud: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, side: THREE.BackSide, depthWrite: false, fog: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1300, 32, 20), material);
  dome.renderOrder = -3; dome.frustumCulled = false;
  scene.add(dome);
  const ranges = new THREE.Group(); scene.add(ranges);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -170, right: 170, top: 170, bottom: -170, near: 10, far: 900 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.35;
  scene.add(sun, sun.target);
  scene.fog = new THREE.FogExp2(0xffffff, 0.0022);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let environment = null;
  const direction = new THREE.Vector3();

  // Mapa de ambiente para os reflexos da pintura, dos vidros e da água.
  function bakeEnvironment(groundHex) {
    const env = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), material);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(99, 32), new THREE.MeshBasicMaterial({ color: groundHex }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -6;
    env.add(sky, floor);
    if (environment) environment.dispose();
    environment = pmrem.fromScene(env, 0.02);
    scene.environment = environment.texture;
    sky.geometry.dispose(); floor.geometry.dispose(); floor.material.dispose();
  }

  function setStage(W) {
    const stage = W.stage, look = LOOKS[stage.tod] || LOOKS.day;
    const top = new THREE.Color(look.top), horizon = new THREE.Color(look.horizon);
    const weather = stage.weather;
    let density = 0.0021, sunScale = 1, disc = 1;
    const grey = (hex, f) => { const g = new THREE.Color(hex); if (stage.tod === 'night') g.multiplyScalar(0.18); else if (stage.tod === 'dusk') g.multiplyScalar(0.45); top.lerp(g, f); horizon.lerp(g, f); };
    if (weather === 'fog') { grey(0xaeb9ba, 0.92); density = 0.006; sunScale = 0.45; disc = 0; }
    if (weather === 'rain') { grey(0x7d8c98, 0.75); density = 0.0032; sunScale = 0.4; disc = 0; }
    if (weather === 'snow') { grey(0xb9c6d4, 0.7); density = 0.0034; sunScale = 0.6; disc = 0.15; }
    if (weather === 'sand') { grey(0xc99a66, 0.85); density = 0.005; sunScale = 0.6; disc = 0.2; }
    uniforms.uTop.value.copy(top); uniforms.uHorizon.value.copy(horizon);
    uniforms.uSun.value.setHex(look.sun); uniforms.uDisc.value = disc;
    direction.set(...look.dir).normalize(); uniforms.uDir.value.copy(direction);
    uniforms.uStars.value = stage.tod === 'night' && weather === 'clear' ? 0.9 : stage.tod === 'night' ? 0.25 : stage.tod === 'dusk' && weather === 'clear' ? 0.25 : 0;
    uniforms.uAurora.value = stage.country.id === 'se' && stage.tod === 'night' ? 1 : 0;
    uniforms.uCloud.value = weather !== 'clear' ? 0 : stage.tod === 'night' ? 0.08 : stage.tod === 'dusk' ? 0.3 : 0.85;
    scene.fog.color.copy(horizon); scene.fog.density = density;
    hemi.color.copy(top).lerp(new THREE.Color(0xffffff), 0.55); hemi.groundColor.setHex(look.ground); hemi.intensity = look.hemi * (weather === 'clear' ? 1 : 1.15);
    sun.color.setHex(look.sun); sun.intensity = look.sunI * sunScale;
    scene.environmentIntensity = stage.tod === 'night' ? 0.55 : 0.6;
    renderer.toneMappingExposure = look.exposure;
    for (const child of [...ranges.children]) { ranges.remove(child); child.geometry.dispose(); child.material.dispose(); }
    const [color, height, snowy] = MOUNTAINS[stage.country.id] || MOUNTAINS.fi;
    const hidden = weather === 'fog' ? 0.96 : weather === 'sand' ? 0.82 : weather === 'rain' || weather === 'snow' ? 0.7 : 0;
    for (const [radius, h, mixing, seed] of [[1150, height * 1.9, 0.6, 2.1], [1000, height * 1.05, 0.34, 7.7]]) {
      const shade = (hex) => { const col = new THREE.Color(hex); if (stage.tod === 'night') col.multiplyScalar(0.14); else if (stage.tod === 'dusk') col.multiplyScalar(0.4); return col.lerp(horizon, Math.max(mixing, hidden)); };
      const mesh = ridge(radius, h, seed, shade(color), snowy ? shade(0xf4f8ff) : null);
      mesh.renderOrder = -2; mesh.frustumCulled = false;
      ranges.add(mesh);
    }
    bakeEnvironment(W.theme.ground[1]);
  }

  function update(camera, x, z, time) {
    dome.position.copy(camera.position);
    ranges.position.set(camera.position.x, 0, camera.position.z);
    uniforms.uTime.value = time;
    sun.position.set(x + direction.x * 420, direction.y * 420 + 30, z + direction.z * 420);
    sun.target.position.set(x, 0, z);
  }

  return { setStage, update, sun };
}
