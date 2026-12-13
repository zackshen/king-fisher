import type {
  DashboardStats,
  ExtractedRecord,
  PdfFile,
  RecordFieldValue,
  Template,
  TemplateField,
} from '../types';

const BASE = '/api';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, init);
  if (!res.ok) {
    const text = await res.text();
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
};
