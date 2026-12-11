// Publica a versão web no GitHub Pages a partir DESTE PC: a build é local e o
// site compilado vai para o ramo gh-pages. O GitHub Actions não é usado para compilar.
//
//   node tools/publicar-pages.mjs            compila e só prepara; nada é enviado
//   node tools/publicar-pages.mjs --enviar   compila e envia para o ramo gh-pages
//
// O BMW M4 é de uso particular e nunca entra no site público: o jogo publicado
// usa o modelo próprio no lugar dele.
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const send = process.argv.includes('--enviar');
const given = process.argv.find((a) => a.startsWith('--dist=')); // só para conferir uma pasta já pronta
if (send && given) throw new Error('--enviar sempre compila de novo; não combine com --dist');
if (!given) execSync('npm run build --prefix web', { cwd: root, stdio: 'inherit' });

const dist = given ? resolve(given.slice('--dist='.length)) : join(root, 'web', 'dist');
const out = mkdtempSync(join(tmpdir(), 'dustline-pages-'));
cpSync(dist, out, { recursive: true });

rmSync(join(out, 'assets', 'bmw'), { recursive: true, force: true });
const sw = join(out, 'sw.js');
if (existsSync(sw)) {
  const text = readFileSync(sw, 'utf8').replace(/"\.\/assets\/bmw\/[^"]*",?/g, '').replace(/,\]/g, ']');
  writeFileSync(sw, text);
  if (text.includes('assets/bmw')) throw new Error('O cache offline ainda cita o BMW; nada foi enviado.');
}
if (existsSync(join(out, 'assets', 'bmw'))) throw new Error('A pasta do BMW continua na cópia; nada foi enviado.');
writeFileSync(join(out, '.nojekyll'), '');

if (!send) {
  console.log(`Site preparado em ${out} (sem o BMW). Nada foi enviado.\nPara publicar: node tools/publicar-pages.mjs --enviar`);
} else {
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root }).toString().trim();
  const git = (...args) => execFileSync('git', args, { cwd: out, stdio: 'inherit' });
  git('init', '-q', '-b', 'gh-pages');
  git('add', '-A');
  git('commit', '-q', '-m', 'Publica a versão web');
  git('push', '-f', remote, 'gh-pages'); // o ramo gh-pages guarda só o site compilado
  console.log('Enviado. Em Settings → Pages do repositório, a fonte precisa ser "Deploy from a branch: gh-pages".');
}
