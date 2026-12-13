use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::Serialize;
use uuid::Uuid;

use crate::db;
use crate::handlers::AppState;

/// Recursively collects all non-hidden `.pdf` files under `dir`, skipping symlinks.
fn collect_pdf_files_recursive(dir: &Path, out: &mut Vec<PathBuf>) {
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = match path.file_name().and_then(|n| n.to_str()) {
            Some(n) if !n.starts_with('.') => n,
            _ => continue,
        };
        let ft = match entry.file_type() {
            Ok(t) => t,
            Err(_) => continue,
        };
        if ft.is_symlink() {
            continue;
        }
        if ft.is_dir() {
            collect_pdf_files_recursive(&path, out);
        } else if ft.is_file() && name.to_lowercase().ends_with(".pdf") {
            out.push(path);
        }
    }
}

#[derive(Debug, Serialize)]
pub struct ScanSummary {
    pub scanned_files: usize,
    pub ingested_new: usize,
    pub skipped_duplicates: usize,
    pub error: Option<String>,
}

/// Performs one scan of the configured watch_dir and ingests any new unique PDF files.
pub fn scan_watch_dir_once(state: &AppState, force: bool) -> ScanSummary {
    let config = match state.db.lock() {
        Ok(conn) => match db::get_monitor_config(&conn) {
            Ok(c) => c,
            Err(e) => {
                return ScanSummary {
                    scanned_files: 0,
                    ingested_new: 0,
                    skipped_duplicates: 0,
                    error: Some(e.to_string()),
                }
            }
        },
        Err(e) => {
            return ScanSummary {
                scanned_files: 0,
                ingested_new: 0,
                skipped_duplicates: 0,
                error: Some(e.to_string()),
            }
        }
    };

    if !force && !config.enabled {
        return ScanSummary {
            scanned_files: 0,
            ingested_new: 0,
            skipped_duplicates: 0,
            error: None,
        };
    }

    let watch_dir = config.watch_dir.trim();
    if watch_dir.is_empty() {
        return ScanSummary {
            scanned_files: 0,
            ingested_new: 0,
            skipped_duplicates: 0,
            error: if force {
                Some("请先配置监控目录路径".to_string())
            } else {
                None
            },
        };
    }

    let template_id = match config.template_id.as_deref() {
        Some(tid) if !tid.is_empty() => tid.to_string(),
        _ => {
            return ScanSummary {
                scanned_files: 0,
                ingested_new: 0,
                skipped_duplicates: 0,
                error: if force {
                    Some("请先选择默认处理模板".to_string())
                } else {
                    None
                },
            }
        }
    };

    let dir_path = Path::new(watch_dir);
    if !dir_path.is_dir() {
        return ScanSummary {
            scanned_files: 0,
            ingested_new: 0,
            skipped_duplicates: 0,
            error: Some(format!("监控目录不存在或无法访问：{}", watch_dir)),
        };
    }

    if let Err(e) = fs::read_dir(dir_path) {
        return ScanSummary {
            scanned_files: 0,
            ingested_new: 0,
            skipped_duplicates: 0,
            error: Some(format!("读取目录失败：{}", e)),
        };
    }

    let mut pdf_paths = Vec::new();
    collect_pdf_files_recursive(dir_path, &mut pdf_paths);

    let mut scanned_files = 0usize;
    let mut ingested_new = 0usize;
    let mut skipped_duplicates = 0usize;

    for path in pdf_paths {
        let filename = match path.file_name().and_then(|n| n.to_str()) {
            Some(n) => n.to_string(),
            None => continue,
        };
        let rel_display = path
            .strip_prefix(dir_path)
            .ok()
            .and_then(|p| p.to_str())
            .unwrap_or(&filename)
            .replace('\\', "/");

        scanned_files += 1;

        let bytes = match fs::read(&path) {
            Ok(b)
                if b.len() >= 16
                    && b.starts_with(b"%PDF")
                    && b[b.len().saturating_sub(2048)..]
                        .windows(5)
                        .any(|w| w == b"%%EOF") =>
            {
                b
            }
            _ => continue, // Skip empty or still-being-written PDF files
        };

        let content_hash = db::sha256_hex(&bytes);

        let conn = match state.db.lock() {
            Ok(c) => c,
            Err(_) => continue,
        };

        // Deduplicate by content_hash
        if let Ok(Some(_existing)) = db::find_pdf_by_hash(&conn, &content_hash) {
            skipped_duplicates += 1;
            continue;
        }

        // Ingest new PDF into storage_dir
        let pdf_id = format!("pdf-{}", &Uuid::new_v4().to_string()[..8]);
        let _ = fs::create_dir_all(&state.storage_dir);
        let disk_path = state.storage_dir.join(format!("{}.pdf", pdf_id));
        if let Err(e) = fs::write(&disk_path, &bytes) {
            let _ = db::insert_monitor_log(
                &conn,
                &filename,
                "error",
                &format!("写入本地存储失败：{}", e),
                None,
                None,
                Some(&template_id),
            );
            continue;
        }

        match db::insert_monitored_pdf(
            &conn,
            &pdf_id,
            &filename,
            bytes.len() as i64,
            &disk_path.to_string_lossy(),
            &content_hash,
            &template_id,
        ) {
            Ok(()) => {
                let _ = db::insert_monitor_log(
                    &conn,
                    &rel_display,
                    "pending_extract",
                    "检测到新 PDF，正在等待自动提取字段...",
                    Some(&pdf_id),
                    None,
                    Some(&template_id),
                );
                let _ = db::create_notification(
                    &conn,
                    "监控目录发现新 PDF",
                    &format!("已捕获「{}」，正在自动提取字段...", rel_display),
                    "info",
                    Some(&rel_display),
                    Some(&pdf_id),
                    None,
                );
                ingested_new += 1;
                tracing::info!("Monitor ingested new PDF: {} ({})", rel_display, pdf_id);
            }
            Err(e) => {
                let _ = fs::remove_file(&disk_path);
                let _ = db::insert_monitor_log(
                    &conn,
                    &filename,
                    "error",
                    &format!("入库失败：{}", e),
                    None,
                    None,
                    Some(&template_id),
                );
            }
        }
    }

    if let Ok(conn) = state.db.lock() {
        let _ = db::touch_monitor_last_scan(&conn);
    }

    ScanSummary {
        scanned_files,
        ingested_new,
        skipped_duplicates,
        error: None,
    }
}

/// Spawns a background Tokio task that continuously polls the monitored directory.
/// Checks config every 2 seconds so interval or enable/disable changes apply immediately.
pub fn spawn_monitor_loop(state: AppState) {
    tokio::spawn(async move {
        let mut last_scan: Option<std::time::Instant> = None;
        loop {
            let (enabled, interval_secs) = match state.db.lock() {
                Ok(conn) => db::get_monitor_config(&conn)
                    .map(|c| (c.enabled, c.poll_interval_secs.clamp(2, 86400) as u64))
                    .unwrap_or((false, 3)),
                Err(_) => (false, 3),
            };

            let due = match last_scan {
                None => true,
                Some(t) => t.elapsed() >= Duration::from_secs(interval_secs),
            };

            if enabled && due {
                let state_clone = state.clone();
                let _ = tokio::task::spawn_blocking(move || {
                    scan_watch_dir_once(&state_clone, false);
                })
                .await;
                last_scan = Some(std::time::Instant::now());
            } else if !enabled {
                last_scan = None;
            }

            tokio::time::sleep(Duration::from_secs(2)).await;
        }
    });
}
