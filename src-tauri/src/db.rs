use std::path::Path;
use std::sync::Mutex;

use rusqlite::Connection;

use crate::error::Result;

pub struct Db(pub Mutex<Connection>);

pub fn init(data_dir: &Path) -> Result<Db> {
    std::fs::create_dir_all(data_dir)?;
    let conn = Connection::open(data_dir.join("devdesk.db"))?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    migrate(&conn)?;
    Ok(Db(Mutex::new(conn)))
}

// PRAGMA user_version でスキーマ版数を管理する。
// 変更時は新しい version ブロックを下に追記する(既存ブロックは書き換えない)。
fn migrate(conn: &Connection) -> Result<()> {
    let version: i64 = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;

    if version < 1 {
        conn.execute_batch(
            "CREATE TABLE notes (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                title      TEXT NOT NULL,
                body       TEXT NOT NULL DEFAULT '',
                updated_at INTEGER NOT NULL
            );
            PRAGMA user_version = 1;",
        )?;
    }

    if version < 2 {
        conn.execute_batch(
            "CREATE TABLE scan_roots (
                id   INTEGER PRIMARY KEY AUTOINCREMENT,
                path TEXT NOT NULL UNIQUE
            );
            CREATE TABLE terminal_dirs (
                path         TEXT PRIMARY KEY,
                use_count    INTEGER NOT NULL DEFAULT 1,
                last_used_at INTEGER NOT NULL
            );
            CREATE TABLE api_history (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                method     TEXT NOT NULL,
                url        TEXT NOT NULL,
                headers    TEXT NOT NULL DEFAULT '[]',
                body       TEXT NOT NULL DEFAULT '',
                status     INTEGER,
                created_at INTEGER NOT NULL
            );
            CREATE TABLE api_saved (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                name       TEXT NOT NULL,
                method     TEXT NOT NULL,
                url        TEXT NOT NULL,
                headers    TEXT NOT NULL DEFAULT '[]',
                body       TEXT NOT NULL DEFAULT '',
                created_at INTEGER NOT NULL
            );
            PRAGMA user_version = 2;",
        )?;
    }

    if version < 3 {
        conn.execute_batch(
            "CREATE TABLE clipboard_items (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                content    TEXT NOT NULL,
                hash       TEXT NOT NULL UNIQUE,
                pinned     INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL
            );
            CREATE INDEX idx_clipboard_created ON clipboard_items (pinned DESC, created_at DESC);
            PRAGMA user_version = 3;",
        )?;
    }

    Ok(())
}

pub fn now_epoch() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrate_from_empty_creates_notes_table() {
        let conn = Connection::open_in_memory().unwrap();
        migrate(&conn).unwrap();
        let count: i64 = conn
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = 'notes'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(count, 1);
    }

    #[test]
    fn migrate_is_idempotent() {
        let conn = Connection::open_in_memory().unwrap();
        migrate(&conn).unwrap();
        migrate(&conn).unwrap();
    }
}
