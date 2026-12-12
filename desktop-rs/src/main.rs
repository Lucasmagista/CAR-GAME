// Dustline Rally — casca nativa do jogo.
//
// Troca o Electron (Chromium inteiro dentro do programa) pelo WebView2 que já vem no Windows 10/11:
// o programa fica na casa dos poucos MB e o jogo é o mesmo (HTML, JS e canvas).
//
//  • O jogo-base (2D) vai embutido no .exe e é servido em http://dustline.localhost/.
//  • O pacote 3D é opcional: o jogo pede, este programa baixa do site do jogo para a pasta
//    %LOCALAPPDATA%\Dustline Rally\pack3d e passa a servi-lo em /3d/.
//  • O progresso do jogador fica no localStorage do WebView2, em %LOCALAPPDATA%\Dustline Rally\webview.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::borrow::Cow;
use std::fs;
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};

use rust_embed::RustEmbed;
use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoopBuilder};
use tao::window::{Fullscreen, Icon, WindowBuilder};
use wry::http::{header, Request, Response, StatusCode};
use wry::{WebContext, WebViewBuilder, WebViewBuilderExtWindows};

#[derive(RustEmbed)]
#[folder = "../web/dist/"]
#[exclude = "3d/*"]
#[exclude = "sw.js"]
struct Game;

enum UserEvent {
    Js(String),
    Fullscreen(bool),
}

const HOST: &str = "dustline.localhost";
// o pacote 3D só pode ser baixado deste endereço
const PACK_ORIGIN: &str = "https://lucasmagista.github.io/CAR-GAME/3d/";

// só nos testes (compilação de depuração) dá para apontar o pacote 3D para outro endereço
fn pack_origin() -> String {
    #[cfg(debug_assertions)]
    if let Ok(v) = std::env::var("DUSTLINE_PACK_URL") { return v; }
    PACK_ORIGIN.to_string()
}

fn data_root() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
    base.join("Dustline Rally")
}
fn pack_dir() -> PathBuf { data_root().join("pack3d") }

fn mime(path: &str) -> &'static str {
    match path.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "webmanifest" => "application/json; charset=utf-8",
        "wasm" => "application/wasm",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "glb" => "model/gltf-binary",
        "txt" => "text/plain; charset=utf-8",
        "ico" => "image/x-icon",
        _ => "application/octet-stream",
    }
}

// só caminhos "limpos": nada de .., letras de unidade ou barras invertidas
fn clean(rel: &str) -> Option<PathBuf> {
    if rel.contains('\\') || rel.contains(':') { return None; }
    let p = Path::new(rel);
    let mut out = PathBuf::new();
    for c in p.components() {
        match c { Component::Normal(s) => out.push(s), _ => return None }
    }
    Some(out)
}

fn reply(status: StatusCode, ctype: &str, body: Cow<'static, [u8]>) -> Response<Cow<'static, [u8]>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, ctype)
        .header(header::CACHE_CONTROL, "no-cache")
        .header("X-Content-Type-Options", "nosniff")
        .body(body)
        .unwrap()
}

fn serve(request: &Request<Vec<u8>>) -> Response<Cow<'static, [u8]>> {
    let raw = request.uri().path().trim_start_matches('/');
    let decoded = raw.replace("%20", " ");
    let path = if decoded.is_empty() { "index.html".to_string() } else { decoded };
    if let Some(rest) = path.strip_prefix("3d/") {
        if let Some(rel) = clean(rest) {
            if let Ok(bytes) = fs::read(pack_dir().join(&rel)) {
                return reply(StatusCode::OK, mime(&path), Cow::Owned(bytes));
            }
        }
        return reply(StatusCode::NOT_FOUND, "text/plain", Cow::Borrowed(b"3D pack not installed"));
    }
    if clean(&path).is_none() { return reply(StatusCode::BAD_REQUEST, "text/plain", Cow::Borrowed(b"bad path")); }
    match Game::get(&path) {
        Some(file) => reply(StatusCode::OK, mime(&path), file.data),
        None => reply(StatusCode::NOT_FOUND, "text/plain", Cow::Borrowed(b"not found")),
    }
}

