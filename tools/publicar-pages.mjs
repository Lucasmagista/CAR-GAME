// Publica a versão web no GitHub Pages a partir DESTE PC: a build é local e o
// site compilado vai para o ramo gh-pages. O GitHub Actions não é usado para compilar.
//
//   node tools/publicar-pages.mjs            compila e só prepara; nada é enviado
//   node tools/publicar-pages.mjs --enviar   compila e envia para o ramo gh-pages
//
// O BMW M4 vai junto no site público (decisão do dono em 11/12/2026).
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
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

if (!existsSync(join(out, '3d', 'assets', 'bmw', 'm4.glb'))) throw new Error('O BMW M4 não está na build; nada foi enviado.');
writeFileSync(join(out, '.nojekyll'), '');

if (!send) {
  console.log(`Site preparado em ${out} (com o BMW). Nada foi enviado.\nPara publicar: node tools/publicar-pages.mjs --enviar`);
} else {
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root }).toString().trim();
  const git = (...args) => execFileSync('git', args, { cwd: out, stdio: 'inherit' });
  git('init', '-q', '-b', 'gh-pages');
  // os bytes sobem exatamente como estão: sem trocar CRLF por LF (o manifesto do pacote 3D confere os tamanhos)
  git('config', 'core.autocrlf', 'false');
  writeFileSync(join(out, '.gitattributes'), '* -text\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Publica a versão web');
  git('push', '-f', remote, 'gh-pages'); // o ramo gh-pages guarda só o site compilado
  console.log('Enviado. Em Settings → Pages do repositório, a fonte precisa ser "Deploy from a branch: gh-pages".');
}
