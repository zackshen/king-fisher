import type {
  DashboardStats,
  ExtractedRecord,
  MonitorConfig,
  MonitorLog,
  NotificationsResponse,
  PdfFile,
  RecordFieldValue,
  ScanSummary,
  Template,
  TemplateField,
} from '../types';

const BASE = '/api';

export class DuplicateFileError extends Error {
  existing?: PdfFile;
  constructor(message: string, existing?: PdfFile) {
    super(message);
    this.name = 'DuplicateFileError';
    this.existing = existing;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, init);
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 409) {
      try {
        const json = JSON.parse(text);
        throw new DuplicateFileError(json.message || '该 PDF 文件已上传过', json.existing);
      } catch (e) {
        if (e instanceof DuplicateFileError) throw e;
      }
    }
    throw new Error(text || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  // Dashboard
  getDashboard: (templateId?: string) => {
    const qs = templateId && templateId !== 'all' ? `?template_id=${encodeURIComponent(templateId)}` : '';
    return request<DashboardStats>(`/dashboard${qs}`);
  },

  // Templates
  listTemplates: () => request<Template[]>('/templates'),
  createTemplate: (body: {
    name: string;
    description?: string;
    color?: string;
    sample_file_id?: string | null;
    fields: Omit<TemplateField, 'id'>[];
  }) =>
    request<Template>('/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  updateTemplate: (
    id: string,
    body: {
      name: string;
      description?: string;
      color?: string;
      sample_file_id?: string | null;
      fields: TemplateField[];
    }
  ) =>
    request<Template>(`/templates/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteTemplate: (id: string) =>
    request<void>(`/templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Files
  listFiles: () => request<PdfFile[]>('/files'),
  uploadFile: async (file: File, pageCount: number, templateId?: string): Promise<PdfFile> => {
    const form = new FormData();
    form.append('file', file);
    form.append('page_count', String(pageCount));
    if (templateId) form.append('template_id', templateId);
    return request<PdfFile>('/files', { method: 'POST', body: form });
  },
  deleteFile: (id: string) =>
    request<void>(`/files/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getFileContentUrl: (id: string) => `${BASE}/files/${encodeURIComponent(id)}/content`,

  // Records
  listRecords: (params?: { template_id?: string; status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.template_id && params.template_id !== 'all') qs.set('template_id', params.template_id);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<ExtractedRecord[]>(`/records${suffix}`);
  },
  createRecord: (body: {
    pdf_file_id: string;
    template_id: string;
    review_status?: 'pending' | 'confirmed';
    values: RecordFieldValue[];
  }) =>
    request<ExtractedRecord>('/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  updateRecord: (
    id: string,
    body: {
      review_status?: 'pending' | 'confirmed';
      values: RecordFieldValue[];
    }
  ) =>
    request<ExtractedRecord>(`/records/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteRecord: (id: string) =>
    request<void>(`/records/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Directory Monitor
  getMonitorConfig: () => request<MonitorConfig>('/monitor/config'),
  updateMonitorConfig: (body: {
    enabled: boolean;
    watch_dir: string;
    template_id: string | null;
    poll_interval_secs: number;
  }) =>
    request<MonitorConfig>('/monitor/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  listMonitorLogs: () => request<MonitorLog[]>('/monitor/logs'),
  clearMonitorLogs: () => request<void>('/monitor/logs', { method: 'DELETE' }),
  triggerMonitorScan: () =>
    request<ScanSummary>('/monitor/scan', { method: 'POST' }),
  pickMonitorDirectory: () =>
    request<{ cancelled: boolean; path: string | null }>('/monitor/pick-directory', {
      method: 'POST',
    }),
  listPendingMonitorPdfs: () => request<PdfFile[]>('/monitor/pending'),
  completeMonitorTask: (body: {
    pdf_file_id: string;
    template_id: string;
    page_count: number;
    values: RecordFieldValue[];
  }) =>
    request<ExtractedRecord>('/monitor/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  // Notifications
  listNotifications: () => request<NotificationsResponse>('/notifications'),
  markNotificationRead: (id: string) =>
    request<void>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  markAllNotificationsRead: () =>
    request<void>('/notifications/read-all', { method: 'POST' }),
  clearNotifications: () =>
    request<void>('/notifications', { method: 'DELETE' }),
};
