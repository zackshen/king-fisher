use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use axum::{
    extract::{Multipart, Path, Query, State},
    http::{header, StatusCode},
    response::IntoResponse,
    Json,
};
use rusqlite::Connection;
use serde::Deserialize;
use uuid::Uuid;

use crate::db;
use crate::models::{
    CompleteMonitorTaskRequest, CreateRecordRequest, CreateTemplateRequest,
    UpdateMonitorConfigRequest, UpdateRecordRequest, UpdateTemplateRequest,
};
use crate::monitor;

#[derive(Clone)]
pub struct AppState {
    pub db: Arc<Mutex<Connection>>,
    pub storage_dir: PathBuf,
}

#[derive(Debug, Deserialize)]
pub struct RecordsQuery {
    pub template_id: Option<String>,
    pub status: Option<String>,
    pub search: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct DashboardQuery {
    pub template_id: Option<String>,
}

fn internal_err<E: std::fmt::Display>(err: E) -> (StatusCode, String) {
    (StatusCode::INTERNAL_SERVER_ERROR, err.to_string())
}

// ---------- Health ----------
pub async fn health() -> impl IntoResponse {
    Json(serde_json::json!({ "status": "ok", "service": "king-fisher-backend" }))
}

// ---------- Dashboard ----------
pub async fn get_dashboard(
    State(state): State<AppState>,
    Query(q): Query<DashboardQuery>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let stats = db::get_dashboard_stats(&conn, q.template_id.as_deref()).map_err(internal_err)?;
    Ok(Json(stats))
}

// ---------- Templates ----------
pub async fn list_templates(
    State(state): State<AppState>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let templates = db::list_templates(&conn).map_err(internal_err)?;
    Ok(Json(templates))
}

pub async fn create_template(
    State(state): State<AppState>,
    Json(payload): Json<CreateTemplateRequest>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let tpl = db::create_template(&conn, &payload).map_err(internal_err)?;
    Ok((StatusCode::CREATED, Json(tpl)))
}

pub async fn update_template(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateTemplateRequest>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    match db::update_template(&conn, &id, &payload).map_err(internal_err)? {
        Some(tpl) => Ok(Json(tpl).into_response()),
        None => Ok((StatusCode::NOT_FOUND, "Template not found").into_response()),
    }
}

pub async fn delete_template(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    if db::delete_template(&conn, &id).map_err(internal_err)? {
        Ok(StatusCode::NO_CONTENT.into_response())
    } else {
        Ok((StatusCode::NOT_FOUND, "Template not found").into_response())
    }
}

// ---------- PDF Files ----------
pub async fn list_files(
    State(state): State<AppState>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let files = db::list_pdf_files(&conn).map_err(internal_err)?;
    Ok(Json(files))
}

pub async fn upload_file(
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let mut filename = String::from("document.pdf");
    let mut file_bytes: Option<Vec<u8>> = None;
    let mut template_id: Option<String> = None;
    let mut page_count: i32 = 1;

    while let Some(field) = multipart.next_field().await.map_err(internal_err)? {
        let name = field.name().unwrap_or("").to_string();
        if name == "file" {
            if let Some(fname) = field.file_name() {
                filename = fname.to_string();
            }
            let data = field.bytes().await.map_err(internal_err)?;
            file_bytes = Some(data.to_vec());
        } else if name == "template_id" {
            let val = field.text().await.map_err(internal_err)?;
            if !val.trim().is_empty() {
                template_id = Some(val);
            }
        } else if name == "page_count" {
            if let Ok(text) = field.text().await {
                if let Ok(n) = text.trim().parse::<i32>() {
                    page_count = n.max(1);
                }
            }
        }
    }

    let bytes = file_bytes.ok_or((StatusCode::BAD_REQUEST, "Missing PDF file field".to_string()))?;
    let content_hash = db::sha256_hex(&bytes);

    {
        let conn = state.db.lock().map_err(internal_err)?;
        if let Some(existing) = db::find_pdf_by_hash(&conn, &content_hash).map_err(internal_err)? {
            return Ok((
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "duplicate",
                    "message": format!("文件「{}」与已上传的「{}」内容完全一致，已自动去重", filename, existing.filename),
                    "existing": existing
                })),
            )
                .into_response());
        }
    }

    let id = format!("pdf-{}", &Uuid::new_v4().to_string()[..8]);
    fs::create_dir_all(&state.storage_dir).map_err(internal_err)?;
    let disk_path = state.storage_dir.join(format!("{}.pdf", id));
    fs::write(&disk_path, &bytes).map_err(internal_err)?;

    let conn = state.db.lock().map_err(internal_err)?;
    let pdf = db::insert_pdf_file(
        &conn,
        &id,
        &filename,
        bytes.len() as i64,
        page_count,
        &disk_path.to_string_lossy(),
        &content_hash,
        template_id.as_deref(),
    )
    .map_err(internal_err)?;

    Ok((StatusCode::CREATED, Json(pdf)).into_response())
}

