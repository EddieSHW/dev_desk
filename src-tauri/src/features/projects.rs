use std::path::Path;
use std::process::Command;

use rusqlite::params;
use serde::Serialize;
use tauri::State;

use crate::db::Db;
use crate::error::{Error, Result};

const SKIP_DIRS: &[&str] = &[
    "node_modules",
    "target",
    "dist",
    "build",
    "venv",
    ".venv",
    "__pycache__",
];
const MAX_DEPTH: usize = 4;

#[derive(Debug, Serialize)]
pub struct Project {
    pub path: String,
    pub name: String,
    pub branch: Option<String>,
    pub last_commit_at: i64,
    pub last_commit_summary: Option<String>,
}

#[tauri::command]
pub fn projects_roots_list(db: State<Db>) -> Result<Vec<String>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare("SELECT path FROM scan_roots ORDER BY path")?;
    let roots = stmt
        .query_map([], |row| row.get(0))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(roots)
}

#[tauri::command]
pub fn projects_roots_add(db: State<Db>, path: String) -> Result<()> {
    if !Path::new(&path).is_dir() {
        return Err(Error::Io(std::io::Error::new(
            std::io::ErrorKind::NotFound,
            format!("ディレクトリが存在しません: {path}"),
        )));
    }
    let conn = db.0.lock().unwrap();
    conn.execute(
        "INSERT OR IGNORE INTO scan_roots (path) VALUES (?1)",
        params![path],
    )?;
    Ok(())
}

#[tauri::command]
pub fn projects_roots_remove(db: State<Db>, path: String) -> Result<()> {
    let conn = db.0.lock().unwrap();
    conn.execute("DELETE FROM scan_roots WHERE path = ?1", params![path])?;
    Ok(())
}

#[tauri::command]
pub fn projects_scan(db: State<Db>) -> Result<Vec<Project>> {
    let roots = projects_roots_list(db)?;
    let mut projects = Vec::new();
    for root in roots {
        scan_dir(Path::new(&root), 0, &mut projects);
    }
    projects.sort_by(|a, b| b.last_commit_at.cmp(&a.last_commit_at));
    Ok(projects)
}

fn scan_dir(dir: &Path, depth: usize, out: &mut Vec<Project>) {
    if dir.join(".git").exists() {
        out.push(read_project(dir));
        return;
    }
    if depth >= MAX_DEPTH {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if name.starts_with('.') || SKIP_DIRS.contains(&name.as_ref()) {
            continue;
        }
        scan_dir(&path, depth + 1, out);
    }
}

fn read_project(dir: &Path) -> Project {
    let name = dir
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| dir.display().to_string());
    let mut project = Project {
        path: dir.display().to_string(),
        name,
        branch: None,
        last_commit_at: 0,
        last_commit_summary: None,
    };
    let Ok(repo) = git2::Repository::open(dir) else {
        return project;
    };
    if let Ok(head) = repo.head() {
        project.branch = head.shorthand().ok().map(String::from);
        if let Ok(commit) = head.peel_to_commit() {
            project.last_commit_at = commit.time().seconds();
            project.last_commit_summary = commit.summary().ok().flatten().map(String::from);
        }
    }
    project
}

// GUI エディタのみを候補にする。ターミナルエディタ($EDITOR の nvim 等)は
// 単体起動できないため対象外。
#[tauri::command]
pub fn project_open_editor(path: String) -> Result<String> {
    let candidates: Vec<String> = std::env::var("VISUAL")
        .ok()
        .filter(|v| !v.is_empty())
        .into_iter()
        .chain(["code", "codium", "zed", "subl"].iter().map(|s| s.to_string()))
        .collect();

    for editor in &candidates {
        if Command::new(editor).arg(&path).spawn().is_ok() {
            return Ok(editor.clone());
        }
    }
    Err(Error::Io(std::io::Error::new(
        std::io::ErrorKind::NotFound,
        "GUI エディタが見つかりません($VISUAL を設定するか code/zed 等をインストールしてください)",
    )))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_repo_with_commit(dir: &Path) {
        let repo = git2::Repository::init(dir).unwrap();
        let sig = git2::Signature::now("test", "test@example.com").unwrap();
        let tree_id = repo.index().unwrap().write_tree().unwrap();
        let tree = repo.find_tree(tree_id).unwrap();
        repo.commit(Some("HEAD"), &sig, &sig, "initial", &tree, &[])
            .unwrap();
    }

    #[test]
    fn scan_finds_git_repos_and_skips_excluded_dirs() {
        let base = std::env::temp_dir().join(format!("devdesk-scan-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let repo_dir = base.join("sub/myrepo");
        std::fs::create_dir_all(&repo_dir).unwrap();
        make_repo_with_commit(&repo_dir);
        let skipped = base.join("node_modules/hidden-repo");
        std::fs::create_dir_all(&skipped).unwrap();
        make_repo_with_commit(&skipped);

        let mut out = Vec::new();
        scan_dir(&base, 0, &mut out);

        assert_eq!(out.len(), 1);
        assert_eq!(out[0].name, "myrepo");
        assert!(out[0].last_commit_at > 0);
        assert_eq!(out[0].last_commit_summary.as_deref(), Some("initial"));

        std::fs::remove_dir_all(&base).unwrap();
    }
}
