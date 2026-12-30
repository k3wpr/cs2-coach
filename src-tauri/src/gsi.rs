//! CS2 Game State Integration: the game posts match data to this app on this PC.
//! Nothing here reads or changes the game process.

use std::io::Read;
use std::path::{Path, PathBuf};

use serde_json::Value;
use tiny_http::{Method, Response, Server};

pub const PORT: u16 = 31982;
pub const CONFIG_NAME: &str = "gamestate_integration_cs2coach.cfg";
const MAX_BODY: u64 = 1024 * 1024;

/// The file CS2 reads at launch. It asks only for the player's own data.
pub fn config_text(token: &str) -> String {
    format!(
        r#""CS2 Coach"
{{
    "uri" "http://127.0.0.1:{PORT}/"
    "timeout" "1.1"
    "buffer" "0.1"
    "throttle" "0.25"
    "heartbeat" "15.0"
    "auth"
    {{
        "token" "{token}"
    }}
    "data"
    {{
        "provider" "1"
        "map" "1"
        "round" "1"
        "player_id" "1"
        "player_state" "1"
        "player_match_stats" "1"
    }}
}}
"#
    )
}

/// A random key kept on this PC, so other programs and web pages cannot send fake matches.
pub fn load_token(dir: &Path) -> Result<String, String> {
    let file = dir.join("live-key.txt");
    if let Ok(t) = std::fs::read_to_string(&file) {
        let t = t.trim();
        if t.len() == 32 && t.chars().all(|c| c.is_ascii_hexdigit()) {
            return Ok(t.to_string());
        }
    }
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    std::fs::write(&file, &token).map_err(|e| e.to_string())?;
    Ok(token)
}

/// Listens on this PC only and passes on each update that carries the right key.
pub fn listen(port: u16, token: String, on_state: impl Fn(Value) + Send + 'static) -> Result<(), String> {
    let server = Server::http(("127.0.0.1", port))
        .map_err(|_| "Another program, or a second copy of CS2 Coach, is already listening for CS2. Close it and restart this app.".to_string())?;
    std::thread::spawn(move || {
        for mut request in server.incoming_requests() {
            let mut body = String::new();
            let read = request.as_reader().take(MAX_BODY).read_to_string(&mut body);
            let state = (read.is_ok() && *request.method() == Method::Post)
                .then(|| parse(&body, &token))
                .flatten();
            let code = if state.is_some() { 200 } else { 403 };
            let _ = request.respond(Response::empty(code));
            if let Some(state) = state {
                on_state(state);
            }
        }
    });
    Ok(())
}

fn parse(body: &str, token: &str) -> Option<Value> {
    let mut state: Value = serde_json::from_str(body).ok()?;
    if state.pointer("/auth/token")?.as_str()? != token {
        return None;
    }
    state.as_object_mut()?.remove("auth");
    Some(state)
}

/// Accepts the CS2 install folder, or its cfg folder.
pub fn cfg_dir_in(folder: &Path) -> Option<PathBuf> {
    let cfg = folder.join("game").join("csgo").join("cfg");
    if cfg.is_dir() {
        return Some(cfg);
    }
    (folder.is_dir() && folder.ends_with("game/csgo/cfg")).then(|| folder.to_path_buf())
}

/// Looks through every Steam library for CS2.
pub fn find_cfg_dir(steam_roots: &[PathBuf]) -> Option<PathBuf> {
    for root in steam_roots {
        let mut libraries = vec![root.clone()];
        if let Ok(text) = std::fs::read_to_string(root.join("steamapps").join("libraryfolders.vdf")) {
            libraries.extend(library_paths(&text));
        }
        for lib in libraries {
            let game = lib.join("steamapps").join("common").join("Counter-Strike Global Offensive");
            if let Some(cfg) = cfg_dir_in(&game) {
                return Some(cfg);
            }
        }
    }
    None
}

/// Pulls the `"path"  "D:\\Games"` lines out of Steam's library list.
fn library_paths(vdf: &str) -> Vec<PathBuf> {
    vdf.lines()
        .filter_map(|line| {
            let parts: Vec<&str> = line.trim().split('"').collect();
            (parts.len() >= 4 && parts[1] == "path").then(|| PathBuf::from(parts[3].replace("\\\\", "\\")))
        })
        .collect()
}

pub fn steam_roots() -> Vec<PathBuf> {
    #[allow(unused_mut)]
    let mut roots: Vec<PathBuf> = Vec::new();
    #[cfg(windows)]
    {
        use winreg::{enums::HKEY_CURRENT_USER, RegKey};
        if let Ok(key) = RegKey::predef(HKEY_CURRENT_USER).open_subkey("Software\\Valve\\Steam") {
            if let Ok(path) = key.get_value::<String, _>("SteamPath") {
                roots.push(PathBuf::from(path));
            }
        }
        roots.push(PathBuf::from("C:\\Program Files (x86)\\Steam"));
    }
    roots
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::net::TcpStream;
    use std::sync::mpsc;
    use std::time::Duration;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("cs2coach-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn post(port: u16, body: &str) -> String {
        let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap();
        write!(s, "POST / HTTP/1.1\r\nHost: x\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{body}", body.len()).unwrap();
        let mut out = String::new();
        s.read_to_string(&mut out).unwrap();
        out
    }

    #[test]
    fn passes_on_only_updates_with_the_key() {
        let (tx, rx) = mpsc::channel();
        listen(31999, "secret".into(), move |v| tx.send(v).unwrap()).unwrap();
        assert!(post(31999, r#"{"auth":{"token":"wrong"},"map":{}}"#).contains("403"));
        assert!(post(31999, "not json").contains("403"));
        assert!(post(31999, r#"{"auth":{"token":"secret"},"map":{"name":"de_mirage"}}"#).contains("200"));
        let got = rx.recv_timeout(Duration::from_secs(2)).unwrap();
        assert_eq!(got["map"]["name"], "de_mirage");
        assert!(got.get("auth").is_none());
        assert!(rx.try_recv().is_err());
        assert!(listen(31999, "x".into(), |_| {}).is_err());
    }

    #[test]
    fn finds_cs2_in_a_second_library() {
        let base = temp("lib");
        let steam = base.join("steam");
        let games = base.join("games");
        let cfg = games.join("steamapps/common/Counter-Strike Global Offensive/game/csgo/cfg");
        std::fs::create_dir_all(steam.join("steamapps")).unwrap();
        std::fs::create_dir_all(&cfg).unwrap();
        let vdf = format!("\"libraryfolders\"\n{{\n\t\"1\"\n\t{{\n\t\t\"path\"\t\t\"{}\"\n\t}}\n}}", games.display());
        std::fs::write(steam.join("steamapps/libraryfolders.vdf"), vdf).unwrap();
        assert_eq!(find_cfg_dir(&[steam]), Some(cfg.clone()));
        assert_eq!(cfg_dir_in(&cfg), Some(cfg));
        assert_eq!(cfg_dir_in(&base), None);
    }

    #[test]
    fn reads_windows_library_paths() {
        assert_eq!(library_paths("\t\t\"path\"\t\t\"D:\\\\SteamLibrary\""), vec![PathBuf::from("D:\\SteamLibrary")]);
    }

    #[test]
    fn keeps_the_same_key() {
        let dir = temp("key");
        let first = load_token(&dir).unwrap();
        assert_eq!(first.len(), 32);
        assert_eq!(first, load_token(&dir).unwrap());
        assert!(config_text(&first).contains(&first));
    }
}
