mod db;
mod handlers;
mod models;
mod sample_pdf;

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use axum::{
    extract::DefaultBodyLimit,
    routing::{delete, get, put},
    Router,
};
use rusqlite::Connection;
use tower_http::cors::{Any, CorsLayer};
use tracing_subscriber::EnvFilter;

use handlers::AppState;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("info".parse().unwrap()))
        .init();

    let data_dir = PathBuf::from("data");
    let storage_dir = data_dir.join("pdfs");
    std::fs::create_dir_all(&storage_dir).expect("failed to create storage directory");

    let db_path = data_dir.join("king_fisher.db");
    let conn = Connection::open(&db_path).expect("failed to open SQLite database");
    db::init_db(&conn, &storage_dir).expect("failed to initialize database");

    let state = AppState {
        db: Arc::new(Mutex::new(conn)),
        storage_dir,
    };

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route("/api/health", get(handlers::health))
        .route("/api/dashboard", get(handlers::get_dashboard))
        .route("/api/templates", get(handlers::list_templates).post(handlers::create_template))
        .route(
            "/api/templates/:id",
            put(handlers::update_template).delete(handlers::delete_template),
        )
        .route("/api/files", get(handlers::list_files).post(handlers::upload_file))
        .route("/api/files/:id", delete(handlers::delete_file))
        .route("/api/files/:id/content", get(handlers::get_file_content))
        .route("/api/records", get(handlers::list_records).post(handlers::create_record))
        .route(
            "/api/records/:id",
            put(handlers::update_record).delete(handlers::delete_record),
        )
        .layer(DefaultBodyLimit::max(50 * 1024 * 1024)) // 50MB PDF limit
        .layer(cors)
        .with_state(state);

    let addr = "127.0.0.1:8080";
    tracing::info!("King-Fisher Rust backend listening on http://{}", addr);
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}