fn js_event(json: &str) -> String { format!("window.__native&&window.__native.onPack({json})") }

fn pack_status() -> String {
    let manifest = pack_dir().join("manifest.json");
    match fs::read_to_string(manifest).ok().and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok()) {
        Some(v) => serde_json::json!({ "type": "status", "installed": true, "version": v["version"], "api": v["api"] }).to_string(),
        None => serde_json::json!({ "type": "status", "installed": false }).to_string(),
    }
}

fn http_get(url: &str) -> Result<ureq::Body, String> {
    // o Windows já traz o TLS (SChannel): usa ele, que é o único compilado aqui
    let tls = ureq::tls::TlsConfig::builder().provider(ureq::tls::TlsProvider::NativeTls).build();
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(120)))
        .tls_config(tls)
        .build()
        .into();
    agent.get(url).call().map(|r| r.into_body()).map_err(|e| e.to_string())
}

// baixa o pacote 3D (manifest.json + arquivos) para uma pasta temporária e só então a coloca no lugar
fn download_pack(progress: impl Fn(String)) -> Result<(), String> {
    let origin = pack_origin();
    let mut body = http_get(&format!("{origin}manifest.json"))?;
    let text = body.read_to_string().map_err(|e| e.to_string())?;
    let manifest: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let files = manifest["files"].as_array().ok_or("manifesto inválido")?;
    let total: u64 = files.iter().map(|f| f["s"].as_u64().unwrap_or(0)).sum();
    let tmp = data_root().join("pack3d.tmp");
    let _ = fs::remove_dir_all(&tmp);
    fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    let (mut done, mut last) = (0u64, Instant::now());
    for f in files {
        let rel = f["p"].as_str().ok_or("arquivo sem nome")?;
        let safe = clean(rel).ok_or_else(|| format!("caminho recusado: {rel}"))?;
        let target = tmp.join(&safe);
        if let Some(dir) = target.parent() { fs::create_dir_all(dir).map_err(|e| e.to_string())?; }
        let want = f["s"].as_u64().unwrap_or(0);
        let before = done;
        let mut body = http_get(&format!("{origin}{rel}"))?;
        let mut reader = body.as_reader();
        let mut out = fs::File::create(&target).map_err(|e| e.to_string())?;
        let mut buf = vec![0u8; 64 * 1024];
        loop {
            let n = reader.read(&mut buf).map_err(|e| e.to_string())?;
            if n == 0 { break; }
            out.write_all(&buf[..n]).map_err(|e| e.to_string())?;
            done += n as u64;
            if last.elapsed() > Duration::from_millis(120) {
                last = Instant::now();
                progress(js_event(&serde_json::json!({ "type": "progress", "done": done, "total": total }).to_string()));
            }
        }
        if want > 0 && done - before != want { return Err(format!("{rel}: tamanho inesperado ({} de {want} bytes)", done - before)); }
    }
    fs::write(tmp.join("manifest.json"), text.as_bytes()).map_err(|e| e.to_string())?;
    let dest = pack_dir();
    let _ = fs::remove_dir_all(&dest);
    fs::rename(&tmp, &dest).map_err(|e| e.to_string())?;
    Ok(())
}

fn load_icon() -> Option<Icon> {
    let img = image::load_from_memory_with_format(include_bytes!("../icon.png"), image::ImageFormat::Png).ok()?.into_rgba8();
    let (w, h) = img.dimensions();
    Icon::from_rgba(img.into_raw(), w, h).ok()
}

