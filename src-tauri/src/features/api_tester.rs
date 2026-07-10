use std::time::{Duration, Instant};

use rusqlite::params;
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::db::{now_epoch, Db};
use crate::error::{Error, Result};

const BODY_DISPLAY_LIMIT: usize = 2 * 1024 * 1024;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Debug, Deserialize)]
pub struct ApiRequest {
    pub method: String,
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub body: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ApiResponse {
    pub status: u16,
    pub status_text: String,
    pub headers: Vec<(String, String)>,
    pub body: String,
    pub body_truncated: bool,
    pub elapsed_ms: u64,
    pub size_bytes: usize,
}

#[derive(Debug, Serialize)]
pub struct SavedRequest {
    pub id: i64,
    pub name: String,
    pub method: String,
    pub url: String,
    pub headers: String,
    pub body: String,
}

#[derive(Debug, Serialize)]
pub struct HistoryEntry {
    pub id: i64,
    pub method: String,
    pub url: String,
    pub headers: String,
    pub body: String,
    pub status: Option<u16>,
    pub created_at: i64,
}

#[tauri::command]
pub async fn api_send(db: State<'_, Db>, req: ApiRequest) -> Result<ApiResponse> {
    let method = reqwest::Method::from_bytes(req.method.as_bytes())
        .map_err(|_| Error::InvalidInput(format!("不正なHTTPメソッド: {}", req.method)))?;

    let client = reqwest::Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .build()?;
    let mut builder = client.request(method, &req.url);
    for (key, value) in &req.headers {
        if !key.trim().is_empty() {
            builder = builder.header(key.trim(), value.as_str());
        }
    }
    if let Some(body) = &req.body {
        if !body.is_empty() {
            builder = builder.body(body.clone());
        }
    }

    let started = Instant::now();
    let outcome = builder.send().await;
    let status_for_history = outcome.as_ref().ok().map(|r| r.status().as_u16());
    record_history(&db, &req, status_for_history);

    let response = outcome?;
    let status = response.status();
    let headers = response
        .headers()
        .iter()
        .map(|(k, v)| {
            (
                k.to_string(),
                v.to_str().unwrap_or("<バイナリ値>").to_string(),
            )
        })
        .collect();
    let bytes = response.bytes().await?;
    let elapsed_ms = started.elapsed().as_millis() as u64;

    let size_bytes = bytes.len();
    let body_truncated = size_bytes > BODY_DISPLAY_LIMIT;
    let display = &bytes[..size_bytes.min(BODY_DISPLAY_LIMIT)];
    let body = String::from_utf8_lossy(display).into_owned();

    Ok(ApiResponse {
        status: status.as_u16(),
        status_text: status.canonical_reason().unwrap_or("").to_string(),
        headers,
        body,
        body_truncated,
        elapsed_ms,
        size_bytes,
    })
}

fn record_history(db: &State<'_, Db>, req: &ApiRequest, status: Option<u16>) {
    let conn = db.0.lock().unwrap();
    let headers = serde_json::to_string(&req.headers).unwrap_or_else(|_| "[]".into());
    // 履歴の記録失敗でリクエスト結果の表示を妨げない
    let _ = conn.execute(
        "INSERT INTO api_history (method, url, headers, body, status, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            req.method,
            req.url,
            headers,
            req.body.as_deref().unwrap_or(""),
            status,
            now_epoch()
        ],
    );
}

#[tauri::command]
pub fn api_history_list(db: State<Db>) -> Result<Vec<HistoryEntry>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT id, method, url, headers, body, status, created_at
         FROM api_history ORDER BY id DESC LIMIT 50",
    )?;
    let entries = stmt
        .query_map([], |row| {
            Ok(HistoryEntry {
                id: row.get(0)?,
                method: row.get(1)?,
                url: row.get(2)?,
                headers: row.get(3)?,
                body: row.get(4)?,
                status: row.get(5)?,
                created_at: row.get(6)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(entries)
}

#[tauri::command]
pub fn api_history_clear(db: State<Db>) -> Result<()> {
    let conn = db.0.lock().unwrap();
    conn.execute("DELETE FROM api_history", [])?;
    Ok(())
}

#[tauri::command]
pub fn api_saved_list(db: State<Db>) -> Result<Vec<SavedRequest>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT id, name, method, url, headers, body FROM api_saved ORDER BY name",
    )?;
    let entries = stmt
        .query_map([], |row| {
            Ok(SavedRequest {
                id: row.get(0)?,
                name: row.get(1)?,
                method: row.get(2)?,
                url: row.get(3)?,
                headers: row.get(4)?,
                body: row.get(5)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(entries)
}

#[tauri::command]
pub fn api_saved_create(
    db: State<Db>,
    name: String,
    method: String,
    url: String,
    headers: String,
    body: String,
) -> Result<i64> {
    let conn = db.0.lock().unwrap();
    conn.execute(
        "INSERT INTO api_saved (name, method, url, headers, body, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![name, method, url, headers, body, now_epoch()],
    )?;
    Ok(conn.last_insert_rowid())
}

#[tauri::command]
pub fn api_saved_delete(db: State<Db>, id: i64) -> Result<()> {
    let conn = db.0.lock().unwrap();
    conn.execute("DELETE FROM api_saved WHERE id = ?1", params![id])?;
    Ok(())
}
