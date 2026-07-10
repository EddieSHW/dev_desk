use crate::error::Result;

#[tauri::command]
pub fn file_read_text(path: String) -> Result<String> {
    Ok(std::fs::read_to_string(path)?)
}

#[tauri::command]
pub fn file_write_text(path: String, content: String) -> Result<()> {
    std::fs::write(path, content)?;
    Ok(())
}
