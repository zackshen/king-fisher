use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateField {
    pub id: String,
    pub field_key: String,
    pub label: String,
    pub data_type: String, // "text" | "number" | "currency" | "date"
    pub page_number: i32,
    pub x: f64,      // 0.0..=100.0 percentage
    pub y: f64,      // 0.0..=100.0 percentage
    pub width: f64,  // 0.0..=100.0 percentage
    pub height: f64, // 0.0..=100.0 percentage
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Template {
    pub id: String,
    pub name: String,
    pub description: String,
    pub color: String,
    pub sample_file_id: Option<String>,
    pub updated_at: String,
    pub fields: Vec<TemplateField>,
}

#[derive(Debug, Deserialize)]
pub struct CreateTemplateRequest {
    pub name: String,
    pub description: Option<String>,
    pub color: Option<String>,
    pub sample_file_id: Option<String>,
    pub fields: Vec<TemplateFieldInput>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateTemplateRequest {
    pub name: String,
    pub description: Option<String>,
    pub color: Option<String>,
    pub sample_file_id: Option<String>,
    pub fields: Vec<TemplateFieldInput>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TemplateFieldInput {
    pub id: Option<String>,
    pub field_key: String,
    pub label: String,
    pub data_type: String,
    pub page_number: i32,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PdfFile {
    pub id: String,
    pub filename: String,
    pub file_size: i64,
    pub page_count: i32,
    pub content_hash: Option<String>,
    pub template_id: Option<String>,
    pub template_name: Option<String>,
    pub status: String, // "uploaded" | "extracted" | "confirmed"
    pub uploaded_at: String,
    pub record_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordFieldValue {
    pub field_key: String,
    pub label: String,
    pub data_type: String,
    pub value: String,
    pub confidence: f64,
    pub page_number: i32,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractedRecord {
    pub id: String,
    pub pdf_file_id: String,
    pub pdf_filename: String,
    pub pdf_file_size: i64,
    pub pdf_page_count: i32,
    pub template_id: String,
    pub template_name: String,
    pub review_status: String, // "pending" | "confirmed"
    pub avg_confidence: f64,
    pub extracted_at: String,
    pub values: Vec<RecordFieldValue>,
}

#[derive(Debug, Deserialize)]
pub struct CreateRecordRequest {
    pub pdf_file_id: String,
    pub template_id: String,
    pub review_status: Option<String>,
    pub values: Vec<RecordFieldValue>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateRecordRequest {
    pub review_status: Option<String>,
    pub values: Vec<RecordFieldValue>,
}

#[derive(Debug, Serialize)]
pub struct DashboardStats {
    pub total_pdfs: i64,
    pub total_records: i64,
    pub pending_records: i64,
    pub confirmed_records: i64,
    pub avg_confidence: f64,
    pub total_numeric_sum: f64,
    pub by_template: Vec<TemplateBreakdown>,
    pub daily_trend: Vec<DailyTrendPoint>,
    pub recent_records: Vec<ExtractedRecord>,
}

#[derive(Debug, Serialize)]
pub struct TemplateBreakdown {
    pub template_id: String,
    pub template_name: String,
    pub color: String,
    pub count: i64,
    pub numeric_sum: f64,
}

#[derive(Debug, Serialize)]
pub struct DailyTrendPoint {
    pub date: String,
    pub records: i64,
    pub amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonitorConfig {
    pub enabled: bool,
    pub watch_dir: String,
    pub template_id: Option<String>,
    pub poll_interval_secs: i64,
    pub last_scan_at: Option<String>,
    pub dir_exists: bool,
}

#[derive(Debug, Deserialize)]
pub struct UpdateMonitorConfigRequest {
    pub enabled: bool,
    pub watch_dir: String,
    pub template_id: Option<String>,
    pub poll_interval_secs: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonitorLog {
    pub id: String,
    pub filename: String,
    pub status: String, // "pending_extract" | "completed" | "duplicate" | "error"
    pub message: String,
    pub pdf_file_id: Option<String>,
    pub record_id: Option<String>,
    pub template_id: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct CompleteMonitorTaskRequest {
    pub pdf_file_id: String,
    pub template_id: String,
    pub page_count: i32,
    pub values: Vec<RecordFieldValue>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NotificationItem {
    pub id: String,
    pub title: String,
    pub message: String,
    pub level: String, // "info" | "success" | "warning" | "error"
    pub filename: Option<String>,
    pub pdf_file_id: Option<String>,
    pub record_id: Option<String>,
    pub is_read: bool,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct NotificationsResponse {
    pub unread_count: i64,
    pub items: Vec<NotificationItem>,
}
