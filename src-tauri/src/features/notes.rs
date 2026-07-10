use rusqlite::params;
use serde::Serialize;
use tauri::State;

use crate::db::{now_epoch, Db};
use crate::error::Result;

#[derive(Debug, Serialize)]
pub struct Note {
    pub id: i64,
    pub title: String,
    pub body: String,
    pub updated_at: i64,
}

#[tauri::command]
pub fn notes_list(db: State<Db>) -> Result<Vec<Note>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT id, title, body, updated_at FROM notes ORDER BY updated_at DESC",
    )?;
    let notes = stmt
        .query_map([], |row| {
            Ok(Note {
                id: row.get(0)?,
                title: row.get(1)?,
                body: row.get(2)?,
                updated_at: row.get(3)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(notes)
}

#[tauri::command]
pub fn notes_create(db: State<Db>, title: String) -> Result<Note> {
    let conn = db.0.lock().unwrap();
    let now = now_epoch();
    conn.execute(
        "INSERT INTO notes (title, body, updated_at) VALUES (?1, '', ?2)",
        params![title, now],
    )?;
    Ok(Note {
        id: conn.last_insert_rowid(),
        title,
        body: String::new(),
        updated_at: now,
    })
}

#[tauri::command]
pub fn notes_update(db: State<Db>, id: i64, title: String, body: String) -> Result<()> {
    let conn = db.0.lock().unwrap();
    conn.execute(
        "UPDATE notes SET title = ?1, body = ?2, updated_at = ?3 WHERE id = ?4",
        params![title, body, now_epoch(), id],
    )?;
    Ok(())
}

#[tauri::command]
pub fn notes_delete(db: State<Db>, id: i64) -> Result<()> {
    let conn = db.0.lock().unwrap();
    conn.execute("DELETE FROM notes WHERE id = ?1", params![id])?;
    Ok(())
}
