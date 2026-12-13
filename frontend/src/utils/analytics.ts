import type { ExtractedRecord, Template, TemplateField } from '../types';

export interface ParsedNumber {
  value: number;
  unit: string;
}

/**
 * Extracts the first numeric value and optional trailing unit from a raw string.
 */
export function parseNumericValue(raw: string, dataType?: string): ParsedNumber | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (dataType === 'date') return null;
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(trimmed)) return null;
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

export interface DimensionOption {
  id: string; // field_key | '__date__' | '__status__' | '__record__'
  label: string;
  kind: 'field' | 'date' | 'status' | 'record';
}

export interface MetricOption {
  id: string; // field_key | '__count__'
  label: string;
  unit: string;
  defaultAgg: AggMethod;
}

export type AggMethod = 'avg' | 'sum' | 'max' | 'min' | 'count';

export interface GroupedMetricPoint {
  group: string;
  shortGroup: string;
  count: number;
  value: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
  sharePct: number;
}

export interface DynamicTemplateAnalytics {
  totalRecords: number;
  confirmedCount: number;
  pendingCount: number;
  numericMetrics: NumericFieldMetric[];
  categoryDistributions: CategoryFieldDistribution[];
  dimensions: DimensionOption[];
  metrics: MetricOption[];
  labelFieldKey: string | null;
}