pub async fn get_file_content(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let entry = db::get_pdf_file_path(&conn, &id).map_err(internal_err)?;
    drop(conn);

    match entry {
        Some((path, filename)) => {
            let bytes = fs::read(&path).map_err(internal_err)?;
            let disposition = format!("inline; filename=\"{}\"", filename.replace('"', ""));
            Ok((
                [
                    (header::CONTENT_TYPE, "application/pdf".to_string()),
                    (header::CONTENT_DISPOSITION, disposition),
                ],
                bytes,
            )
                .into_response())
        }
        None => Ok((StatusCode::NOT_FOUND, "PDF file not found").into_response()),
    }
}

pub async fn delete_file(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let removed = db::delete_pdf_file(&conn, &id).map_err(internal_err)?;
    drop(conn);

    if let Some(path) = removed {
        let _ = fs::remove_file(path);
        Ok(StatusCode::NO_CONTENT.into_response())
    } else {
        Ok((StatusCode::NOT_FOUND, "PDF file not found").into_response())
    }
}

// ---------- Records ----------
pub async fn list_records(
    State(state): State<AppState>,
    Query(q): Query<RecordsQuery>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let records = db::list_records(
        &conn,
        q.template_id.as_deref(),
        q.status.as_deref(),
        q.search.as_deref(),
    )
    .map_err(internal_err)?;
    Ok(Json(records))
}

pub async fn create_record(
    State(state): State<AppState>,
    Json(payload): Json<CreateRecordRequest>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let rec = db::create_record(&conn, &payload).map_err(internal_err)?;
    Ok((StatusCode::CREATED, Json(rec)))
}

pub async fn update_record(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateRecordRequest>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    match db::update_record(&conn, &id, &payload).map_err(internal_err)? {
        Some(rec) => Ok(Json(rec).into_response()),
        None => Ok((StatusCode::NOT_FOUND, "Record not found").into_response()),
    }
}

pub async fn delete_record(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    if db::delete_record(&conn, &id).map_err(internal_err)? {
        Ok(StatusCode::NO_CONTENT.into_response())
    } else {
        Ok((StatusCode::NOT_FOUND, "Record not found").into_response())
    }
}

// ---------- Directory Monitor ----------
pub async fn get_monitor_config(
    State(state): State<AppState>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let cfg = db::get_monitor_config(&conn).map_err(internal_err)?;
    Ok(Json(cfg))
}

pub async fn update_monitor_config(
    State(state): State<AppState>,
    Json(payload): Json<UpdateMonitorConfigRequest>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let cfg = db::update_monitor_config(&conn, &payload).map_err(internal_err)?;
    Ok(Json(cfg))
}

pub async fn list_monitor_logs(
    State(state): State<AppState>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let logs = db::list_monitor_logs(&conn, 100).map_err(internal_err)?;
    Ok(Json(logs))
}

