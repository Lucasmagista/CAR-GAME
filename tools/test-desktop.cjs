// Confere a casca nativa (Rust + WebView2) em desktop-rs/: regras de segurança, o que vai embutido e os testes de Rust.
// O Electron (desktop/) é o programa antigo e fica no projeto só como reserva; o teste dele é test-desktop-electron.cjs.
process.chdir(require('node:path').resolve(__dirname, '..'));
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const main = fs.readFileSync('desktop-rs/src/main.rs', 'utf8');
const cargo = fs.readFileSync('desktop-rs/Cargo.toml', 'utf8');
assert(/^wry\s*=/m.test(cargo) && /^tao\s*=/m.test(cargo), 'WebView2 via wry/tao');
assert(!/electron/i.test(cargo + main.split('\n').filter(l => !l.trim().startsWith('//')).join('\n')), 'o programa novo não usa Electron');
assert(main.includes('with_navigation_handler') && main.includes('starts_with(&format!("http://{HOST}/"))'), 'a janela só navega dentro do jogo');
assert(main.includes('request.uri().host() != Some(HOST)'), 'o IPC só aceita mensagens do jogo');
assert(main.includes('with_devtools(false)'), 'sem ferramentas de desenvolvedor no programa final');
assert(main.includes('#[exclude = "3d/*"]'), 'o pacote 3D não vai embutido');
assert(main.includes('lucasmagista.github.io/CAR-GAME/3d/'), 'o pacote 3D só baixa do site do jogo');
assert(/#\[cfg\(debug_assertions\)\][\s\S]{0,80}DUSTLINE_PACK_URL/.test(main), 'trocar o endereço do pacote só vale em compilação de testes');
assert(main.includes('TlsProvider::NativeTls'), 'o download https usa o TLS do Windows (sem isso o ureq dá panic e o programa fecha)');
assert(main.includes('catch_unwind') && /panic\s*=\s*"unwind"/.test(cargo), 'erro no download vira aviso na tela e não fecha o programa');
assert(fs.existsSync('desktop-rs/icon.ico'), 'ícone do programa');
assert(fs.existsSync('web/dist/index.html'), 'rode npm run build --prefix web antes');
const out = execFileSync('cargo', ['test', '--release', '--manifest-path', 'desktop-rs/Cargo.toml'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
assert(/test result: ok\. 3 passed/.test(out), out);
console.log('Casca Rust + WebView2: segurança, pacote 3D fora do .exe e testes de Rust OK');
