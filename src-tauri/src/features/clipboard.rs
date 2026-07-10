use std::hash::{Hash, Hasher};
use std::sync::Mutex;
use std::time::Duration;

use rusqlite::params;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::db::{now_epoch, Db};
use crate::error::{Error, Result};

const POLL_INTERVAL: Duration = Duration::from_millis(800);
const MAX_ITEMS: i64 = 500;
// 巨大なコピー(画像のbase64等)で履歴DBが肥大化するのを防ぐ
const MAX_CONTENT_BYTES: usize = 200 * 1024;

pub const EVENT_CHANGED: &str = "clipboard://changed";

// ウォッチャー初期化に失敗したときのエラーメッセージ(黙って空にしない)
pub struct WatcherStatus(pub Mutex<Option<String>>);

// set_text したテキストは自プロセスが提供元である間しか保持されない環境
// (X11/Wayland)があるため、Clipboard インスタンスをアプリ生存中保持する
pub struct ClipboardWriter(pub Mutex<Option<arboard::Clipboard>>);

#[derive(Debug, Clone, Serialize)]
pub struct ClipboardItem {
    pub id: i64,
    pub content: String,
    pub pinned: bool,
    pub created_at: i64,
}

pub fn start_watcher(app: AppHandle) {
    std::thread::spawn(move || {
        let mut clipboard = match arboard::Clipboard::new() {
            Ok(c) => c,
            Err(e) => {
                let msg = format!("クリップボードにアクセスできません: {e}");
                eprintln!("[clipboard] {msg}");
                let status = app.state::<WatcherStatus>();
                *status.0.lock().unwrap() = Some(msg);
                return;
            }
        };
        let mut last: Option<String> = None;
        loop {
            std::thread::sleep(POLL_INTERVAL);
            // 空クリップボードや非テキストはエラーになるので無視して次を待つ
            let Ok(text) = clipboard.get_text() else {
                continue;
            };
            if text.is_empty() || text.len() > MAX_CONTENT_BYTES {
                continue;
            }
            if last.as_deref() == Some(text.as_str()) {
                continue;
            }
            last = Some(text.clone());
            match store(&app, &text) {
                Ok(item) => {
                    let _ = app.emit(EVENT_CHANGED, &item);
                }
                Err(e) => eprintln!("[clipboard] 保存失敗: {e}"),
            }
        }
    });
}

fn content_hash(text: &str) -> String {
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    text.hash(&mut hasher);
    format!("{:016x}", hasher.finish())
}

fn store(app: &AppHandle, text: &str) -> Result<ClipboardItem> {
    let db = app.state::<Db>();
    let conn = db.0.lock().unwrap();
    let now = now_epoch();
    conn.execute(
        "INSERT INTO clipboard_items (content, hash, pinned, created_at) VALUES (?1, ?2, 0, ?3)
         ON CONFLICT(hash) DO UPDATE SET created_at = ?3",
        params![text, content_hash(text), now],
    )?;
    conn.execute(
        "DELETE FROM clipboard_items WHERE pinned = 0 AND id NOT IN (
            SELECT id FROM clipboard_items WHERE pinned = 0
            ORDER BY created_at DESC LIMIT ?1
        )",
        params![MAX_ITEMS],
    )?;
    let item = conn.query_row(
        "SELECT id, content, pinned, created_at FROM clipboard_items WHERE hash = ?1",
        params![content_hash(text)],
        row_to_item,
    )?;
    Ok(item)
}

fn row_to_item(row: &rusqlite::Row) -> rusqlite::Result<ClipboardItem> {
    Ok(ClipboardItem {
        id: row.get(0)?,
        content: row.get(1)?,
        pinned: row.get::<_, i64>(2)? != 0,
        created_at: row.get(3)?,
    })
}

#[tauri::command]
pub fn clipboard_watcher_status(status: State<WatcherStatus>) -> Option<String> {
    status.0.lock().unwrap().clone()
}

#[tauri::command]
pub fn clipboard_list(db: State<Db>) -> Result<Vec<ClipboardItem>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT id, content, pinned, created_at FROM clipboard_items
         ORDER BY pinned DESC, created_at DESC",
    )?;
    let items = stmt
        .query_map([], row_to_item)?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(items)
}

#[tauri::command]
pub fn clipboard_copy(
    db: State<Db>,
    writer: State<ClipboardWriter>,
    id: i64,
) -> Result<()> {
    let content: String = {
        let conn = db.0.lock().unwrap();
        conn.query_row(
            "SELECT content FROM clipboard_items WHERE id = ?1",
            params![id],
            |row| row.get(0),
        )?
    };
    let mut guard = writer.0.lock().unwrap();
    if guard.is_none() {
        *guard = Some(
            arboard::Clipboard::new()
                .map_err(|e| Error::InvalidInput(format!("クリップボードにアクセスできません: {e}")))?,
        );
    }
    guard
        .as_mut()
        .unwrap()
        .set_text(content)
        .map_err(|e| Error::InvalidInput(format!("コピーに失敗しました: {e}")))?;
    Ok(())
}

#[tauri::command]
pub fn clipboard_pin(db: State<Db>, id: i64, pinned: bool) -> Result<()> {
    let conn = db.0.lock().unwrap();
    conn.execute(
        "UPDATE clipboard_items SET pinned = ?1 WHERE id = ?2",
        params![pinned as i64, id],
    )?;
    Ok(())
}

#[tauri::command]
pub fn clipboard_delete(db: State<Db>, id: i64) -> Result<()> {
    let conn = db.0.lock().unwrap();
    conn.execute("DELETE FROM clipboard_items WHERE id = ?1", params![id])?;
    Ok(())
}

#[tauri::command]
pub fn clipboard_clear(db: State<Db>) -> Result<()> {
    let conn = db.0.lock().unwrap();
    conn.execute("DELETE FROM clipboard_items WHERE pinned = 0", [])?;
    Ok(())
}
