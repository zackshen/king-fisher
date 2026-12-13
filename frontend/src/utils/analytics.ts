import type { ExtractedRecord, Template, TemplateField } from '../types';

export interface ParsedNumber {
  value: number;
  unit: string;
}

/**
 * Extracts the first numeric value and optional trailing unit from a raw string.
 * Examples:
 *  - "比表面积 30.43 m²/kg" -> { value: 30.43, unit: "m²/kg" }
 *  - "99.4%" -> { value: 99.4, unit: "%" }
 *  - "$48,600.00" -> { value: 48600, unit: "$" }
 *  - "2026-12-10" -> null (treated as date, not numeric metric)
 */
export function parseNumericValue(raw: string, dataType?: string): ParsedNumber | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (dataType === 'date') return null;
  // Avoid mistaking ISO dates (YYYY-MM-DD or YYYY/MM/DD) for numbers
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(trimmed)) return null;
  // Avoid mistaking document IDs like "INV-2026-0881" or "QC-2026-0441" for metrics when data_type is text
  if (dataType === 'text' && /^[A-Za-z]{2,}[-_]\d+/.test(trimmed)) return null;

  const hasDollar = trimmed.includes('$');
  const hasYuan = trimmed.includes('¥') || trimmed.includes('￥');
  const match = trimmed.match(/(-?\d{1,3}(?:,\d{3})*(?:\.\d+)?|-?\d+(?:\.\d+)?)\s*([a-zA-Z%μµ²³°/·]+)?/);
  if (!match) return null;

  const num = Number(match[1].replace(/,/g, ''));
  if (Number.isNaN(num)) return null;

  let unit = match[2] || '';
  if (!unit && hasDollar) unit = '$';
  if (!unit && hasYuan) unit = '¥';

  return { value: num, unit };
}

export interface NumericFieldMetric {
  field: TemplateField;
  unit: string;
  count: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
  series: {
    recordId: string;
    label: string;
    date: string;
    value: number;
    raw: string;
  }[];
}

export interface CategoryFieldDistribution {
  field: TemplateField;
  items: { name: string; count: number }[];
}

export interface DynamicTemplateAnalytics {
  totalRecords: number;
  confirmedCount: number;
  pendingCount: number;
  numericMetrics: NumericFieldMetric[];
  categoryDistributions: CategoryFieldDistribution[];
  labelFieldKey: string | null;
}

const CHART_PALETTE = [
  '#3182CE',
  '#38A169',
  '#805AD5',
  '#DD6B20',
  '#D53F8C',
  '#00B5D8',
  '#319795',
  '#E53E3E',
];

export function getChartColor(index: number): string {
  return CHART_PALETTE[index % CHART_PALETTE.length];
}

export function formatMetricValue(val: number, unit: string): string {
  const formatted = Number.isInteger(val)
    ? val.toLocaleString()
    : Number(val.toFixed(2)).toLocaleString();
  if (unit === '$' || unit === '¥') return `${unit}${formatted}`;
  if (unit) return `${formatted} ${unit}`;
  return formatted;
}

export function buildTemplateAnalytics(
  template: Template,
  records: ExtractedRecord[]
): DynamicTemplateAnalytics {
  const confirmedCount = records.filter((r) => r.review_status === 'confirmed').length;
  const pendingCount = records.length - confirmedCount;

  // Pick the best text field to label records on chart X-axis
  const firstTextField = template.fields.find((f) => f.data_type === 'text');
  const labelFieldKey = firstTextField?.field_key ?? null;

  const getRecordLabel = (rec: ExtractedRecord, idx: number) => {
    if (labelFieldKey) {
      const v = rec.values.find((x) => x.field_key === labelFieldKey)?.value?.trim();
      if (v) return v.length > 16 ? `${v.slice(0, 16)}…` : v;
    }
    const base = rec.pdf_filename.replace(/\.pdf$/i, '');
    return base.length > 16 ? `${base.slice(0, 16)}…` : base || `#${idx + 1}`;
  };

  const numericMetrics: NumericFieldMetric[] = [];
  const categoryDistributions: CategoryFieldDistribution[] = [];

  for (const field of template.fields) {
    const rawEntries = records.map((rec, idx) => {
      const found = rec.values.find((v) => v.field_key === field.field_key);
      return {
        rec,
        idx,
        raw: (found?.value ?? '').trim(),
      };
    });

    const nonEmpty = rawEntries.filter((e) => e.raw.length > 0);
    const parsedEntries = rawEntries
      .map((e) => ({
        ...e,
        parsed: parseNumericValue(e.raw, field.data_type),
      }))
      .filter((e): e is typeof e & { parsed: ParsedNumber } => e.parsed !== null);

    const isNumericField =
      field.data_type === 'number' ||
      field.data_type === 'currency' ||
      (field.data_type === 'text' &&
        nonEmpty.length > 0 &&
        parsedEntries.length / nonEmpty.length >= 0.6);

    if (isNumericField && parsedEntries.length > 0) {
      const nums = parsedEntries.map((e) => e.parsed.value);
      const unitCounts = new Map<string, number>();
      parsedEntries.forEach((e) => {
        if (e.parsed.unit) {
          unitCounts.set(e.parsed.unit, (unitCounts.get(e.parsed.unit) ?? 0) + 1);
        }
      });
      let topUnit = field.data_type === 'currency' ? '$' : '';
      let maxUnitFreq = 0;
      for (const [u, c] of unitCounts.entries()) {
        if (c > maxUnitFreq) {
          topUnit = u;
          maxUnitFreq = c;
        }
      }

      const sum = nums.reduce((a, b) => a + b, 0);
      const avg = sum / nums.length;
      const min = Math.min(...nums);
      const max = Math.max(...nums);

      // Reverse to chronological order for charts
      const series = [...parsedEntries].reverse().map((e) => ({
        recordId: e.rec.id,
        label: getRecordLabel(e.rec, e.idx),
        date: e.rec.extracted_at.slice(0, 10),
        value: e.parsed.value,
        raw: e.raw,
      }));

      numericMetrics.push({
        field,
        unit: topUnit,
        count: nums.length,
        sum,
        avg,
        min,
        max,
        series,
      });
    } else if (field.data_type !== 'date' && nonEmpty.length > 0) {
      const freq = new Map<string, number>();
      nonEmpty.forEach((e) => {
        freq.set(e.raw, (freq.get(e.raw) ?? 0) + 1);
      });
      const items = Array.from(freq.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

      categoryDistributions.push({ field, items });
    }
  }

  return {
    totalRecords: records.length,
    confirmedCount,
    pendingCount,
    numericMetrics,
    categoryDistributions,
    labelFieldKey,
  };
}
