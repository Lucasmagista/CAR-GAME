import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../dist/', import.meta.url));
async function files(dir) {
  const out=[];
  for (const ent of await readdir(dir,{withFileTypes:true})) {
    const p=join(dir,ent.name);
    if(ent.isDirectory()) out.push(...await files(p));
    else if(ent.name!=='sw.js') out.push('./'+relative(root,p).replaceAll('\\','/'));
  }
  return out;
}
const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
const assets=await files(root);
const sw=`const CACHE='dustline-${pkg.version}';\nconst ASSETS=${JSON.stringify(assets)};\nself.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));});\nself.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('dustline-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});\nself.addEventListener('fetch',event=>{if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}return response;}).catch(()=>event.request.mode==='navigate'?caches.match('./index.html'):Response.error())));});\n`;
await writeFile(join(root,'sw.js'),sw);
console.log('Offline cache:',assets.length,'files');
