use bollard::query_parameters::{
    ListContainersOptionsBuilder, ListImagesOptionsBuilder, LogsOptionsBuilder,
};
use bollard::Docker;
use futures_util::StreamExt;
use serde::Serialize;

use crate::error::{Error, Result};

#[derive(Debug, Serialize)]
pub struct ContainerInfo {
    pub id: String,
    pub name: String,
    pub image: String,
    pub state: String,
    pub status: String,
    pub ports: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct ImageInfo {
    pub id: String,
    pub tags: Vec<String>,
    pub size: i64,
    pub created: i64,
}

fn connect() -> Result<Docker> {
    Docker::connect_with_local_defaults().map_err(|e| {
        Error::InvalidInput(format!(
            "Docker デーモンに接続できません(起動していますか?): {e}"
        ))
    })
}

fn map_docker_err(e: bollard::errors::Error) -> Error {
    Error::InvalidInput(format!("Docker エラー: {e}"))
}

#[tauri::command]
pub async fn docker_ping() -> Result<String> {
    let docker = connect()?;
    let version = docker.version().await.map_err(map_docker_err)?;
    Ok(format!(
        "Docker {} (API {})",
        version.version.unwrap_or_default(),
        version.api_version.unwrap_or_default()
    ))
}

#[tauri::command]
pub async fn docker_containers() -> Result<Vec<ContainerInfo>> {
    let docker = connect()?;
    let options = ListContainersOptionsBuilder::new().all(true).build();
    let containers = docker
        .list_containers(Some(options))
        .await
        .map_err(map_docker_err)?;

    Ok(containers
        .into_iter()
        .map(|c| ContainerInfo {
            id: c.id.unwrap_or_default(),
            name: c
                .names
                .unwrap_or_default()
                .first()
                .map(|n| n.trim_start_matches('/').to_string())
                .unwrap_or_default(),
            image: c.image.unwrap_or_default(),
            state: c.state.map(|s| s.to_string()).unwrap_or_default(),
            status: c.status.unwrap_or_default(),
            ports: c
                .ports
                .unwrap_or_default()
                .iter()
                .map(|p| match p.public_port {
                    Some(public) => format!("{}:{}", public, p.private_port),
                    None => p.private_port.to_string(),
                })
                .collect(),
        })
        .collect())
}

#[tauri::command]
pub async fn docker_start(id: String) -> Result<()> {
    let docker = connect()?;
    docker
        .start_container(&id, None)
        .await
        .map_err(map_docker_err)
}

#[tauri::command]
pub async fn docker_stop(id: String) -> Result<()> {
    let docker = connect()?;
    docker
        .stop_container(&id, None)
        .await
        .map_err(map_docker_err)
}

#[tauri::command]
pub async fn docker_restart(id: String) -> Result<()> {
    let docker = connect()?;
    docker
        .restart_container(&id, None)
        .await
        .map_err(map_docker_err)
}

#[tauri::command]
pub async fn docker_logs(id: String, tail: u32) -> Result<String> {
    let docker = connect()?;
    let options = LogsOptionsBuilder::new()
        .stdout(true)
        .stderr(true)
        .timestamps(false)
        .tail(&tail.to_string())
        .build();
    let mut stream = docker.logs(&id, Some(options));
    let mut out = String::new();
    while let Some(chunk) = stream.next().await {
        match chunk {
            Ok(log) => out.push_str(&log.to_string()),
            Err(e) => return Err(map_docker_err(e)),
        }
    }
    Ok(out)
}

#[tauri::command]
pub async fn docker_images() -> Result<Vec<ImageInfo>> {
    let docker = connect()?;
    let options = ListImagesOptionsBuilder::new().all(false).build();
    let images = docker
        .list_images(Some(options))
        .await
        .map_err(map_docker_err)?;
    Ok(images
        .into_iter()
        .map(|img| ImageInfo {
            id: img.id.chars().take(19).collect(),
            tags: img.repo_tags,
            size: img.size,
            created: img.created,
        })
        .collect())
}
