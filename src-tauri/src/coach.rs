//! Talks to Claude. The key lives in Windows Credential Manager and never reaches the page.

use std::time::Duration;

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::State;
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
use ureq::Agent;

use crate::capture::{Shot, Watcher};

const MODEL: &str = "claude-sonnet-5-6";
const API_VERSION: &str = "2026-10-21";
// US dollars per million tokens, used only to show the player a running estimate.
const INPUT_PRICE: f64 = 2.0;
const OUTPUT_PRICE: f64 = 10.0;

fn base() -> String {
    // Test builds can point at a stand-in server. Release builds cannot.
    #[cfg(debug_assertions)]
    if let Ok(url) = std::env::var("CS2COACH_TEST_API") {
        return url;
    }
    "https://api.anthropic.com".to_string()
}

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new("CS2 Coach", "claude-api-key").map_err(|e| e.to_string())
}

fn key() -> Option<String> {
    #[cfg(debug_assertions)]
    if let Ok(k) = std::env::var("CS2COACH_TEST_KEY") {
        return Some(k);
    }
    entry().ok()?.get_password().ok()
}

fn agent(seconds: u64) -> Agent {
    Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(seconds)))
        .http_status_as_error(false)
        .tls_config(TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build())
        .build()
        .into()
}

fn problem(status: u16, body: &Value) -> String {
    match status {
        401 | 403 => "Claude did not accept the API key. Check it and save it again.".into(),
        429 => "Too many requests for your API plan right now. Try again in a minute.".into(),
        500..=599 => "Claude is busy right now. Try again in a minute.".into(),
        _ => format!("Claude could not answer: {}", body.pointer("/error/message").and_then(Value::as_str).unwrap_or("unknown error")),
    }
}

#[tauri::command]
pub fn has_key() -> bool {
    key().is_some()
}

