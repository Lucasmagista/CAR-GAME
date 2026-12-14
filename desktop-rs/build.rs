fn main() {
    // ícone do .exe (opcional: só entra se o rc.exe do Windows SDK estiver disponível)
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") && std::path::Path::new("icon.ico").exists() {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("icon.ico");
        res.set("ProductName", "Dustline Rally");
        res.set("FileDescription", "Dustline Rally");
        if let Err(e) = res.compile() { println!("cargo:warning=ícone do .exe não embutido: {e}"); }
    }
    println!("cargo:rerun-if-changed=../web/dist/index.html");
    println!("cargo:rerun-if-changed=../web/dist/sw.js");
    println!("cargo:rerun-if-changed=icon.ico");
}
