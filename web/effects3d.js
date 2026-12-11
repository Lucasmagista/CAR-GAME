import * as THREE from 'three';

// Poeira, marcas de pneu e clima. Só lê o estado do carro.

const DUST = 420, MARKS = 700, DROPS = 900;

export function createEffects(scene) {
  // Poeira
  const dustPos = new Float32Array(DUST * 3), dustData = new Float32Array(DUST * 2), dustCol = new Float32Array(DUST * 3);
  const dustState = Array.from({ length: DUST }, () => ({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 4 }));
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('info', new THREE.BufferAttribute(dustData, 2));
  dustGeo.setAttribute('tone', new THREE.BufferAttribute(dustCol, 3));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: { value: 600 } },
    vertexShader: `attribute vec2 info; attribute vec3 tone; uniform float uScale; varying float vA; varying vec3 vC;
      void main(){ vA = info.y; vC = tone; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = info.x * uScale / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; varying vec3 vC;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vC, vA * (1.0 - d * d));
      #include <colorspace_fragment>
      }`,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false; scene.add(dust);
  let nextDust = 0, emit = 0;

  // Marcas de pneu
  const markPos = new Float32Array(MARKS * 18);
  const markGeo = new THREE.BufferGeometry();
  markGeo.setAttribute('position', new THREE.BufferAttribute(markPos, 3));
  const markMat = new THREE.MeshBasicMaterial({ color: 0x14100c, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 });
  const marks = new THREE.Mesh(markGeo, markMat);
  marks.frustumCulled = false; scene.add(marks);
  let nextMark = 0;
  let last = [null, null];

  // Chuva e neve
  const rainPos = new Float32Array(DROPS * 6), seeds = Array.from({ length: DROPS }, () => [Math.random(), Math.random(), Math.random()]);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xbfd4e6, transparent: true, opacity: 0.4 }));
  rain.frustumCulled = false; scene.add(rain);
  const snowPos = new Float32Array(DROPS * 3);
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const flake = document.createElement('canvas'); flake.width = flake.height = 32;
  const fg = flake.getContext('2d'), grad = fg.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  fg.fillStyle = grad; fg.fillRect(0, 0, 32, 32);
  const snowMat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(flake), size: 1.5, transparent: true, depthWrite: false });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false; scene.add(snow);
  let weather = 'clear', dustColour = new THREE.Color(0xb0a080), clock = 0;
  const colour = new THREE.Color();

  function setStage(W) {
    weather = W.stage.weather;
    rain.visible = weather === 'rain';
    snow.visible = weather === 'snow' || weather === 'sand';
    snowMat.color.setHex(weather === 'sand' ? 0xe0b47c : 0xffffff);
    reset();
  }
  function reset() {
    for (const s of dustState) s.life = 0;
    dustData.fill(0); markPos.fill(0); last = [null, null];
    dustGeo.attributes.info.needsUpdate = true; markGeo.attributes.position.needsUpdate = true;
  }
  function puff(x, y, z, hex, size, vx, vz, life, alpha = 0.34) {
    const i = nextDust; nextDust = (nextDust + 1) % DUST;
    const s = dustState[i];
    s.life = s.max = life; s.size = size; s.alpha = alpha;
    s.vx = vx + (Math.random() - 0.5) * 9; s.vy = 3 + Math.random() * 7; s.vz = vz + (Math.random() - 0.5) * 9;
    dustPos.set([x, y, z], i * 3);
    colour.setHex(hex);
    dustCol.set([colour.r, colour.g, colour.b], i * 3);
  }
  function strip(side, x, z) {
    const prev = last[side];
    last[side] = [x, z];
    if (!prev) return;
    const dx = x - prev[0], dz = z - prev[1], d = Math.hypot(dx, dz);
    if (d < 1.2 || d > 14) { if (d < 1.2) last[side] = prev; return; }
    const nx = -dz / d * 0.8, nz = dx / d * 0.8, y = 0.16;
    markPos.set([
      prev[0] - nx, y, prev[1] - nz, prev[0] + nx, y, prev[1] + nz, x - nx, y, z - nz,
      prev[0] + nx, y, prev[1] + nz, x + nx, y, z + nz, x - nx, y, z - nz,
    ], nextMark * 18);
    nextMark = (nextMark + 1) % MARKS;
    markGeo.attributes.position.needsUpdate = true;
  }

  // Poeira dos outros carros (sem marcas de pneu).
  const trails = new WeakMap();
  function trail(car, info, dt) {
    if (!info.dusty || car.air || car.z > 0.5) return;
    let pending = (trails.get(car) || 0) + (Math.min(1, car.speed / 130) + Math.min(1, (car.slip || 0) / 60)) * dt * 16;
    const ca = Math.cos(car.a), sa = Math.sin(car.a);
    const snowy = ((info.tone >> 16) & 255) > 215 && (info.tone & 255) > 215;
    while (pending >= 1) {
      pending -= 1;
      const side = Math.random() < 0.5 ? -4 : 4;
      puff(car.x - ca * 7.5 - sa * side, 1.2, car.y - sa * 7.5 + ca * side, info.tone, 3 + Math.random() * 3, car.vx * 0.12, car.vy * 0.12, snowy ? 0.7 : 1.1, snowy ? 0.17 : 0.3);
    }
    trails.set(car, pending);
  }

  // info: { dusty, wet, tone } descreve o piso sob o carro.
  function update(car, info, camera, dt, viewHeight) {
    clock += dt;
    dustMat.uniforms.uScale.value = viewHeight * 0.8;
    const ca = Math.cos(car.a), sa = Math.sin(car.a);
    const rear = (side) => [car.x - ca * 7.5 - sa * side * 4, car.y - sa * 7.5 + ca * side * 4];
    const grounded = !car.air && !(car.z > 0.5);
    dustColour = info.tone;
    const strength = grounded && info.dusty ? Math.min(1, car.speed / 130) + Math.min(1, (car.slip || 0) / 60) : grounded && (car.slip || 0) > 28 ? 0.6 : 0;
    emit += strength * dt * 42;
    while (emit >= 1) {
      emit -= 1;
      const side = Math.random() < 0.5 ? -1 : 1, [x, z] = rear(side);
      const snowy = info.dusty && ((dustColour >> 16) & 255) > 215 && (dustColour & 255) > 215;
      puff(x, 1.2, z, info.dusty ? dustColour : 0xd6d6da, 3 + Math.random() * 3, car.vx * 0.12, car.vy * 0.12, info.dusty && !snowy ? 1.1 : 0.7, snowy ? 0.17 : 0.34);
    }
    const marking = grounded && ((car.slip || 0) > 22 || car.hb || (car.brk > 0 && car.speed > 90));
    for (const [i, side] of [[0, -1], [1, 1]]) {
      if (marking) { const [x, z] = rear(side); strip(i, x, z); }
      else last[i] = null;
    }
    for (let i = 0; i < DUST; i++) {
      const s = dustState[i];
      if (s.life <= 0) { dustData[i * 2 + 1] = 0; continue; }
      s.life -= dt;
      dustPos[i * 3] += s.vx * dt; dustPos[i * 3 + 1] += s.vy * dt; dustPos[i * 3 + 2] += s.vz * dt;
      s.vx *= 1 - 1.4 * dt; s.vz *= 1 - 1.4 * dt; s.vy *= 1 - 1.2 * dt;
      const f = Math.max(0, s.life / s.max);
      dustData[i * 2] = s.size * (1 + (1 - f) * 2.2);
      dustData[i * 2 + 1] = f * s.alpha;
    }
    for (const name of ['position', 'info', 'tone']) dustGeo.attributes[name].needsUpdate = true;

    if (rain.visible || snow.visible) {
      const cx = camera.position.x, cz = camera.position.z, span = 260, height = 100;
      const wrap = (v, size) => ((v % size) + size) % size;
      for (let i = 0; i < DROPS; i++) {
        const [a, b, c] = seeds[i];
        if (rain.visible) {
          const x = cx - span / 2 + wrap(a * span - cx, span), z = cz - span / 2 + wrap(b * span - cz, span), y = wrap(c * height - clock * 150, height);
          rainPos.set([x, y, z, x - 0.7, y + 4.2, z], i * 6);
        } else {
          const drift = weather === 'sand' ? clock * 95 : Math.sin(clock + c * 20) * 4;
          const fall = weather === 'sand' ? 3 : 14;
          const x = cx - span / 2 + wrap(a * span + drift - cx, span), z = cz - span / 2 + wrap(b * span - cz, span), y = wrap(c * height - clock * fall, weather === 'sand' ? 40 : height);
          snowPos.set([x, y, z], i * 3);
        }
      }
      if (rain.visible) rainGeo.attributes.position.needsUpdate = true;
      else snowGeo.attributes.position.needsUpdate = true;
    }
  }

  return { setStage, reset, update, trail, splash: (x, z) => { for (let i = 0; i < 24; i++) puff(x, 1, z, 0xdceef6, 4, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 0.8); } };
}
