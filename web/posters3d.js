/* global CARS, Save */
import * as THREE from 'three';
import { createVehicle, carsState } from './bmw3d.js';

// Imagens das colunas da tela de modos: cenas de cinema desenhadas uma vez com os
// próprios carros do jogo, com brilho, vinheta e grão por cima. Sem 3D, o jogo
// usa as cópias prontas guardadas nele (MODE_ART), geradas por este mesmo arquivo.

export const POSTER_W = 600, POSTER_H = 960;
const SCENES = {
  rally: { sky: ['#140b2e', '#5b2350', '#d9532b', '#ffc06a'], ground: 'terrain_red_01', road: 'gravel_ground_01', tint: 0xc98a62, sun: 0xffa14a, rim: 0xff6a2a, hill: '#4a1f33', tree: 0x141c1c, glow: [0.5, 0.36, '#ffb45e'], grade: 'rgba(255,110,40,.16)' },
  gp: { sky: ['#041026', '#12386e', '#3f7fbc', '#ffc766'], ground: 'leafy_grass', road: 'asphalt_01', tint: 0x6f7480, sun: 0xffe9b0, rim: 0xffb81e, hill: '#17314f', tree: 0x0b2416, glow: [0.68, 0.3, '#ffe39a'], grade: 'rgba(255,170,30,.07)', exposure: 0.86, bloom: 0.16 },
  online: { sky: ['#030209', '#12072c', '#3a1263', '#8e2f8a'], ground: 'asphalt_01', road: 'asphalt_01', tint: 0x4a4668, sun: 0x74d4ff, rim: 0xff3fd0, hill: '#170a31', tree: 0x080614, glow: [0.5, 0.42, '#b43cff'], grade: 'rgba(150,60,255,.16)' },
  season: { sky: ['#050a18', '#0e2a4e', '#2b6a99', '#f0c36a'], ground: 'asphalt_01', road: 'asphalt_01', tint: 0x6d7890, sun: 0xffd68a, rim: 0x4fa8ff, hill: '#12304c', tree: 0x0a1a2a, glow: [0.5, 0.3, '#ffd57a'], grade: 'rgba(40,130,255,.12)' },
  practice: { sky: ['#031418', '#093842', '#2f8478', '#bdeedb'], ground: 'snow_01', road: 'snow_01', tint: 0x8fa8b4, sun: 0xe8f4e0, rim: 0x3dffb8, hill: '#164850', tree: 0x0c2a26, glow: [0.32, 0.34, '#dcffe9'], grade: 'rgba(40,220,160,.08)', exposure: 0.82, bloom: 0.14 },
};

