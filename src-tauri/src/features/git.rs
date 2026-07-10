use git2::{BranchType, Repository, Status, StatusOptions};
use serde::Serialize;

use crate::error::Result;

#[derive(Debug, Serialize)]
pub struct FileEntry {
    pub path: String,
    pub change: String,
}

#[derive(Debug, Serialize)]
pub struct CommitInfo {
    pub id: String,
    pub summary: String,
    pub author: String,
    pub time: i64,
}

#[derive(Debug, Serialize)]
pub struct RepoStatus {
    pub path: String,
    pub branch: Option<String>,
    pub detached: bool,
    pub upstream: Option<String>,
    pub ahead: usize,
    pub behind: usize,
    pub staged: Vec<FileEntry>,
    pub unstaged: Vec<FileEntry>,
    pub untracked: Vec<FileEntry>,
    pub commits: Vec<CommitInfo>,
}

#[tauri::command]
pub fn git_status(path: String) -> Result<RepoStatus> {
    let repo = Repository::open(&path)?;
    let mut result = RepoStatus {
        path,
        branch: None,
        detached: repo.head_detached().unwrap_or(false),
        upstream: None,
        ahead: 0,
        behind: 0,
        staged: Vec::new(),
        unstaged: Vec::new(),
        untracked: Vec::new(),
        commits: Vec::new(),
    };

    if let Ok(head) = repo.head() {
        result.branch = head.shorthand().ok().map(String::from);
        collect_ahead_behind(&repo, &mut result);
        collect_commits(&repo, &mut result);
    }
    collect_statuses(&repo, &mut result)?;
    Ok(result)
}

fn collect_ahead_behind(repo: &Repository, result: &mut RepoStatus) {
    let Some(branch_name) = &result.branch else {
        return;
    };
    let Ok(local) = repo.find_branch(branch_name, BranchType::Local) else {
        return;
    };
    let Ok(upstream) = local.upstream() else {
        return;
    };
    result.upstream = upstream
        .name()
        .ok()
        .flatten()
        .map(String::from);
    if let (Some(local_oid), Some(upstream_oid)) =
        (local.get().target(), upstream.get().target())
    {
        if let Ok((ahead, behind)) = repo.graph_ahead_behind(local_oid, upstream_oid) {
            result.ahead = ahead;
            result.behind = behind;
        }
    }
}

fn collect_commits(repo: &Repository, result: &mut RepoStatus) {
    let Ok(mut revwalk) = repo.revwalk() else {
        return;
    };
    if revwalk.push_head().is_err() {
        return;
    }
    for oid in revwalk.flatten().take(20) {
        let Ok(commit) = repo.find_commit(oid) else {
            continue;
        };
        result.commits.push(CommitInfo {
            id: oid.to_string()[..8].to_string(),
            summary: commit.summary().ok().flatten().unwrap_or("").to_string(),
            author: commit.author().name().unwrap_or("").to_string(),
            time: commit.time().seconds(),
        });
    }
}

fn collect_statuses(repo: &Repository, result: &mut RepoStatus) -> Result<()> {
    let mut opts = StatusOptions::new();
    opts.include_untracked(true).recurse_untracked_dirs(true);
    let statuses = repo.statuses(Some(&mut opts))?;

    for entry in statuses.iter() {
        let path = entry.path().unwrap_or("").to_string();
        let s = entry.status();

        if let Some(change) = index_change(s) {
            result.staged.push(FileEntry {
                path: path.clone(),
                change: change.to_string(),
            });
        }
        if let Some(change) = worktree_change(s) {
            result.unstaged.push(FileEntry {
                path: path.clone(),
                change: change.to_string(),
            });
        }
        if s.contains(Status::WT_NEW) {
            result.untracked.push(FileEntry {
                path,
                change: "new".to_string(),
            });
        }
    }
    Ok(())
}

fn index_change(s: Status) -> Option<&'static str> {
    if s.contains(Status::INDEX_NEW) {
        Some("new")
    } else if s.contains(Status::INDEX_MODIFIED) {
        Some("modified")
    } else if s.contains(Status::INDEX_DELETED) {
        Some("deleted")
    } else if s.contains(Status::INDEX_RENAMED) {
        Some("renamed")
    } else if s.contains(Status::INDEX_TYPECHANGE) {
        Some("typechange")
    } else {
        None
    }
}

fn worktree_change(s: Status) -> Option<&'static str> {
    if s.contains(Status::WT_MODIFIED) {
        Some("modified")
    } else if s.contains(Status::WT_DELETED) {
        Some("deleted")
    } else if s.contains(Status::WT_RENAMED) {
        Some("renamed")
    } else if s.contains(Status::WT_TYPECHANGE) {
        Some("typechange")
    } else {
        None
    }
}
