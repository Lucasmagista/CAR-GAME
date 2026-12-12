// Gera o programa do Windows (Rust + WebView2) NESTE PC. Não usa GitHub Actions nem Electron.
//   node tools/build-exe.mjs
// Faz: build do jogo (web/dist) → testes → cargo build --release → release/Dustline Rally <versão>.exe
// Só rode depois que o dono aprovar os prints (regra do AGENTS.md).
import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd, cwd = root) => { console.log('\n> ' + cmd); execSync(cmd, { cwd, stdio: 'inherit' }); };
const { version } = JSON.parse(readFileSync(join(root, 'web', 'package.json'), 'utf8'));

run('npm run build --prefix web');
run('node tools/test-ptbr.cjs');
run('node tools/test-gameplay.cjs');
run('node tools/test-3d.cjs');
run('node tools/test-race.cjs');
run('node tools/test-desktop.cjs');
run('cargo build --release --manifest-path desktop-rs/Cargo.toml');

mkdirSync(join(root, 'release'), { recursive: true });
const out = join(root, 'release', `Dustline Rally ${version}.exe`);
copyFileSync(join(root, 'desktop-rs', 'target', 'release', 'dustline-rally.exe'), out);
run('node tools/test-ptbr.cjs --exe');
console.log(`\nPronto: ${out} (${(statSync(out).size / 1048576).toFixed(1)} MB). O pacote 3D é baixado pelo jogo, só se o jogador escolher.`);
