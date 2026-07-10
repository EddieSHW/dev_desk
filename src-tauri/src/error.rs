#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("データベースエラー: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("IOエラー: {0}")]
    Io(#[from] std::io::Error),
    #[error("Gitエラー: {0}")]
    Git(#[from] git2::Error),
    #[error("HTTPエラー: {0}")]
    Http(#[from] reqwest::Error),
    #[error("{0}")]
    InvalidInput(String),
}

// Tauri コマンドの戻り値としてフロントに渡すため、メッセージ文字列に落とす
impl serde::Serialize for Error {
    fn serialize<S: serde::Serializer>(
        &self,
        serializer: S,
    ) -> std::result::Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.to_string())
    }
}

pub type Result<T> = std::result::Result<T, Error>;
