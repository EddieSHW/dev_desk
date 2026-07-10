use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use grep_regex::{RegexMatcher, RegexMatcherBuilder};
use grep_searcher::{sinks::UTF8, BinaryDetection, SearcherBuilder};
use ignore::{WalkBuilder, WalkState};
use serde::Serialize;
use tauri::State;

use crate::db::Db;
use crate::error::{Error, Result};

const MAX_RESULTS: usize = 500;
const MAX_LINE_CHARS: usize = 500;

#[derive(Debug, Clone, Serialize)]
pub struct SearchMatch {
    pub file: String,
    pub line_number: u64,
    pub line: String,
}

fn scan_roots(db: &State<Db>) -> Result<Vec<String>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare("SELECT path FROM scan_roots ORDER BY path")?;
    let roots = stmt
        .query_map([], |row| row.get(0))?
        .collect::<rusqlite::Result<Vec<String>>>()?;
    if roots.is_empty() {
        return Err(Error::InvalidInput(
            "検索対象がありません。プロジェクトビューでスキャン対象ディレクトリを追加してください".into(),
        ));
    }
    Ok(roots)
}

fn regex_escape(text: &str) -> String {
    let mut escaped = String::with_capacity(text.len() * 2);
    for c in text.chars() {
        if !c.is_alphanumeric() && !c.is_whitespace() {
            escaped.push('\\');
        }
        escaped.push(c);
    }
    escaped
}

fn build_matcher(query: &str, case_sensitive: bool, regex: bool) -> Result<RegexMatcher> {
    let pattern = if regex {
        query.to_string()
    } else {
        regex_escape(query)
    };
    RegexMatcherBuilder::new()
        .case_insensitive(!case_sensitive)
        .build(&pattern)
        .map_err(|e| Error::InvalidInput(format!("不正な検索パターン: {e}")))
}

fn walk_builder(roots: &[String]) -> WalkBuilder {
    let mut builder = WalkBuilder::new(&roots[0]);
    for root in &roots[1..] {
        builder.add(root);
    }
    builder
}

fn run_text_search(
    roots: &[String],
    query: &str,
    case_sensitive: bool,
    regex: bool,
) -> Result<Vec<SearchMatch>> {
    let matcher = build_matcher(query, case_sensitive, regex)?;
    let results: Arc<Mutex<Vec<SearchMatch>>> = Arc::new(Mutex::new(Vec::new()));
    let count = Arc::new(AtomicUsize::new(0));

    walk_builder(roots).build_parallel().run(|| {
        let matcher = matcher.clone();
        let results = Arc::clone(&results);
        let count = Arc::clone(&count);
        let mut searcher = SearcherBuilder::new()
            .binary_detection(BinaryDetection::quit(b'\x00'))
            .build();
        Box::new(move |entry| {
            if count.load(Ordering::Relaxed) >= MAX_RESULTS {
                return WalkState::Quit;
            }
            let Ok(entry) = entry else {
                return WalkState::Continue;
            };
            if !entry.file_type().is_some_and(|t| t.is_file()) {
                return WalkState::Continue;
            }
            let path = entry.path().to_path_buf();
            let _ = searcher.search_path(
                &matcher,
                &path,
                UTF8(|line_number, line| {
                    if count.fetch_add(1, Ordering::Relaxed) >= MAX_RESULTS {
                        return Ok(false);
                    }
                    results.lock().unwrap().push(SearchMatch {
                        file: path.display().to_string(),
                        line_number,
                        line: line.trim_end().chars().take(MAX_LINE_CHARS).collect(),
                    });
                    Ok(true)
                }),
            );
            WalkState::Continue
        })
    });

    let mut matches = Arc::try_unwrap(results)
        .map(|m| m.into_inner().unwrap())
        .unwrap_or_default();
    matches.truncate(MAX_RESULTS);
    matches.sort_by(|a, b| a.file.cmp(&b.file).then(a.line_number.cmp(&b.line_number)));
    Ok(matches)
}

fn run_file_search(roots: &[String], query: &str) -> Vec<SearchMatch> {
    let needle = query.to_lowercase();
    let mut matches = Vec::new();
    for entry in walk_builder(roots).build().flatten() {
        if matches.len() >= MAX_RESULTS {
            break;
        }
        if !entry.file_type().is_some_and(|t| t.is_file()) {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_lowercase();
        if name.contains(&needle) {
            matches.push(SearchMatch {
                file: entry.path().display().to_string(),
                line_number: 0,
                line: String::new(),
            });
        }
    }
    matches
}

#[tauri::command]
pub fn search_text(
    db: State<Db>,
    query: String,
    case_sensitive: bool,
    regex: bool,
) -> Result<Vec<SearchMatch>> {
    if query.is_empty() {
        return Ok(Vec::new());
    }
    let roots = scan_roots(&db)?;
    run_text_search(&roots, &query, case_sensitive, regex)
}

#[tauri::command]
pub fn search_files(db: State<Db>, query: String) -> Result<Vec<SearchMatch>> {
    if query.is_empty() {
        return Ok(Vec::new());
    }
    let roots = scan_roots(&db)?;
    Ok(run_file_search(&roots, &query))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup(base_name: &str) -> std::path::PathBuf {
        let base = std::env::temp_dir().join(format!("{base_name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).unwrap();
        std::fs::write(base.join("hello.txt"), "foo\nDEVDESK_NEEDLE bar\n").unwrap();
        std::fs::write(base.join("other.rs"), "fn main() {}\n").unwrap();
        base
    }

    #[test]
    fn text_search_finds_needle_with_line_number() {
        let base = setup("devdesk-search-text");
        let roots = vec![base.display().to_string()];
        let matches = run_text_search(&roots, "devdesk_needle", false, false).unwrap();
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].line_number, 2);
        assert!(matches[0].line.contains("DEVDESK_NEEDLE"));
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn file_search_matches_by_name() {
        let base = setup("devdesk-search-file");
        let roots = vec![base.display().to_string()];
        let matches = run_file_search(&roots, "HELLO");
        assert_eq!(matches.len(), 1);
        assert!(matches[0].file.ends_with("hello.txt"));
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn escaped_query_does_not_act_as_regex() {
        let base = setup("devdesk-search-esc");
        std::fs::write(base.join("dots.txt"), "a.c\nabc\n").unwrap();
        let roots = vec![base.display().to_string()];
        let matches = run_text_search(&roots, "a.c", false, false).unwrap();
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].line, "a.c");
        std::fs::remove_dir_all(&base).unwrap();
    }
}
