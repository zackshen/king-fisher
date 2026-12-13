export type DataType = 'text' | 'number' | 'currency' | 'date';

export interface TemplateField {
  id: string;
  field_key: string;
  label: string;
  data_type: DataType;
  page_number: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Template {
  id: string;
  name: string;
  description: string;
  color: string;
  sample_file_id: string | null;
  updated_at: string;
  fields: TemplateField[];
}

export interface PdfFile {
  id: string;
  filename: string;
  file_size: number;
  page_count: number;
  content_hash?: string | null;
  template_id: string | null;
  template_name: string | null;
  status: string;
  uploaded_at: string;
  record_count: number;
}

export interface RecordFieldValue {
  field_key: string;
  label: string;
  data_type: DataType;
  value: string;
  confidence: number;
  page_number: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExtractedRecord {
  id: string;
  pdf_file_id: string;
  pdf_filename: string;
  pdf_file_size: number;
  pdf_page_count: number;
  template_id: string;
  template_name: string;
  review_status: 'pending' | 'confirmed';
  avg_confidence: number;
  extracted_at: string;
  values: RecordFieldValue[];
}

export interface TemplateBreakdown {
  template_id: string;
  template_name: string;
  color: string;
  count: number;
  numeric_sum: number;
}

export interface DailyTrendPoint {
  date: string;
  records: number;
  amount: number;
}

export interface DashboardStats {
  total_pdfs: number;
  total_records: number;
  pending_records: number;
  confirmed_records: number;
  avg_confidence: number;
  total_numeric_sum: number;
  by_template: TemplateBreakdown[];
  daily_trend: DailyTrendPoint[];
  recent_records: ExtractedRecord[];
}

export interface MonitorConfig {
  enabled: boolean;
  watch_dir: string;
  template_id: string | null;
  poll_interval_secs: number;
  last_scan_at: string | null;
  dir_exists: boolean;
}

export interface MonitorLog {
  id: string;
  filename: string;
  status: 'pending_extract' | 'completed' | 'duplicate' | 'error';
  message: string;
  pdf_file_id: string | null;
  record_id: string | null;
  template_id: string | null;
  created_at: string;
}

export interface ScanSummary {
  scanned_files: number;
  ingested_new: number;
  skipped_duplicates: number;
  error: string | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  level: 'info' | 'success' | 'warning' | 'error';
  filename: string | null;
  pdf_file_id: string | null;
  record_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationsResponse {
  unread_count: number;
  items: NotificationItem[];
}