/// Checks the key with a free request, then stores it.
#[tauri::command]
pub async fn save_key(key: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let key = key.trim();
        let mut res = agent(20)
            .get(format!("{}/v1/models/{MODEL}", base()))
            .header("x-api-key", key)
            .header("anthropic-version", API_VERSION)
            .call()
            .map_err(|_| "Could not reach Claude. Check your internet connection.".to_string())?;
        let status = res.status().as_u16();
        if status != 200 {
            return Err(problem(status, &res.body_mut().read_json().unwrap_or(Value::Null)));
        }
        entry()?.set_password(key).map_err(|e| format!("Windows could not store the key: {e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn forget_key() -> Result<(), String> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Question {
    system: String,
    prompt: String,
    schema: Value,
    effort: String,
    max_tokens: u32,
    seconds: u64,
    match_id: String,
    rounds: Vec<u32>,
    max_shots: usize,
}

#[derive(Serialize, Debug)]
pub struct Answer {
    data: Value,
    cost: f64,
    shots: usize,
}

#[tauri::command]
pub async fn ask(watcher: State<'_, Watcher>, question: Question) -> Result<Answer, String> {
    let shots = watcher.shots(&question.match_id, &question.rounds, question.max_shots);
    tauri::async_runtime::spawn_blocking(move || {
        let key = key().ok_or("Add your API key on the AI Coach page first.")?;
        send(&base(), &key, &question, &shots)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn request(q: &Question, shots: &[Shot]) -> Value {
    let mut content = Vec::new();
    for s in shots {
        content.push(json!({ "type": "text", "text": s.label }));
        content.push(json!({
            "type": "image",
            "source": { "type": "base64", "media_type": "image/jpeg", "data": STANDARD.encode(s.jpeg.as_slice()) }
        }));
    }
    content.push(json!({ "type": "text", "text": q.prompt }));
    json!({
        "model": MODEL,
        "max_tokens": q.max_tokens,
        "system": q.system,
        "messages": [{ "role": "user", "content": content }],
        "output_config": { "effort": q.effort, "format": { "type": "json_schema", "schema": q.schema } }
    })
}

fn send(base: &str, key: &str, q: &Question, shots: &[Shot]) -> Result<Answer, String> {
    let mut res = agent(q.seconds)
        .post(format!("{base}/v1/messages"))
        .header("x-api-key", key)
        .header("anthropic-version", API_VERSION)
        .send_json(request(q, shots))
        .map_err(|e| match e {
            ureq::Error::Timeout(_) => "Claude took too long to answer.".to_string(),
            _ => "Could not reach Claude. Check your internet connection.".to_string(),
        })?;
    let status = res.status().as_u16();
    let body: Value = res.body_mut().read_json().map_err(|_| "Claude's answer could not be read.".to_string())?;
    if status != 200 {
        return Err(problem(status, &body));
    }
    read(&body, shots.len())
}

fn read(body: &Value, shots: usize) -> Result<Answer, String> {
    match body["stop_reason"].as_str() {
        Some("end_turn") => {}
        Some("max_tokens") => return Err("Claude's answer was cut off. Try again.".into()),
        Some("refusal") => return Err("Claude declined to answer this one.".into()),
        _ => return Err("Claude's answer was incomplete. Try again.".into()),
    }
    let text = body["content"]
        .as_array()
        .and_then(|blocks| blocks.iter().find(|b| b["type"] == "text"))
        .and_then(|b| b["text"].as_str())
        .ok_or("Claude sent an empty answer.")?;
    let data = serde_json::from_str(text).map_err(|_| "Claude's answer could not be read.".to_string())?;
    let count = |name: &str| body["usage"][name].as_f64().unwrap_or(0.0);
    let cost = (count("input_tokens") * INPUT_PRICE + count("output_tokens") * OUTPUT_PRICE) / 1_000_000.0;
    Ok(Answer { data, cost, shots })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{mpsc, Arc};

    fn question() -> Question {
        serde_json::from_value(json!({
            "system": "s", "prompt": "p", "schema": { "type": "object" }, "effort": "low", "maxTokens": 100,
            "seconds": 5, "matchId": "m", "rounds": [1], "maxShots": 6
        }))
        .unwrap()
    }

    fn serve(status: u16, reply: Value) -> (String, mpsc::Receiver<(String, Value)>) {
        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let url = format!("http://{}", server.server_addr());
        let (tx, rx) = mpsc::channel();
        std::thread::spawn(move || {
            let mut r = server.recv().unwrap();
            let key = r.headers().iter().find(|h| h.field.equiv("x-api-key")).unwrap().value.to_string();
            let sent = serde_json::from_reader(r.as_reader()).unwrap();
            tx.send((key, sent)).unwrap();
            r.respond(tiny_http::Response::from_string(reply.to_string()).with_status_code(status)).unwrap();
        });
        (url, rx)
    }

    #[test]
    fn sends_pictures_and_reads_the_answer() {
        let (url, rx) = serve(200, json!({
            "stop_reason": "end_turn",
            "content": [{ "type": "thinking", "thinking": "" }, { "type": "text", "text": "{\"headline\":\"Hold the angle\"}" }],
            "usage": { "input_tokens": 100_000, "output_tokens": 10_000 }
        }));
        let shots = [Shot { label: "Round 1, kill".into(), jpeg: Arc::new(vec![1, 2, 3]) }];
        let a = send(&url, "k", &question(), &shots).unwrap();
        assert_eq!(a.data["headline"], "Hold the angle");
        assert!((a.cost - 0.3).abs() < 1e-9);
        let (key, sent) = rx.recv().unwrap();
        assert_eq!(key, "k");
        assert_eq!(sent["model"], MODEL);
        let content = sent["messages"][0]["content"].as_array().unwrap();
        assert_eq!(content.len(), 3);
        assert_eq!(content[1]["source"]["data"], "AQID");
        assert_eq!(sent["output_config"]["effort"], "low");
    }

    #[test]
    fn explains_failures() {
        let (url, _rx) = serve(401, json!({ "error": { "message": "invalid x-api-key" } }));
        assert!(send(&url, "k", &question(), &[]).unwrap_err().contains("API key"));
        assert!(read(&json!({ "stop_reason": "refusal" }), 0).is_err());
        assert!(problem(400, &json!({ "error": { "message": "credit balance is too low" } })).contains("credit"));
    }
}