fn main() {
    let event_loop = EventLoopBuilder::<UserEvent>::with_user_event().build();
    let proxy = event_loop.create_proxy();
    let window = WindowBuilder::new()
        .with_title("Dustline Rally")
        .with_inner_size(LogicalSize::new(1280.0, 800.0))
        .with_min_inner_size(LogicalSize::new(800.0, 560.0))
        .with_window_icon(load_icon())
        .build(&event_loop)
        .expect("janela");

    let _ = fs::create_dir_all(data_root());
    let mut context = WebContext::new(Some(data_root().join("webview")));
    let ipc_proxy = proxy.clone();
    let webview = WebViewBuilder::new_with_web_context(&mut context)
        .with_background_color((17, 19, 26, 255))
        .with_url(format!("http://{HOST}/index.html"))
        .with_custom_protocol("dustline".into(), |_id, request| serve(&request))
        .with_devtools(false)
        .with_browser_accelerator_keys(false)
        .with_autoplay(true)
        .with_navigation_handler(|url: String| url.starts_with(&format!("http://{HOST}/")))
        .with_ipc_handler(move |request: Request<String>| {
            // só aceita mensagens vindas do próprio jogo
            if request.uri().host() != Some(HOST) { return; }
            let Ok(msg) = serde_json::from_str::<serde_json::Value>(request.body()) else { return };
            match msg["cmd"].as_str() {
                Some("pack-status") => { let _ = ipc_proxy.send_event(UserEvent::Js(js_event(&pack_status()))); }
                Some("pack-download") => {
                    let p = ipc_proxy.clone();
                    thread::spawn(move || {
                        let send = |s: String| { let _ = p.send_event(UserEvent::Js(s)); };
                        // um erro inesperado no download vira aviso na tela, nunca fecha o programa
                        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| download_pack(|s| send(s))))
                            .unwrap_or_else(|_| Err("erro inesperado ao baixar o pacote 3D".to_string()));
                        match result {
                            Ok(()) => send(js_event(&pack_status().replacen("\"status\"", "\"done\"", 1))),
                            Err(e) => send(js_event(&serde_json::json!({ "type": "error", "msg": e }).to_string())),
                        }
                    });
                }
                Some("fullscreen") => { let _ = ipc_proxy.send_event(UserEvent::Fullscreen(msg["on"].as_bool().unwrap_or(false))); }
                _ => {}
            }
        })
        .build(&window)
        .expect("WebView2 indisponível: instale o Microsoft Edge WebView2 Runtime");

    event_loop.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        match event {
            Event::UserEvent(UserEvent::Js(code)) => { let _ = webview.evaluate_script(&code); }
            Event::UserEvent(UserEvent::Fullscreen(on)) => {
                window.set_fullscreen(if on { Some(Fullscreen::Borderless(None)) } else { None });
            }
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => *flow = ControlFlow::Exit,
            _ => {}
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_accepts_only_plain_relative_paths() {
        assert_eq!(clean("assets/bmw/m4.glb"), Some(PathBuf::from("assets").join("bmw").join("m4.glb")));
        assert!(clean("../segredo.txt").is_none());
        assert!(clean("a/../../b").is_none());
        assert!(clean("C:/Windows/win.ini").is_none());
        assert!(clean("a\\b").is_none());
        assert!(clean("/etc/passwd").is_none());
    }

    #[test]
    fn mime_knows_the_game_files() {
        assert!(mime("index.html").starts_with("text/html"));
        assert_eq!(mime("draco/draco_decoder.wasm"), "application/wasm");
        assert_eq!(mime("assets/bmw/m4.glb"), "model/gltf-binary");
        assert_eq!(mime("x.desconhecido"), "application/octet-stream");
    }

    #[test]
    fn the_base_game_is_embedded_and_the_3d_pack_is_not() {
        assert!(Game::get("index.html").is_some(), "rode npm run build --prefix web antes");
        assert!(Game::get("3d/pack.js").is_none());
        assert!(Game::get("3d/assets/bmw/m4.glb").is_none());
        assert!(Game::get("sw.js").is_none());
    }
}