export function createPosters() {
  let renderer = null, environment = null, failed = false, loaded = 0, expected = 0;
  const textures = new Map();
  const cache = new Map();

  function texture(id) {
    if (!textures.has(id)) {
      expected++;
      const done = () => { loaded++; };
      const t = new THREE.TextureLoader().load(`${window.dustlinePackBase || './'}assets/polyhaven/${id}_diff.jpg`, done, undefined, done);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      textures.set(id, t);
    }
    return textures.get(id);
  }
  function preload() { for (const s of Object.values(SCENES)) { texture(s.ground); texture(s.road); } }

  function boot() {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(1);
    renderer.setSize(POSTER_W, POSTER_H, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Estúdio de luzes para os reflexos da pintura
    const studio = new THREE.Scene();
    studio.background = new THREE.Color(0x262a38);
    for (const [x, y, z, sx, sz, v] of [[0, 30, 0, 44, 26, 3.4], [-30, 7, 12, 3, 34, 2.2], [30, 9, -6, 3, 34, 1.8], [0, 5, 36, 34, 3, 1]]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(sx, 1, sz), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v) }));
      panel.position.set(x, y, z); panel.lookAt(0, 0, 0); panel.rotateX(Math.PI / 2);
      studio.add(panel);
    }
    environment = new THREE.PMREMGenerator(renderer).fromScene(studio, 0.02).texture;
  }

  function skyTexture(stops, glow) {
    const c = document.createElement('canvas'); c.width = 300; c.height = 480;
    const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 480);
    [0, 0.24, 0.42, 0.55].forEach((at, i) => grad.addColorStop(at, stops[i]));
    g.fillStyle = grad; g.fillRect(0, 0, 300, 480);
    const [gx, gy, color] = glow, radial = g.createRadialGradient(gx * 300, gy * 480, 4, gx * 300, gy * 480, 170);
    radial.addColorStop(0, color); radial.addColorStop(0.1, color); radial.addColorStop(0.11, color + 'aa'); radial.addColorStop(1, color + '00');
    g.fillStyle = radial; g.fillRect(0, 0, 300, 480);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // Sorteio fixo, para a mesma imagem sair igual toda vez.
  const random = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  function build(kind, look, hero) {
    const scene = new THREE.Scene(), owned = [], vehicles = [], restores = [];
    const keep = (o) => { owned.push(o); return o; };
    const mat = (options) => keep(new THREE.MeshStandardMaterial(options));
    const basic = (options) => keep(new THREE.MeshBasicMaterial(options));
    const mesh = (geometry, material, x = 0, y = 0, z = 0) => {
      keep(geometry);
      const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
    };
    const rnd = random(kind.charCodeAt(0) * 977 + kind.length * 31 + 13);
    scene.background = keep(skyTexture(look.sky, look.glow));
    scene.environment = environment;
    scene.environmentIntensity = kind === 'online' ? 0.5 : 0.85;
    scene.fog = new THREE.Fog(new THREE.Color(look.sky[2]), 130, 420);
    scene.add(new THREE.HemisphereLight(look.sky[2], look.sky[1], 0.75));
    const sun = new THREE.DirectionalLight(look.sun, 2.7); sun.position.set(-30, 36, 40); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 180 });
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4; scene.add(sun);
    // Contraluz na cor do modo, para o carro se soltar do fundo
    const rim = new THREE.DirectionalLight(look.rim, 4.2); rim.position.set(26, 18, -34); scene.add(rim);
    const rim2 = new THREE.DirectionalLight(look.rim, 1.8); rim2.position.set(-34, 8, -18); scene.add(rim2);

    const wet = kind === 'online' || kind === 'season';
    const floor = (w, d, id, color, y, repeat, extra) => {
      const map = texture(id).clone(); map.needsUpdate = true; map.repeat.set(w / repeat, d / repeat); keep(map);
      const m = mesh(new THREE.PlaneGeometry(w, d), mat(Object.assign({ map, color, roughness: 0.94, metalness: 0 }, extra)), 0, y, -d / 2 + 90);
      m.rotation.x = -Math.PI / 2; m.castShadow = false; return m;
    };
    const wetLook = wet ? { roughness: 0.16, metalness: 0.35, transparent: true, opacity: 0.8 } : {};
    floor(1000, 640, look.ground, look.tint, wet ? 0 : -0.04, 22, wetLook);
    if (!wet) floor(38, 640, look.road, kind === 'practice' ? 0x6f8794 : kind === 'gp' ? 0x4a4d56 : look.tint, 0, 20);

    // Serras recortadas em três planos
    [[-340, 80, 0.55], [-290, 52, 0.75], [-240, 32, 1]].forEach(([z, height, shade], layer) => {
      const shape = new THREE.Shape(); shape.moveTo(-420, -10);
      for (let x = -420, i = 0; x <= 420; x += 28, i++) shape.lineTo(x, height * (0.35 + rnd() * 0.65) * (Math.abs(x) < 40 && layer === 2 ? 0.45 : 1));
      shape.lineTo(420, -10);
      const m = mesh(new THREE.ShapeGeometry(shape), basic({ color: new THREE.Color(look.hill).lerp(new THREE.Color(look.sky[2]), 1 - shade), fog: false }), 0, 0, z);
      m.castShadow = false;
    });
    // Pinheiros em três andares
    const leaf = mat({ color: look.tree, roughness: 1, flatShading: true });
    const snow = kind === 'practice' ? mat({ color: 0xeef6f8, roughness: 0.8, flatShading: true }) : null;
    const tier = keep(new THREE.ConeGeometry(1, 1, 8));
    const pine = (x, z, h) => {
      for (let k = 0; k < 3; k++) {
        const m = new THREE.Mesh(tier, snow && k === 2 ? snow : leaf);
        m.scale.set(h * (0.27 - k * 0.06), h * (0.46 - k * 0.05), h * (0.27 - k * 0.06));
        m.position.set(x, h * (0.27 + k * 0.25), z); m.castShadow = true; scene.add(m);
      }
    };
    for (let i = 0; i < 120; i++) {
      const side = i % 2 ? 1 : -1;
      pine(side * (24 + rnd() * rnd() * 90), 8 - rnd() * 230, 12 + rnd() * 20);
    }

    const mine = CARS.find((c) => c.id === (hero || Save.d.car)) || CARS[0];
    const others = ['kestrel', 'tundra', 'sabre', 'pikku', 'hopper'].filter((id) => id !== mine.id).map((id) => CARS.find((c) => c.id === id));
    const paint = hero ? 0 : Save.d.paint[mine.id] || 0;
    // A frente do modelo é -Z; PI vira o carro para a câmera (+Z).
    const add = (spec, paintIndex, x, z, turn, state, lift = 0) => {
      const v = createVehicle(spec, spec.paints[paintIndex % spec.paints.length]);
      v.group.position.set(x, lift, z); v.group.rotation.y = turn;
      v.update(Object.assign({ vf: 0, steer: 0.3, brk: 0, hb: false, roll: 0, pitch: 0, bump: 0, squash: 0 }, state), 0, true);
      scene.add(v.group); vehicles.push(v);
      if (wet) {
        // Reflexo no piso molhado: o mesmo carro de ponta-cabeça sob o chão
        const mirror = v.group.clone(true);
        mirror.scale.y = -1; mirror.position.y = -lift - 0.1; scene.add(mirror);
      }
      return v;
    };
    // Nuvem de poeira ou neve
    const puffs = (color, x, y, z, spread, count, size, opacity) => {
      const m = keep(new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 1, depthWrite: false }));
      const ball = keep(new THREE.IcosahedronGeometry(1, 1));
      for (let i = 0; i < count; i++) {
        const p = new THREE.Mesh(ball, m), k = rnd();
        p.scale.setScalar(size * (0.35 + k));
        p.position.set(x + (rnd() - 0.5) * spread, y + rnd() * rnd() * spread * 0.55, z + (rnd() - 0.5) * spread * 0.7);
        scene.add(p);
      }
    };
    const chips = (color, count, x, y, z, spread) => {
      const m = mat({ color, roughness: 1, flatShading: true });
      const stone = keep(new THREE.TetrahedronGeometry(1));
      for (let i = 0; i < count; i++) {
        const p = new THREE.Mesh(stone, m); p.scale.setScalar(0.1 + rnd() * 0.32);
        p.position.set(x + (rnd() - 0.5) * spread, y + rnd() * rnd() * spread, z + (rnd() - 0.5) * spread * 0.5);
        p.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); scene.add(p);
      }
    };

    // eye/aim/fov: a câmera de cada cartaz
    let view = { eye: [0, 8, 52], aim: [0, 9.5, 0], fov: 38, roll: 0 };
    if (kind === 'rally') {
      add(mine, paint, 0.5, 2, Math.PI - 0.55, { steer: -0.9, roll: -0.05 }, 5.5);
      vehicles[0].group.rotation.set(-0.09, Math.PI - 0.55, 0.1, 'YXZ');
      puffs(0xd9905c, 6, 1, -9, 26, 90, 2.6, 0.26);
      puffs(0xe8b080, -4, 0.5, 4, 14, 30, 1.4, 0.3);
      chips(0x5a3422, 130, 0, 1, 6, 20);
      view = { eye: [-2, 4.5, 46], aim: [0, 11.5, 0], fov: 40, roll: -0.05 };
    } else if (kind === 'gp') {
      add(mine, paint, -4.6, 10, Math.PI - 0.22);
      add(others[0], 1, 7.6, -5, Math.PI - 0.16);
      add(others[1], 2, -7, -22, Math.PI - 0.1);
      add(others[2], 3, 6.5, -39, Math.PI - 0.08);
      const post = mat({ color: 0xc9cdd8, metalness: 0.8, roughness: 0.3 });
      for (const side of [-1, 1]) mesh(new THREE.CylinderGeometry(0.7, 0.9, 34, 10), post, side * 20, 17, -50);
      const dark = basic({ color: 0x0c0d12 }), light = basic({ color: 0xf6f4ec });
      for (let x = 0; x < 20; x++) for (let y = 0; y < 3; y++) mesh(new THREE.BoxGeometry(2, 2, 0.8), (x + y) % 2 ? dark : light, -19 + x * 2, 23 + y * 2, -50);
      // Zebras
      const red = mat({ color: 0xd6342c, roughness: 0.6 }), white = mat({ color: 0xeeeae0, roughness: 0.6 });
      for (let i = 0; i < 40; i++) for (const side of [-1, 1]) mesh(new THREE.BoxGeometry(2.6, 0.3, 6), i % 2 ? red : white, side * 20, 0.15, 40 - i * 6);
      puffs(0xb8bcc8, 0, 0.4, 20, 18, 14, 1.8, 0.2);
      view = { eye: [-3, 23, 72], aim: [0, 2.5, -9], fov: 36, roll: 0.03 };
    } else if (kind === 'online') {
      add(mine, paint, -3.8, 11, Math.PI - 0.7, { steer: -0.5 });
      add(others[0], 4, 6.2, -9, Math.PI + 0.6, { steer: 0.5 });
      for (const [x, color] of [[-19, 0x2fe3ff], [19, 0xff38cc]]) {
        const tube = basic({ color });
        mesh(new THREE.BoxGeometry(0.8, 0.8, 420), tube, x, 0.6, -150);
        for (let i = 0; i < 9; i++) mesh(new THREE.BoxGeometry(0.7, 20, 0.7), tube, x * 1.12, 10, 4 - i * 28);
        const lamp = new THREE.PointLight(color, 2600, 90, 1.7); lamp.position.set(x * 0.62, 9, 4); scene.add(lamp);
      }
      const ring = basic({ color: 0xd070ff });
      mesh(new THREE.TorusGeometry(19, 0.5, 8, 80, Math.PI), ring, 0, 0, -58);
      mesh(new THREE.TorusGeometry(24, 0.3, 8, 80, Math.PI), ring, 0, 0, -92);
      view = { eye: [0, 17, 56], aim: [0, 7, -2], fov: 38, roll: -0.04 };
    } else if (kind === 'season') {
      add(mine, paint, 0, -8, Math.PI - 0.5, { steer: -0.4 });
      const gold = mat({ color: 0xffc23a, metalness: 1, roughness: 0.18, emissive: 0x5a3600, emissiveIntensity: 0.35 });
      const base = mat({ color: 0x141824, metalness: 0.6, roughness: 0.3 });
      const profile = [[0.1, 0], [3.1, 0], [3, 0.6], [1.1, 1.3], [0.75, 3.8], [1.9, 4.8], [3.8, 6.8], [4.7, 9.4], [4.9, 11.8], [4.45, 11.9], [4.2, 9.6], [3.2, 7.4], [0.1, 6]].map(([x, y]) => new THREE.Vector2(x, y));
      const cup = new THREE.Group(); scene.add(cup);
      const body = new THREE.Mesh(keep(new THREE.LatheGeometry(profile, 56)), gold); body.castShadow = true; cup.add(body);
      for (const side of [-1, 1]) { const handle = new THREE.Mesh(keep(new THREE.TorusGeometry(2.5, 0.42, 10, 32, Math.PI * 1.1)), gold); handle.position.set(side * 4.5, 9, 0); handle.rotation.z = -side * Math.PI / 2; cup.add(handle); }
      cup.position.set(0, 16.5, 4); cup.rotation.set(0.1, 0.3, -0.07);
      mesh(new THREE.CylinderGeometry(6.4, 7, 1.2, 48), base, 0, 0.6, -8);
      const halo = new THREE.PointLight(0xffd27a, 900, 40, 1.6); halo.position.set(-6, 24, 14); scene.add(halo);
      const confetti = [0xffd23f, 0xff5a1f, 0x4fb6ff, 0xf4f2ea].map((color) => basic({ color, side: THREE.DoubleSide }));
      for (let i = 0; i < 150; i++) { const bit = mesh(new THREE.PlaneGeometry(0.7, 0.4), confetti[i % 4], (rnd() - 0.5) * 34, 3 + rnd() * 40, 12 - rnd() * 34); bit.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); bit.castShadow = false; }
      view = { eye: [0, 8, 54], aim: [0, 12, 0], fov: 38, roll: 0 };
    } else {
      add(mine, paint, -3.6, 9, Math.PI - 0.42, { steer: -0.6 });
      const ghost = add(mine, paint, 4.2, -13, Math.PI - 0.3);
      const see = basic({ color: 0x8dffe2, transparent: true, opacity: 0.78, fog: false });
      ghost.group.traverse((n) => { if (n.isMesh) { const was = n.material; restores.push(() => { n.material = was; }); n.material = see; n.castShadow = false; } });
      const line = basic({ color: 0x35f0c0, transparent: true, opacity: 0.75 });
      for (let i = 0; i < 16; i++) mesh(new THREE.BoxGeometry(0.7, 0.15, 3), line, 2.4 + i * i * 0.05, 0.2, -30 - i * 6).castShadow = false;
      puffs(0xf4fbff, -9, 0.4, -1, 16, 40, 1.6, 0.42);
      chips(0xffffff, 90, -2, 3, 8, 30);
      view = { eye: [2, 25, 57], aim: [0, 6, -5], fov: 36, roll: 0.04 };
    }
    return {
      scene, view,
      dispose() {
        restores.forEach((r) => r());
        for (const v of vehicles) { scene.remove(v.group); v.dispose(); }
        for (const o of owned) o.dispose();
        sun.dispose();
      },
    };
  }

  // Acabamento de cinema: brilho, cor, riscos de velocidade, vinheta e grão.
  function finish(target, kind, look) {
    const g = target.getContext('2d'), W = target.width, H = target.height, k = W / POSTER_W;
    g.imageSmoothingEnabled = true;
    g.drawImage(renderer.domElement, 0, 0, W, H);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = look.bloom || 0.28;
    g.filter = `blur(${14 * k}px) brightness(.9) contrast(1.9)`;
    g.drawImage(renderer.domElement, 0, 0, W, H);
    g.filter = 'none';
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'soft-light';
    g.fillStyle = look.grade.replace(/[\d.]+\)$/, '0.9)'); g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'screen';
    g.fillStyle = look.grade; g.fillRect(0, 0, W, H);
    if (kind === 'rally' || kind === 'gp') {
      const rnd = random(99);
      for (let i = 0; i < 46; i++) {
        const side = i % 2, x = side ? W * (0.72 + rnd() * 0.28) : W * rnd() * 0.28, y = H * (0.45 + rnd() * 0.5), len = (40 + rnd() * 130) * k;
        const grad = g.createLinearGradient(x, y, x, y + len);
        grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.5, 'rgba(255,235,200,.28)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad; g.fillRect(x, y, (1 + rnd() * 1.6) * k, len);
      }
    }
    g.globalCompositeOperation = 'source-over';
    const vignette = g.createRadialGradient(W / 2, H * 0.52, W * 0.3, W / 2, H * 0.52, H * 0.66);
    vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(1, 'rgba(0,0,0,.62)');
    g.fillStyle = vignette; g.fillRect(0, 0, W, H);
    const foot = g.createLinearGradient(0, H * 0.7, 0, H);
    foot.addColorStop(0, 'rgba(5,6,10,0)'); foot.addColorStop(1, 'rgba(5,6,10,.75)');
    g.fillStyle = foot; g.fillRect(0, H * 0.7, W, H * 0.3);
    const noise = document.createElement('canvas'); noise.width = noise.height = 128;
    const ng = noise.getContext('2d'), data = ng.createImageData(128, 128), rnd = random(7);
    for (let i = 0; i < data.data.length; i += 4) { data.data[i] = data.data[i + 1] = data.data[i + 2] = rnd() * 255; data.data[i + 3] = 255; }
    ng.putImageData(data, 0, 0);
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.16;
    g.fillStyle = g.createPattern(noise, 'repeat'); g.fillRect(0, 0, W, H);
    g.restore();
  }

  // "hero" fixa o carro do cartaz; sem ele vale o carro escolhido pelo jogador.
  function draw(target, kind, hero) {
    if (!renderer) boot();
    const look = SCENES[kind], { scene, view, dispose } = build(kind, look, hero);
    const camera = new THREE.PerspectiveCamera(view.fov, POSTER_W / POSTER_H, 1, 1200);
    camera.position.set(...view.eye);
    camera.up.set(Math.sin(view.roll), Math.cos(view.roll), 0);
    camera.lookAt(...view.aim);
    renderer.toneMappingExposure = look.exposure || 1.12;
    renderer.render(scene, camera);
    target.width = POSTER_W; target.height = POSTER_H;
    finish(target, kind, look);
    target.style.imageRendering = 'auto';
    dispose();
  }

  function paste(canvas, art) {
    canvas.width = art.width; canvas.height = art.height;
    canvas.getContext('2d').drawImage(art, 0, 0);
    canvas.dispatchEvent(new CustomEvent('poster', { bubbles: true }));
  }

  // Chamado a cada quadro: copia as prontas e desenha no máximo uma nova por vez.
  function update() {
    if (failed || typeof Save === 'undefined') return;
    const list = document.querySelectorAll('canvas[data-poster]');
    if (!list.length) return;
    preload();
    const stamp = Save.d.car + ':' + (Save.d.paint[Save.d.car] || 0) + (':' + carsState());
    for (const canvas of list) {
      const kind = canvas.dataset.poster;
      if (canvas.dataset.drawn === stamp || !SCENES[kind]) continue;
      let art = cache.get(kind + stamp);
      if (art) { canvas.dataset.drawn = stamp; paste(canvas, art); continue; }
      if (loaded < expected) return;
      try {
        art = document.createElement('canvas');
        draw(art, kind);
        cache.set(kind + stamp, art);
        canvas.dataset.drawn = stamp;
        paste(canvas, art);
      } catch (e) { failed = true; console.warn('Imagens 3D dos modos indisponíveis', e); }
      return;
    }
  }
  return {
    update,
    // Usado para gerar as cópias prontas que vão dentro do jogo.
    bake(kind, hero, width, height) {
      const big = document.createElement('canvas');
      draw(big, kind, hero);
      const small = document.createElement('canvas'); small.width = width; small.height = height;
      small.getContext('2d').drawImage(big, 0, 0, width, height);
      return small.toDataURL('image/jpeg', 0.82);
    },
    ready: () => { preload(); return loaded >= expected; },
  };
}
