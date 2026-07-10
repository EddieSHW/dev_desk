use std::path::Path;
use std::process::Command;

use rusqlite::params;
use serde::Serialize;
use tauri::State;

use crate::db::{now_epoch, Db};
use crate::error::{Error, Result};

// (バイナリ名, 作業ディレクトリ指定引数)。上から順に検出する。
// gnome-terminal / konsole はサーバープロセス経由で起動するため
// cwd の継承が効かず、引数での指定が必須。
const KNOWN_TERMINALS: &[(&str, &str)] = &[
    ("kitty", "--directory"),
    ("alacritty", "--working-directory"),
    ("foot", "--working-directory"),
    ("wezterm", ""),
    ("ghostty", ""),
    ("konsole", "--workdir"),
    ("gnome-terminal", "--working-directory"),
];

#[derive(Debug, Serialize)]
pub struct TerminalDir {
    pub path: String,
    pub use_count: i64,
    pub last_used_at: i64,
}

fn find_in_path(bin: &str) -> bool {
    let Some(paths) = std::env::var_os("PATH") else {
        return false;
    };
    std::env::split_paths(&paths).any(|dir| dir.join(bin).is_file())
}

fn detect() -> Option<(String, String)> {
    if let Ok(term) = std::env::var("TERMINAL") {
        if !term.is_empty() && find_in_path(&term) {
            let dir_arg = KNOWN_TERMINALS
                .iter()
                .find(|(name, _)| *name == term)
                .map(|(_, arg)| *arg)
                .unwrap_or("");
            return Some((term, dir_arg.to_string()));
        }
    }
    KNOWN_TERMINALS
        .iter()
        .find(|(name, _)| find_in_path(name))
        .map(|(name, arg)| (name.to_string(), arg.to_string()))
}

#[tauri::command]
pub fn terminal_detect() -> Option<String> {
    detect().map(|(name, _)| name)
}

#[tauri::command]
pub fn terminal_open(db: State<Db>, path: String) -> Result<()> {
    if !Path::new(&path).is_dir() {
        return Err(Error::Io(std::io::Error::new(
            std::io::ErrorKind::NotFound,
            format!("ディレクトリが存在しません: {path}"),
        )));
    }
    let (term, dir_arg) = detect().ok_or_else(|| {
        Error::Io(std::io::Error::new(
            std::io::ErrorKind::NotFound,
            "ターミナルが見つかりません。$TERMINAL を設定してください",
        ))
    })?;

    let mut cmd = Command::new(&term);
    if term == "wezterm" {
        cmd.args(["start", "--cwd", &path]);
    } else if !dir_arg.is_empty() {
        cmd.arg(dir_arg).arg(&path);
    }
    cmd.current_dir(&path);
    cmd.spawn()?;

    let conn = db.0.lock().unwrap();
    conn.execute(
        "INSERT INTO terminal_dirs (path, use_count, last_used_at) VALUES (?1, 1, ?2)
         ON CONFLICT(path) DO UPDATE SET use_count = use_count + 1, last_used_at = ?2",
        params![path, now_epoch()],
    )?;
    Ok(())
}

#[tauri::command]
pub fn terminal_recent_dirs(db: State<Db>) -> Result<Vec<TerminalDir>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT path, use_count, last_used_at FROM terminal_dirs
         ORDER BY last_used_at DESC LIMIT 30",
    )?;
    let dirs = stmt
        .query_map([], |row| {
            Ok(TerminalDir {
                path: row.get(0)?,
                use_count: row.get(1)?,
                last_used_at: row.get(2)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(dirs)
}

#[tauri::command]
pub fn terminal_dir_remove(db: State<Db>, path: String) -> Result<()> {
    let conn = db.0.lock().unwrap();
    conn.execute("DELETE FROM terminal_dirs WHERE path = ?1", params![path])?;
    Ok(())
}
