mod db;
mod handlers;
mod models;
mod monitor;
mod sample_pdf;

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use axum::{
    extract::DefaultBodyLimit,
    http::{header, StatusCode, Uri},
    response::IntoResponse,
    routing::{delete, get, put},
    Router,
};
use rusqlite::Connection;
use rust_embed::Embed;
use tower_http::cors::{Any, CorsLayer};
use tracing_subscriber::EnvFilter;

use handlers::AppState;

#[derive(Embed)]
#[folder = "../frontend/dist"]
struct FrontendAssets;

async fn static_handler(uri: Uri) -> impl IntoResponse {
    let path = uri.path().trim_start_matches('/');

    // Do not serve SPA HTML for unknown API endpoints
    if path == "api" || path.starts_with("api/") {
        return (StatusCode::NOT_FOUND, "API endpoint not found").into_response();
    }

    // Try exact embedded asset first
    if !path.is_empty() {
        if let Some(asset) = FrontendAssets::get(path) {
            let mime = if path.ends_with(".mjs") || path.ends_with(".js") {
                "application/javascript; charset=utf-8".to_string()
            } else {
                mime_guess::from_path(path)
                    .first_or_octet_stream()
                    .as_ref()
                    .to_string()
            };
            return (
                [(header::CONTENT_TYPE, mime)],
                asset.data.into_owned(),
            )
                .into_response();
        }
    }

    // Fallback to index.html for SPA client-side routing (/dashboard, /files, etc.)
    match FrontendAssets::get("index.html") {
        Some(index) => (
            [(header::CONTENT_TYPE, "text/html; charset=utf-8".to_string())],
            index.data.into_owned(),
        )
            .into_response(),
        None => (
            StatusCode::NOT_FOUND,
            "Frontend assets not embedded. Run `npm run build --prefix frontend` before compiling.",
        )
            .into_response(),
    }
}

fn resolve_default_data_dir() -> PathBuf {
    if let Ok(custom) = std::env::var("KF_DATA_DIR") {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    // When running a standalone binary (not inside target/debug or target/release),
    // store data/ next to the executable so double-clicking from Finder/Explorer always works.
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            let parent_str = parent.to_string_lossy();
            let is_cargo_target = parent_str.ends_with("target/debug")
                || parent_str.ends_with("target/release")
                || parent_str.ends_with("target\\debug")
                || parent_str.ends_with("target\\release");
            if !is_cargo_target {
                return parent.join("data");
            }
        }
    }
    PathBuf::from("data")
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("info".parse().unwrap()))
        .init();

    let data_dir = resolve_default_data_dir();
    let storage_dir = data_dir.join("pdfs");
    std::fs::create_dir_all(&storage_dir).expect("failed to create storage directory");

    let db_path = data_dir.join("king_fisher.db");
    let conn = Connection::open(&db_path).expect("failed to open SQLite database");
    db::init_db(&conn, &storage_dir).expect("failed to initialize database");

    let state = AppState {
        db: Arc::new(Mutex::new(conn)),
        storage_dir,
    };

    monitor::spawn_monitor_loop(state.clone());

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route("/api/health", get(handlers::health))
        .route("/api/dashboard", get(handlers::get_dashboard))
        .route(
            "/api/templates",
            get(handlers::list_templates).post(handlers::create_template),
        )
        .route(
            "/api/templates/:id",
            put(handlers::update_template).delete(handlers::delete_template),
        )
        .route(
            "/api/files",
            get(handlers::list_files).post(handlers::upload_file),
        )
        .route("/api/files/:id", delete(handlers::delete_file))
        .route("/api/files/:id/content", get(handlers::get_file_content))
        .route(
            "/api/records",
            get(handlers::list_records).post(handlers::create_record),
        )
        .route(
            "/api/records/:id",
            put(handlers::update_record).delete(handlers::delete_record),
        )
        .route(
            "/api/monitor/config",
            get(handlers::get_monitor_config).put(handlers::update_monitor_config),
        )
        .route(
            "/api/monitor/logs",
            get(handlers::list_monitor_logs).delete(handlers::clear_monitor_logs),
        )
        .route("/api/monitor/scan", axum::routing::post(handlers::trigger_monitor_scan))
        .route(
            "/api/monitor/pick-directory",
            axum::routing::post(handlers::pick_monitor_directory),
        )
        .route("/api/monitor/pending", get(handlers::list_pending_monitor_pdfs))
        .route(
            "/api/monitor/complete",
            axum::routing::post(handlers::complete_monitor_task),
        )
        .route(
            "/api/notifications",
            get(handlers::list_notifications).delete(handlers::clear_notifications),
        )
        .route(
            "/api/notifications/read-all",
            axum::routing::post(handlers::mark_all_notifications_read),
        )
        .route(
            "/api/notifications/:id/read",
            axum::routing::post(handlers::mark_notification_read),
        )
        .fallback(static_handler)
        .layer(DefaultBodyLimit::max(50 * 1024 * 1024)) // 50MB PDF limit
        .layer(cors)
        .with_state(state);

    let host = std::env::var("HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let port = std::env::var("PORT").unwrap_or_else(|_| "8080".to_string());
    let addr = format!("{}:{}", host, port);

    tracing::info!("King-Fisher listening on http://{}", addr);
    let listener = tokio::net::TcpListener::bind(&addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}