pub async fn clear_monitor_logs(
    State(state): State<AppState>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    db::clear_monitor_logs(&conn).map_err(internal_err)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn trigger_monitor_scan(
    State(state): State<AppState>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let summary = tokio::task::spawn_blocking(move || monitor::scan_watch_dir_once(&state, true))
        .await
        .map_err(internal_err)?;
    Ok(Json(summary))
}

pub async fn list_pending_monitor_pdfs(
    State(state): State<AppState>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let pending = db::list_pending_monitor_pdfs(&conn).map_err(internal_err)?;
    Ok(Json(pending))
}

pub async fn complete_monitor_task(
    State(state): State<AppState>,
    Json(payload): Json<CompleteMonitorTaskRequest>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let _ = db::update_pdf_page_count(&conn, &payload.pdf_file_id, payload.page_count);
    let rec = db::create_record(
        &conn,
        &CreateRecordRequest {
            pdf_file_id: payload.pdf_file_id.clone(),
            template_id: payload.template_id.clone(),
            review_status: Some("confirmed".to_string()),
            values: payload.values.clone(),
        },
    )
    .map_err(internal_err)?;
    let _ = db::update_monitor_log_completed(
        &conn,
        &payload.pdf_file_id,
        &rec.id,
        payload.values.len(),
    );
    let _ = db::update_notification_for_completed_pdf(
        &conn,
        &payload.pdf_file_id,
        &rec.id,
        &rec.template_name,
        payload.values.len(),
    );
    Ok((StatusCode::CREATED, Json(rec)))
}

pub async fn pick_monitor_directory() -> Result<impl IntoResponse, (StatusCode, String)> {
    let result = tokio::task::spawn_blocking(|| -> Result<Option<String>, String> {
        #[cfg(target_os = "macos")]
        {
            let output = std::process::Command::new("osascript")
                .args([
                    "-e",
                    "POSIX path of (choose folder with prompt \"选择需要监控的 PDF 目录\")",
                ])
                .output()
                .map_err(|e| format!("无法打开系统目录选择器：{}", e))?;

            if output.status.success() {
                let path = String::from_utf8_lossy(&output.stdout)
                    .trim()
                    .trim_end_matches('/')
                    .to_string();
                let normalized = if path.is_empty() { "/".to_string() } else { path };
                Ok(Some(normalized))
            } else {
                let stderr = String::from_utf8_lossy(&output.stderr);
                if stderr.contains("-128") || stderr.to_lowercase().contains("cancel") {
                    Ok(None)
                } else {
                    Err(format!("目录选择失败：{}", stderr.trim()))
                }
            }
        }

        #[cfg(target_os = "linux")]
        {
            let output = std::process::Command::new("zenity")
                .args(["--file-selection", "--directory", "--title=选择需要监控的 PDF 目录"])
                .output()
                .map_err(|e| format!("无法打开系统目录选择器（需要 zenity）：{}", e))?;
            if output.status.success() {
                let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
                Ok(if path.is_empty() { None } else { Some(path) })
            } else {
                Ok(None)
            }
        }

        #[cfg(target_os = "windows")]
        {
            let script = "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.FolderBrowserDialog; $f.Description = '选择需要监控的 PDF 目录'; if ($f.ShowDialog() -eq 'OK') { Write-Output $f.SelectedPath }";
            let output = std::process::Command::new("powershell")
                .args(["-NoProfile", "-Command", script])
                .output()
                .map_err(|e| format!("无法打开系统目录选择器：{}", e))?;
            if output.status.success() {
                let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
                Ok(if path.is_empty() { None } else { Some(path) })
            } else {
                Ok(None)
            }
        }
    })
    .await
    .map_err(internal_err)?;

    match result {
        Ok(Some(path)) => Ok(Json(serde_json::json!({ "cancelled": false, "path": path }))),
        Ok(None) => Ok(Json(serde_json::json!({ "cancelled": true, "path": null }))),
        Err(msg) => Err((StatusCode::INTERNAL_SERVER_ERROR, msg)),
    }
}

// ---------- Notifications ----------
pub async fn list_notifications(
    State(state): State<AppState>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    let resp = db::list_notifications(&conn, 50).map_err(internal_err)?;
    Ok(Json(resp))
}

pub async fn mark_notification_read(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    db::mark_notification_read(&conn, &id).map_err(internal_err)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn mark_all_notifications_read(
    State(state): State<AppState>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    db::mark_all_notifications_read(&conn).map_err(internal_err)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn clear_notifications(
    State(state): State<AppState>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let conn = state.db.lock().map_err(internal_err)?;
    db::clear_notifications(&conn).map_err(internal_err)?;
    Ok(StatusCode::NO_CONTENT)
}
