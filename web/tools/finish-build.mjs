import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../dist/', import.meta.url));
async function files(dir) {
  const out = [];
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) out.push(...await files(p));
    else out.push(p);
  }
  return out;
}
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

// 1) o que é do 3D sai do jogo-base e vai para dist/3d (baixado só se o jogador escolher)
const pack = join(root, '3d');
await mkdir(join(pack, 'assets'), { recursive: true });
for (const [from, to] of [['assets/bmw', '3d/assets/bmw'], ['assets/polyhaven', '3d/assets/polyhaven'], ['assets/cars-extra', '3d/assets/cars-extra'], ['draco', '3d/draco']]) {
  if (existsSync(join(root, from))) { await cp(join(root, from), join(root, to), { recursive: true }); await rm(join(root, from), { recursive: true, force: true }); }
}
// pacotes guardados e sem uso no jogo: continuam no repositório, mas não vão para a build
for (const unused of ['assets/kenney', 'assets/quaternius']) await rm(join(root, unused), { recursive: true, force: true });

// 2) lista do pacote 3D (tamanhos para a barra de progresso; "api" muda quando o jogo-base e o pacote deixam de combinar)
const PACK_API = 1;
const list = [];
for (const f of await files(pack)) {
  const rel = relative(pack, f).replaceAll('\\', '/');
  if (rel !== 'manifest.json') list.push({ p: rel, s: (await stat(f)).size });
}
list.sort((a, b) => a.p.localeCompare(b.p));
await writeFile(join(pack, 'manifest.json'), JSON.stringify({ version: pkg.version, api: PACK_API, total: list.reduce((n, f) => n + f.s, 0), files: list }));

// 3) cache offline: só o jogo-base; o pacote 3D entra no cache quando é baixado
const base = (await files(root)).map(f => './' + relative(root, f).replaceAll('\\', '/')).filter(f => f !== './sw.js' && !f.startsWith('./3d/'));
const sw = `const CACHE='dustline-${pkg.version}-entrada';\nconst ASSETS=${JSON.stringify(base)};\nself.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));});\nself.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('dustline-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});\nself.addEventListener('fetch',event=>{if(event.request.headers.has('Authorization')||new URL(event.request.url).pathname.startsWith('/api/')||new URL(event.request.url).pathname==='/admin'||event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}return response;}).catch(()=>event.request.mode==='navigate'?caches.match('./index.html'):Response.error())));});\n`;
await writeFile(join(root, 'sw.js'), sw);
console.log('Jogo-base:', base.length, 'arquivos; pacote 3D:', list.length, 'arquivos,', (list.reduce((n, f) => n + f.s, 0) / 1048576).toFixed(1), 'MB');
