process.chdir(require('node:path').resolve(__dirname, '..'));
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
let scheme, handler, shown = 0, reloaded = 0, imported = false;
const windows = [];
class BrowserWindow {
  constructor(options) {
    this.options = options;
    this.legacy = windows.length === 0;
    this.destroyed = false;
    this.webContents = {
      once: (_, callback) => { this.onLoad = callback; },
      executeJavaScript: async code => {
        if (this.legacy) return {'dustline.save.v1':'{"v":1,"credits":123}'};
        if (code.includes('const saved =')) { imported = true; return imported; }
        return null;
      }
    };
    windows.push(this);
  }
  async loadFile(file) { this.file = file; }
  async loadURL(url) { this.url = url; }
  reload() { reloaded++; queueMicrotask(() => this.onLoad()); }
  show() { shown++; }
  destroy() { this.destroyed = true; }
  isDestroyed() { return this.destroyed; }
  static getAllWindows() { return windows.filter(x => !x.destroyed); }
}
const app = { isPackaged:false, whenReady:()=>Promise.resolve(), on:()=>{}, quit:()=>{throw new Error('unexpected quit')} };
const protocol = { registerSchemesAsPrivileged:s=>{scheme=s[0];}, handle:(s,h)=>{assert.equal(s,'dustline');handler=h;} };
const net = { fetch: async url=>({url}) };
const code = fs.readFileSync('desktop/main.cjs','utf8');
vm.runInNewContext(code,{require:x=>x==='electron'?{app,BrowserWindow,protocol,net}:require(x),__dirname:path.resolve('desktop'),console,Response,URL,queueMicrotask});
setImmediate(async()=>{
  assert(scheme.privileges.standard && scheme.privileges.secure);
  assert.equal(windows.length,2);
  assert(windows[0].destroyed);
  assert.equal(windows[1].url,'dustline://game/index.html');
  assert(imported && reloaded===1 && shown===1);
  const ok=await handler({url:'dustline://game/assets/car.glb',method:'GET'});
  assert(ok.url.endsWith('/web/dist/assets/car.glb'));
  const denied=await handler({url:'dustline://game/%2e%2e%2fsecret.txt',method:'GET'});
  assert.equal(denied.status,404);
  console.log('Desktop protocol, save migration and path boundary OK');
});