const CHART_PALETTE = [
  '#3B82F6', // blue
  '#10B981', // emerald
  '#8B5CF6', // violet
  '#F59E0B', // amber
  '#EC4899', // pink
  '#06B6D4', // cyan
  '#14B8A6', // teal
  '#EF4444', // red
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

export function formatCompactNumber(val: number, unit: string): string {
  const abs = Math.abs(val);
  let numStr: string;
  if (abs >= 1000000) numStr = `${(val / 1000000).toFixed(1)}M`;
  else if (abs >= 10000) numStr = `${(val / 10000).toFixed(1)}万`;
  else numStr = Number.isInteger(val) ? String(val) : val.toFixed(1);

  if (unit === '$' || unit === '¥') return `${unit}${numStr}`;
  if (unit && unit.length <= 4) return `${numStr}${unit}`;
  return numStr;
}

export function buildTemplateAnalytics(
  template: Template,
  records: ExtractedRecord[]
): DynamicTemplateAnalytics {
  const confirmedCount = records.filter((r) => r.review_status === 'confirmed').length;
  const pendingCount = records.length - confirmedCount;

  const firstTextField = template.fields.find((f) => f.data_type === 'text');
  const labelFieldKey = firstTextField?.field_key ?? null;

  const getRecordLabel = (rec: ExtractedRecord, idx: number) => {
    if (labelFieldKey) {
      const v = rec.values.find((x) => x.field_key === labelFieldKey)?.value?.trim();
      if (v) return v.length > 14 ? `${v.slice(0, 14)}…` : v;
    }
    const base = rec.pdf_filename.replace(/\.pdf$/i, '');
    return base.length > 14 ? `${base.slice(0, 14)}…` : base || `#${idx + 1}`;
  };

  const numericMetrics: NumericFieldMetric[] = [];
  const categoryDistributions: CategoryFieldDistribution[] = [];
  const dimensions: DimensionOption[] = [];

  for (const field of template.fields) {
    const rawEntries = records.map((rec, idx) => {
      const found = rec.values.find((v) => v.field_key === field.field_key);
      return { rec, idx, raw: (found?.value ?? '').trim() };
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
    } else {
      // Non-numeric fields (text or date) make great grouping dimensions
      dimensions.push({
        id: field.field_key,
        label: field.label,
        kind: field.data_type === 'date' ? 'date' : 'field',
      });

      if (field.data_type !== 'date' && nonEmpty.length > 0) {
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
  }

  // Always include universal built-in dimensions
  dimensions.push(
    { id: '__date__', label: '提取日期', kind: 'date' },
    { id: '__status__', label: '审核状态', kind: 'status' },
    { id: '__record__', label: '按单份 PDF 报告', kind: 'record' }
  );

  // Build available metrics
  const metrics: MetricOption[] = numericMetrics.map((m) => ({
    id: m.field.field_key,
    label: m.unit ? `${m.field.label} (${m.unit})` : m.field.label,
    unit: m.unit,
    defaultAgg: m.field.data_type === 'currency' ? 'sum' : 'avg',
  }));
  metrics.push({
    id: '__count__',
    label: '报告份数',
    unit: '份',
    defaultAgg: 'count',
  });

  return {
    totalRecords: records.length,
    confirmedCount,
    pendingCount,
    numericMetrics,
    categoryDistributions,
    dimensions,
    metrics,
    labelFieldKey,
  };
}

/**
 * Cross-aggregates records by any chosen Dimension x Metric x Aggregation method.
 */
export function aggregateByDimension(
  records: ExtractedRecord[],
  dimension: DimensionOption,
  metric: MetricOption,
  agg: AggMethod
): GroupedMetricPoint[] {
  const buckets = new Map<string, number[]>();
  const counts = new Map<string, number>();
  const displayNames = new Map<string, string>();
  const filenameSeen = new Map<string, number>();

  for (const rec of records) {
    let bucketId = '未填写';
    let groupLabel = '未填写';

    if (dimension.id === '__date__') {
      groupLabel = rec.extracted_at.slice(0, 10);
      bucketId = groupLabel;
    } else if (dimension.id === '__status__') {
      groupLabel = rec.review_status === 'confirmed' ? '已确认' : '待校对';
      bucketId = groupLabel;
    } else if (dimension.id === '__record__') {
      const base = rec.pdf_filename.replace(/\.pdf$/i, '');
      const seen = (filenameSeen.get(base) ?? 0) + 1;
      filenameSeen.set(base, seen);
      groupLabel = seen > 1 ? `${base} (${seen})` : base;
      bucketId = rec.id;
    } else {
      const rawVal = rec.values.find((v) => v.field_key === dimension.id)?.value ?? '';
      // Normalize whitespace (including NBSP / full-width spaces) so visually identical labels always aggregate together
      const normalized = rawVal.replace(/[\s\u00A0\u3000]+/g, ' ').trim();
      groupLabel = normalized || '未填写';
      bucketId = groupLabel.toLowerCase();
    }

    if (!displayNames.has(bucketId)) {
      displayNames.set(bucketId, groupLabel);
    }
    counts.set(bucketId, (counts.get(bucketId) ?? 0) + 1);

    if (metric.id === '__count__') {
      const arr = buckets.get(bucketId) ?? [];
      arr.push(1);
      buckets.set(bucketId, arr);
    } else {
      const found = rec.values.find((v) => v.field_key === metric.id);
      const parsed = found ? parseNumericValue(found.value, found.data_type) : null;
      if (parsed) {
        const arr = buckets.get(bucketId) ?? [];
        arr.push(parsed.value);
        buckets.set(bucketId, arr);
      } else if (!buckets.has(bucketId)) {
        buckets.set(bucketId, []);
      }
    }
  }

  const rawPoints = Array.from(counts.entries()).map(([bucketId, count]) => {
    const group = displayNames.get(bucketId) ?? bucketId;
    const nums = buckets.get(bucketId) ?? [];
    const sum = nums.reduce((a, b) => a + b, 0);
    const avg = nums.length > 0 ? sum / nums.length : 0;
    const min = nums.length > 0 ? Math.min(...nums) : 0;
    const max = nums.length > 0 ? Math.max(...nums) : 0;

    let value = count;
    if (metric.id !== '__count__') {
      if (agg === 'sum') value = sum;
      else if (agg === 'avg') value = avg;
      else if (agg === 'max') value = max;
      else if (agg === 'min') value = min;
      else value = count;
    }

    return {
      group,
      shortGroup: group.length > 14 ? `${group.slice(0, 14)}…` : group,
      count,
      value: Number(value.toFixed(2)),
      sum: Number(sum.toFixed(2)),
      avg: Number(avg.toFixed(2)),
      min: Number(min.toFixed(2)),
      max: Number(max.toFixed(2)),
      sharePct: 0,
    };
  });

  // Sort chronologically for date dimensions, otherwise by value descending
  if (dimension.kind === 'date') {
    rawPoints.sort((a, b) => a.group.localeCompare(b.group));
  } else if (dimension.kind !== 'record') {
    rawPoints.sort((a, b) => b.value - a.value);
  }

  const totalAbs = rawPoints.reduce((s, p) => s + Math.max(0, p.value), 0) || 1;
  return rawPoints.map((p) => ({
    ...p,
    sharePct: Math.round((Math.max(0, p.value) / totalAbs) * 100),
  }));
}
