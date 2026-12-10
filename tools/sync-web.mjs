import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = (await readFile(resolve(root, 'Dustline Rally (Copy).html'), 'utf8')).replace(/\r\n/g, '\n');
const replaceOne = (value, before, after) => {
  if (value.split(before).length !== 2) throw new Error(`Expected one source marker: ${before.slice(0, 50)}`);
  return value.replace(before, after);
};
let web = replaceOne(source,
  '  renderFrame(G, dt);\n  if (hasUI) UI.hud(G, dt);',
  '  renderFrame(G, dt);\n  if (window.Hybrid3D) window.Hybrid3D.update(G, dt);\n  if (hasUI) UI.hud(G, dt);');
web = replaceOne(web, '<title>Dustline Rally</title>',
  '<title>Dustline Rally</title>\n<meta name="theme-color" content="#11131a">\n<link rel="manifest" href="./manifest.webmanifest">');
web = replaceOne(web, '</body>', '<script type="module" src="./hybrid3d.js"></script>\n</body>');
await writeFile(resolve(root, 'web/index.html'), web, 'utf8');
console.log('Web source synchronized with shared game');
