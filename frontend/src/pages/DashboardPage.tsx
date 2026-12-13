import React, { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Card,
  CardBody,
  CardHeader,
  Flex,
  Grid,
  HStack,
  IconButton,
  SimpleGrid,
  Spinner,
  Stat,
  StatHelpText,
  StatLabel,
  StatNumber,
  Tab,
  TabList,
  Tabs,
  Table,
  TableContainer,
  Tag,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tooltip as ChakraTooltip,
  Tr,
  Wrap,
  WrapItem,
  useColorModeValue,
} from '@chakra-ui/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  LineChart as LineChartIcon,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { api } from '../api/client';
import { ChakraSelect } from '../components/ChakraSelect';
import type { ExtractedRecord, PdfFile, Template } from '../types';
import {
  aggregateByDimension,
  buildTemplateAnalytics,
  formatCompactNumber,
  formatMetricValue,
  getChartColor,
  type AggMethod,
} from '../utils/analytics';

interface DashboardPageProps {
  templates: Template[];
  refreshKey: number;
  onSelectRecord: (rec: ExtractedRecord) => void;
  onNavigate: (view: string) => void;
}

const AGG_LABELS: Record<AggMethod, string> = {
  avg: '平均值',
  sum: '合计',
  max: '最大值',
  min: '最小值',
  count: '样本数',
};

interface CustomTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string;
  unit?: string;
  metricLabel?: string;
  bg: string;
  borderCol: string;
  titleCol: string;
  mutedCol: string;
}

const ChartTooltipCard: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
  unit = '',
  metricLabel = '数值',
  bg,
  borderCol,
  titleCol,
  mutedCol,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const raw = item?.payload;
  return (
    <Box
      bg={bg}
      borderWidth="1px"
      borderColor={borderCol}
      borderRadius="lg"
      px={3}
      py={2.5}
      shadow="lg"
      minW="150px"
    >
      <Text fontSize="xs" fontWeight="700" color={titleCol} mb={1}>
        {raw?.group || label || item?.name}
      </Text>
      <Flex justify="space-between" align="center" gap={4} fontSize="xs">
        <Text color={mutedCol}>{metricLabel}</Text>
        <Text fontWeight="700" color="blue.500" fontFamily="mono">
          {formatMetricValue(Number(item?.value ?? 0), unit)}
        </Text>
      </Flex>
      {raw?.count !== undefined && metricLabel !== '报告份数' && (
        <Flex justify="space-between" align="center" gap={4} fontSize="xs" mt={0.5}>
          <Text color={mutedCol}>样本数</Text>
          <Text fontWeight="600" color={titleCol}>
            {raw.count} 份
          </Text>
        </Flex>
      )}
    </Box>
  );
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  templates,
  refreshKey,
  onSelectRecord,
  onNavigate,
}) => {
  const [selectedTabIdx, setSelectedTabIdx] = useState(0);
  const [records, setRecords] = useState<ExtractedRecord[]>([]);
  const [files, setFiles] = useState<PdfFile[]>([]);
  const [loading, setLoading] = useState(true);

  // Dimension x Metric explorer state (for template mode)
  const [dimensionId, setDimensionId] = useState<string>('');
  const [metricId, setMetricId] = useState<string>('');
  const [aggMethod, setAggMethod] = useState<AggMethod>('avg');
  const [chartType, setChartType] = useState<'bar' | 'area'>('bar');

  // Theme-aware chart tokens (optimized for both Light & Dark mode)
  const gridColor = useColorModeValue('rgba(148, 163, 184, 0.28)', 'rgba(148, 163, 184, 0.14)');
  const axisColor = useColorModeValue('#64748B', '#94A3B8');
  const labelFill = useColorModeValue('#1E293B', '#F1F5F9');
  const cardBgHex = useColorModeValue('#FFFFFF', '#1A202C');
  const barGradTop = useColorModeValue('#2563EB', '#60A5FA');
  const barGradBottom = useColorModeValue('#93C5FD', '#2563EB');
  const areaStroke = useColorModeValue('#2563EB', '#60A5FA');
  const cursorFill = useColorModeValue('rgba(59, 130, 246, 0.06)', 'rgba(148, 163, 184, 0.08)');
  const tooltipBg = useColorModeValue('white', 'gray.800');
  const tooltipBorder = useColorModeValue('gray.200', 'gray.600');
  const titleCol = useColorModeValue('gray.800', 'gray.100');
  const mutedCol = useColorModeValue('gray.500', 'gray.400');
  const donutTrack = useColorModeValue('#EDF2F7', '#2D3748');
  const toolbarBg = useColorModeValue('gray.50', 'gray.900');

  useEffect(() => {
    setLoading(true);
    Promise.all([api.listRecords(), api.listFiles()])
      .then(([recs, pdfs]) => {
        setRecords(recs);
        setFiles(pdfs);
      })
      .finally(() => setLoading(false));
  }, [refreshKey]);

  useEffect(() => {
    if (selectedTabIdx > templates.length) {
      setSelectedTabIdx(0);
    }
  }, [templates.length, selectedTabIdx]);

  const activeTemplate: Template | null =
    selectedTabIdx === 0 ? null : templates[selectedTabIdx - 1] ?? null;

  const filteredRecords = useMemo(() => {
    if (!activeTemplate) return records;
    return records.filter((r) => r.template_id === activeTemplate.id);
  }, [records, activeTemplate]);

  // Overview mode stats
  const overviewData = useMemo(() => {
    const byTemplate = templates.map((t, idx) => ({
      template_id: t.id,
      template_name: t.name,
      color: t.color || getChartColor(idx),
      count: records.filter((r) => r.template_id === t.id).length,
    }));
    const total = byTemplate.reduce((s, b) => s + b.count, 0) || 1;
    const byTemplateWithPct = byTemplate.map((b) => ({
      ...b,
      pct: Math.round((b.count / total) * 100),
    }));

    const dayMap = new Map<string, number>();
    records.forEach((r) => {
      const day = r.extracted_at.slice(0, 10);
      dayMap.set(day, (dayMap.get(day) ?? 0) + 1);
    });
    const dailyCounts = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, shortDate: date.slice(5), count }));

    return {
      totalPdfs: files.length,
      totalRecords: records.length,
      confirmedCount: records.filter((r) => r.review_status === 'confirmed').length,
      pendingCount: records.filter((r) => r.review_status === 'pending').length,
      byTemplate: byTemplateWithPct,
      dailyCounts,
    };
  }, [templates, records, files]);

  // Dynamic template analytics
  const templateAnalytics = useMemo(() => {
    if (!activeTemplate) return null;
    return buildTemplateAnalytics(activeTemplate, filteredRecords);
  }, [activeTemplate, filteredRecords]);

  // Reset default dimension/metric whenever active template changes
  useEffect(() => {
    if (!templateAnalytics) return;
    const defaultDim = templateAnalytics.dimensions[0]?.id ?? '__date__';
    const defaultMetric = templateAnalytics.metrics[0];
    setDimensionId(defaultDim);
    setMetricId(defaultMetric?.id ?? '__count__');
    setAggMethod(defaultMetric?.defaultAgg ?? 'count');
  }, [activeTemplate?.id, templateAnalytics?.dimensions.length, templateAnalytics?.metrics.length]);

  const activeDimension =
    templateAnalytics?.dimensions.find((d) => d.id === dimensionId) ??
    templateAnalytics?.dimensions[0] ??
    null;

  const activeMetric =
    templateAnalytics?.metrics.find((m) => m.id === metricId) ??
    templateAnalytics?.metrics[0] ??
    null;

  const crossData = useMemo(() => {
    if (!activeDimension || !activeMetric) return [];
    return aggregateByDimension(filteredRecords, activeDimension, activeMetric, aggMethod);
  }, [filteredRecords, activeDimension, activeMetric, aggMethod]);

  const effectiveUnit =
    activeMetric?.id === '__count__' || aggMethod === 'count' ? '份' : activeMetric?.unit ?? '';

  const donutSummary = useMemo(() => {
    if (crossData.length === 0) return 0;
    if (aggMethod === 'avg' && activeMetric?.id !== '__count__') {
      const avg = crossData.reduce((s, p) => s + p.value, 0) / crossData.length;
      return Number(avg.toFixed(1));
    }
    return Number(crossData.reduce((s, p) => s + p.value, 0).toFixed(1));
  }, [crossData, aggMethod, activeMetric]);

  if (loading && records.length === 0) {
    return (
      <Flex justify="center" align="center" minH="320px">
        <Spinner size="lg" color="blue.500" />
      </Flex>
    );
  }

  return (
    <Box>
      {/* Template Tabs */}
      <Flex justify="space-between" align="center" mb={5} gap={3} flexWrap="wrap">
        <Tabs
          variant="soft-rounded"
          colorScheme="blue"
          size="sm"
          index={selectedTabIdx}
          onChange={setSelectedTabIdx}
        >
          <TabList flexWrap="wrap" gap={1.5}>
            <Tab>全部报告总览</Tab>
            {templates.map((t) => {
              const cnt = records.filter((r) => r.template_id === t.id).length;
              return (
                <Tab key={t.id}>
                  <HStack spacing={1.5}>
                    <Text>{t.name}</Text>
                    <Badge borderRadius="full" fontSize="10px" px={1.5} colorScheme="blue" variant="subtle">
                      {cnt}
                    </Badge>
                  </HStack>
                </Tab>
              );
            })}
          </TabList>
        </Tabs>
      </Flex>

      {/* ================= MODE A: ALL TEMPLATES OVERVIEW ================= */}
      {!activeTemplate && (
        <>
          <SimpleGrid columns={{ base: 1, md: 2, lg: 4 }} spacing={4} mb={5}>
            <Card>
              <CardBody>
                <Stat>
                  <Flex justify="space-between" align="center" mb={1}>
                    <StatLabel color="gray.500" fontSize="xs" fontWeight="600">
                      报告模板数
                    </StatLabel>
                    <Box p={2} borderRadius="lg" bg="purple.50" color="purple.600" _dark={{ bg: 'purple.900', color: 'purple.200' }}>
                      <Layers size={16} />
                    </Box>
                  </Flex>
                  <StatNumber fontSize="2xl" fontWeight="800">
                    {templates.length}
                  </StatNumber>
                  <StatHelpText mb={0} color="gray.500" fontSize="xs">
                    点击上方模板标签进入多维统计
                  </StatHelpText>
                </Stat>
              </CardBody>
            </Card>

            <Card>
              <CardBody>
                <Stat>
                  <Flex justify="space-between" align="center" mb={1}>
                    <StatLabel color="gray.500" fontSize="xs" fontWeight="600">
                      已归档 PDF 文件
                    </StatLabel>
                    <Box p={2} borderRadius="lg" bg="blue.50" color="blue.600" _dark={{ bg: 'blue.900', color: 'blue.200' }}>
                      <FileText size={16} />
                    </Box>
                  </Flex>
                  <StatNumber fontSize="2xl" fontWeight="800">
                    {overviewData.totalPdfs}
                  </StatNumber>
                  <StatHelpText mb={0} color="gray.500" fontSize="xs">
                    已提取结构化记录 {overviewData.totalRecords} 条
                  </StatHelpText>
                </Stat>
              </CardBody>
            </Card>

            <Card>
              <CardBody>
                <Stat>
                  <Flex justify="space-between" align="center" mb={1}>
                    <StatLabel color="gray.500" fontSize="xs" fontWeight="600">
                      已确认报告
                    </StatLabel>
                    <Box p={2} borderRadius="lg" bg="green.50" color="green.600" _dark={{ bg: 'green.900', color: 'green.200' }}>
                      <CheckCircle2 size={16} />
                    </Box>
                  </Flex>
                  <StatNumber fontSize="2xl" fontWeight="800">
                    {overviewData.confirmedCount}
                  </StatNumber>
                  <StatHelpText mb={0} color="green.500" fontSize="xs">
                    已完成校对并入库
                  </StatHelpText>
                </Stat>
              </CardBody>
            </Card>

            <Card>
              <CardBody>
                <Stat>
                  <Flex justify="space-between" align="center" mb={1}>
                    <StatLabel color="gray.500" fontSize="xs" fontWeight="600">
                      待校对报告
                    </StatLabel>
                    <Box p={2} borderRadius="lg" bg="orange.50" color="orange.600" _dark={{ bg: 'orange.900', color: 'orange.200' }}>
                      <Clock size={16} />
                    </Box>
                  </Flex>
                  <StatNumber fontSize="2xl" fontWeight="800">
                    {overviewData.pendingCount}
                  </StatNumber>
                  <StatHelpText mb={0} color={overviewData.pendingCount ? 'orange.500' : 'green.500'} fontSize="xs">
                    {overviewData.pendingCount ? '待人工核对原件' : '全部报告已确认'}
                  </StatHelpText>
                </Stat>
              </CardBody>
            </Card>
          </SimpleGrid>

          <Grid templateColumns={{ base: '1fr', lg: '1.85fr 1fr' }} gap={5} mb={5}>
            {/* Gradient Bar Chart */}
            <Card>
              <CardHeader pb={2}>
                <Flex justify="space-between" align="center">
                  <Box>
                    <Text fontWeight="700" fontSize="sm">
                      报告提取数量趋势
                    </Text>
                    <Text fontSize="xs" color="gray.500">
                      按日期统计已入库报告份数
                    </Text>
                  </Box>
                  <Badge colorScheme="blue" variant="subtle" px={2.5} py={0.5} borderRadius="full">
                    按日统计
                  </Badge>
                </Flex>
              </CardHeader>
              <CardBody h="275px" pt={2}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={overviewData.dailyCounts}
                    margin={{ top: 24, right: 16, left: -12, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="overviewBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={barGradTop} stopOpacity={1} />
                        <stop offset="100%" stopColor={barGradBottom} stopOpacity={0.85} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="4 4" stroke={gridColor} />
                    <XAxis
                      dataKey="shortDate"
                      fontSize={12}
                      stroke={axisColor}
                      axisLine={false}
                      tickLine={false}
                      dy={6}
                    />
                    <YAxis
                      allowDecimals={false}
                      fontSize={12}
                      stroke={axisColor}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: cursorFill, radius: 6 }}
                      content={
                        <ChartTooltipCard
                          unit="份"
                          metricLabel="报告份数"
                          bg={tooltipBg}
                          borderCol={tooltipBorder}
                          titleCol={titleCol}
                          mutedCol={mutedCol}
                        />
                      }
                    />
                    <Bar
                      dataKey="count"
                      name="报告份数"
                      fill="url(#overviewBarGrad)"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={46}
                    >
                      <LabelList
                        dataKey="count"
                        position="top"
                        formatter={(v: any) => `${v}份`}
                        style={{ fill: labelFill, fontSize: 11, fontWeight: 700 }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardBody>
            </Card>

            {/* Prototype-style Donut Chart with centered total */}
            <Card>
              <CardHeader pb={2}>
                <Flex justify="space-between" align="center">
                  <Box>
                    <Text fontWeight="700" fontSize="sm">
                      各模板报告占比
                    </Text>
                    <Text fontSize="xs" color="gray.500">
                      点击列表项直接进入该模板多维看板
                    </Text>
                  </Box>
                  <Badge colorScheme="purple" variant="subtle" px={2.5} py={0.5} borderRadius="full">
                    占比分析
                  </Badge>
                </Flex>
              </CardHeader>
              <CardBody pt={2}>
                <Box position="relative" h="170px">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={
                          overviewData.byTemplate.some((b) => b.count > 0)
                            ? overviewData.byTemplate.filter((b) => b.count > 0)
                            : [{ template_id: 'empty', template_name: '暂无', count: 1, color: donutTrack }]
                        }
                        dataKey="count"
                        nameKey="template_name"
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={74}
                        paddingAngle={3}
                        cornerRadius={5}
                        stroke={cardBgHex}
                        strokeWidth={2}
                      >
                        {(overviewData.byTemplate.some((b) => b.count > 0)
                          ? overviewData.byTemplate.filter((b) => b.count > 0)
                          : [{ template_id: 'empty', color: donutTrack }]
                        ).map((entry) => (
                          <Cell key={entry.template_id} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        content={
                          <ChartTooltipCard
                            unit="份"
                            metricLabel="报告份数"
                            bg={tooltipBg}
                            borderCol={tooltipBorder}
                            titleCol={titleCol}
                            mutedCol={mutedCol}
                          />
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <Flex
                    position="absolute"
                    inset={0}
                    direction="column"
                    align="center"
                    justify="center"
                    pointerEvents="none"
                  >
                    <Text fontSize="2xl" fontWeight="800" lineHeight="1.1" color={titleCol}>
                      {overviewData.totalRecords}
                    </Text>
                    <Text fontSize="11px" color={mutedCol} mt={0.5}>
                      总记录
                    </Text>
                  </Flex>
                </Box>

                <Box mt={2}>
                  {overviewData.byTemplate.map((b, i) => (
                    <Flex
                      key={b.template_id}
                      justify="space-between"
                      align="center"
                      fontSize="xs"
                      py={1.5}
                      px={2}
                      borderRadius="md"
                      cursor="pointer"
                      _hover={{ bg: 'gray.50', _dark: { bg: 'gray.700' } }}
                      onClick={() => setSelectedTabIdx(i + 1)}
                    >
                      <HStack spacing={2} minW={0}>
                        <Box w="10px" h="10px" borderRadius="3px" bg={b.color} flexShrink={0} />
                        <Text fontWeight="500" noOfLines={1}>
                          {b.template_name}
                        </Text>
                      </HStack>
                      <Text fontWeight="700" flexShrink={0}>
                        {b.count} 份{' '}
                        <Text as="span" color={mutedCol} fontWeight="500">
                          ({b.pct}%)
                        </Text>
                      </Text>
                    </Flex>
                  ))}
                </Box>
              </CardBody>
            </Card>
          </Grid>

          <Card>
            <CardHeader borderBottomWidth="1px" py={3.5}>
              <Flex justify="space-between" align="center">
                <Text fontWeight="700" fontSize="sm">
                  近期提取报告（动态字段摘要）
                </Text>
                <Button
                  size="xs"
                  variant="ghost"
                  rightIcon={<ArrowRight size={14} />}
                  onClick={() => onNavigate('records')}
                >
                  查看全部数据
                </Button>
              </Flex>
            </CardHeader>
            <TableContainer>
              <Table size="sm">
                <Thead bg="gray.50" _dark={{ bg: 'gray.900' }}>
                  <Tr>
                    <Th>报告模板</Th>
                    <Th>提取字段摘要</Th>
                    <Th>状态</Th>
                    <Th>关联 PDF 原件</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {records.slice(0, 6).map((rec) => (
                    <Tr key={rec.id} _hover={{ bg: 'gray.50', _dark: { bg: 'gray.700' } }}>
                      <Td>
                        <Badge colorScheme="blue" variant="subtle">
                          {rec.template_name}
                        </Badge>
                      </Td>
                      <Td>
                        <Wrap spacing={1.5}>
                          {rec.values.slice(0, 3).map((v) => (
                            <WrapItem key={v.field_key}>
                              <Tag size="sm" variant="subtle" colorScheme="gray">
                                <Text as="span" color="gray.500" mr={1}>
                                  {v.label}:
                                </Text>
                                <Text as="span" fontWeight="600">
                                  {v.value || '—'}
                                </Text>
                              </Tag>
                            </WrapItem>
                          ))}
                        </Wrap>
                      </Td>
                      <Td>
                        <Badge colorScheme={rec.review_status === 'confirmed' ? 'green' : 'orange'}>
                          {rec.review_status === 'confirmed' ? '已确认' : '待校对'}
                        </Badge>
                      </Td>
                      <Td>
                        <Button
                          size="xs"
                          variant="outline"
                          colorScheme="red"
                          leftIcon={<FileText size={12} />}
                          onClick={() => onSelectRecord(rec)}
                        >
                          {rec.pdf_filename}
                        </Button>
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </TableContainer>
          </Card>
        </>
      )}

      {/* ================= MODE B: MULTI-DIMENSIONAL TEMPLATE DASHBOARD ================= */}
      {activeTemplate && templateAnalytics && (
        <>
          {/* Interactive KPI Cards: clicking any numeric KPI switches the active chart metric */}
          <SimpleGrid
            columns={{
              base: 1,
              md: 2,
              lg: Math.min(4, 1 + Math.max(1, templateAnalytics.numericMetrics.length)),
            }}
            spacing={4}
            mb={5}
          >
            <Card
              cursor="pointer"
              borderColor={metricId === '__count__' ? 'blue.400' : undefined}
              boxShadow={metricId === '__count__' ? '0 0 0 1px #4299E1' : undefined}
              transition="all 0.15s"
              onClick={() => {
                setMetricId('__count__');
                setAggMethod('count');
              }}
            >
              <CardBody>
                <Stat>
                  <Flex justify="space-between" align="center" mb={1}>
                    <StatLabel color="gray.500" fontSize="xs" fontWeight="600">
                      报告总数
                    </StatLabel>
                    <Box p={2} borderRadius="lg" bg="blue.50" color="blue.600" _dark={{ bg: 'blue.900', color: 'blue.200' }}>
                      <FileText size={16} />
                    </Box>
                  </Flex>
                  <StatNumber fontSize="2xl" fontWeight="800">
                    {templateAnalytics.totalRecords}
                  </StatNumber>
                  <StatHelpText mb={0} color="gray.500" fontSize="xs">
                    已确认 {templateAnalytics.confirmedCount} · 待校对 {templateAnalytics.pendingCount}
                  </StatHelpText>
                </Stat>
              </CardBody>
            </Card>

            {templateAnalytics.numericMetrics.slice(0, 7).map((m, idx) => {
              const isSelected = metricId === m.field.field_key;
              const color = getChartColor(idx);
              return (
                <Card
                  key={m.field.id}
                  cursor="pointer"
                  borderColor={isSelected ? 'blue.400' : undefined}
                  boxShadow={isSelected ? '0 0 0 1px #4299E1' : undefined}
                  transition="all 0.15s"
                  _hover={{ borderColor: 'blue.300' }}
                  onClick={() => {
                    setMetricId(m.field.field_key);
                    setAggMethod(m.field.data_type === 'currency' ? 'sum' : 'avg');
                  }}
                >
                  <CardBody>
                    <Stat>
                      <Flex justify="space-between" align="center" mb={1}>
                        <StatLabel color="gray.500" fontSize="xs" fontWeight="600">
                          {m.field.label}（{m.field.data_type === 'currency' ? '合计' : '均值'}）
                        </StatLabel>
                        <Box
                          p={2}
                          borderRadius="lg"
                          bg="blue.50"
                          color={color}
                          _dark={{ bg: 'gray.700' }}
                        >
                          <TrendingUp size={16} />
                        </Box>
                      </Flex>
                      <StatNumber fontSize="2xl" fontWeight="800" color={color}>
                        {formatMetricValue(
                          m.field.data_type === 'currency' ? m.sum : m.avg,
                          m.unit
                        )}
                      </StatNumber>
                      <StatHelpText mb={0} color="gray.500" fontSize="xs">
                        范围：{formatMetricValue(m.min, m.unit)} ~ {formatMetricValue(m.max, m.unit)}
                      </StatHelpText>
                    </Stat>
                  </CardBody>
                </Card>
              );
            })}
          </SimpleGrid>

          {filteredRecords.length === 0 ? (
            <Card mb={5}>
              <CardBody py={12} textAlign="center">
                <Text fontWeight="600" mb={1}>
                  「{activeTemplate.name}」暂无提取数据
                </Text>
                <Text fontSize="xs" color="gray.500" mb={4}>
                  上传该类型的 PDF 报告并保存提取结果后，即可按维度与指标自由组合分析。
                </Text>
                <Button size="sm" onClick={() => onNavigate('upload')}>
                  去上传 PDF 提取
                </Button>
              </CardBody>
            </Card>
          ) : (
            <>
              {/* Dimension x Metric x Aggregation Control Bar */}
              <Card mb={5}>
                <CardBody py={3.5} bg={toolbarBg}>
                  <Flex justify="space-between" align="center" gap={4} flexWrap="wrap">
                    <HStack spacing={3} flexWrap="wrap">
                      <HStack spacing={1.5} color={mutedCol}>
                        <SlidersHorizontal size={14} />
                        <Text fontSize="xs" fontWeight="700">
                          多维交叉分析
                        </Text>
                      </HStack>

                      <HStack spacing={2}>
                        <Text fontSize="xs" color={mutedCol} fontWeight="600">
                          分组维度
                        </Text>
                        <ChakraSelect
                          size="sm"
                          w="175px"
                          value={activeDimension?.id ?? ''}
                          onChange={setDimensionId}
                          options={templateAnalytics.dimensions.map((d) => ({
                            value: d.id,
                            label: d.label,
                          }))}
                        />
                      </HStack>

                      <HStack spacing={2}>
                        <Text fontSize="xs" color={mutedCol} fontWeight="600">
                          统计指标
                        </Text>
                        <ChakraSelect
                          size="sm"
                          w="185px"
                          value={activeMetric?.id ?? '__count__'}
                          onChange={(val) => {
                            setMetricId(val);
                            const m = templateAnalytics.metrics.find((x) => x.id === val);
                            if (m) setAggMethod(m.defaultAgg);
                          }}
                          options={templateAnalytics.metrics.map((m) => ({
                            value: m.id,
                            label: m.label,
                          }))}
                        />
                      </HStack>

                      {activeMetric?.id !== '__count__' && (
                        <HStack spacing={2}>
                          <Text fontSize="xs" color={mutedCol} fontWeight="600">
                            聚合方式
                          </Text>
                          <ChakraSelect
                            size="sm"
                            w="110px"
                            value={aggMethod}
                            onChange={(v) => setAggMethod(v as AggMethod)}
                            options={[
                              { value: 'avg', label: '平均值' },
                              { value: 'sum', label: '合计' },
                              { value: 'max', label: '最大值' },
                              { value: 'min', label: '最小值' },
                              { value: 'count', label: '样本数' },
                            ]}
                          />
                        </HStack>
                      )}
                    </HStack>

                    <HStack spacing={1}>
                      <ChakraTooltip label="渐变柱状图">
                        <IconButton
                          aria-label="柱状图"
                          icon={<BarChart3 size={15} />}
                          size="sm"
                          variant={chartType === 'bar' ? 'solid' : 'outline'}
                          colorScheme={chartType === 'bar' ? 'blue' : 'gray'}
                          onClick={() => setChartType('bar')}
                        />
                      </ChakraTooltip>
                      <ChakraTooltip label="平滑趋势面积图">
                        <IconButton
                          aria-label="趋势面积图"
                          icon={<LineChartIcon size={15} />}
                          size="sm"
                          variant={chartType === 'area' ? 'solid' : 'outline'}
                          colorScheme={chartType === 'area' ? 'blue' : 'gray'}
                          onClick={() => setChartType('area')}
                        />
                      </ChakraTooltip>
                    </HStack>
                  </Flex>
                </CardBody>
              </Card>

              {/* Main 2-column Prototype-Grade Charts */}
              <Grid templateColumns={{ base: '1fr', lg: '1.85fr 1fr' }} gap={5} mb={5}>
                {/* Left: Primary Dimension x Metric Chart */}
                <Card>
                  <CardHeader pb={2}>
                    <Flex justify="space-between" align="center" gap={2} flexWrap="wrap">
                      <Box>
                        <Text fontWeight="700" fontSize="sm">
                          按「{activeDimension?.label}」统计「{activeMetric?.label}」
                        </Text>
                        <Text fontSize="xs" color="gray.500">
                          聚合口径：{AGG_LABELS[aggMethod]} · 共 {crossData.length} 个分组
                        </Text>
                      </Box>
                      <Badge colorScheme="blue" variant="subtle" px={2.5} py={0.5} borderRadius="full">
                        {AGG_LABELS[aggMethod]}
                      </Badge>
                    </Flex>
                  </CardHeader>
                  <CardBody h="290px" pt={2}>
                    <ResponsiveContainer width="100%" height="100%">
                      {chartType === 'bar' ? (
                        <BarChart
                          data={crossData}
                          margin={{ top: 26, right: 16, left: 0, bottom: 8 }}
                        >
                          <defs>
                            <linearGradient id="crossBarGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={barGradTop} stopOpacity={1} />
                              <stop offset="100%" stopColor={barGradBottom} stopOpacity={0.85} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid vertical={false} strokeDasharray="4 4" stroke={gridColor} />
                          <XAxis
                            dataKey="shortGroup"
                            fontSize={11.5}
                            stroke={axisColor}
                            axisLine={false}
                            tickLine={false}
                            dy={6}
                          />
                          <YAxis
                            fontSize={11.5}
                            stroke={axisColor}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(v) => formatCompactNumber(Number(v), '')}
                          />
                          <Tooltip
                            cursor={{ fill: cursorFill, radius: 6 }}
                            content={
                              <ChartTooltipCard
                                unit={effectiveUnit}
                                metricLabel={`${activeMetric?.label} (${AGG_LABELS[aggMethod]})`}
                                bg={tooltipBg}
                                borderCol={tooltipBorder}
                                titleCol={titleCol}
                                mutedCol={mutedCol}
                              />
                            }
                          />
                          <Bar
                            dataKey="value"
                            fill="url(#crossBarGrad)"
                            radius={[8, 8, 0, 0]}
                            maxBarSize={52}
                          >
                            <LabelList
                              dataKey="value"
                              position="top"
                              formatter={(v: any) => formatCompactNumber(Number(v), effectiveUnit)}
                              style={{ fill: labelFill, fontSize: 11, fontWeight: 700 }}
                            />
                          </Bar>
                        </BarChart>
                      ) : (
                        <AreaChart
                          data={crossData}
                          margin={{ top: 24, right: 20, left: 0, bottom: 8 }}
                        >
                          <defs>
                            <linearGradient id="crossAreaGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={areaStroke} stopOpacity={0.32} />
                              <stop offset="100%" stopColor={areaStroke} stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid vertical={false} strokeDasharray="4 4" stroke={gridColor} />
                          <XAxis
                            dataKey="shortGroup"
                            fontSize={11.5}
                            stroke={axisColor}
                            axisLine={false}
                            tickLine={false}
                            dy={6}
                          />
                          <YAxis
                            fontSize={11.5}
                            stroke={axisColor}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(v) => formatCompactNumber(Number(v), '')}
                          />
                          <Tooltip
                            cursor={{ stroke: axisColor, strokeDasharray: '3 3' }}
                            content={
                              <ChartTooltipCard
                                unit={effectiveUnit}
                                metricLabel={`${activeMetric?.label} (${AGG_LABELS[aggMethod]})`}
                                bg={tooltipBg}
                                borderCol={tooltipBorder}
                                titleCol={titleCol}
                                mutedCol={mutedCol}
                              />
                            }
                          />
                          <Area
                            type="monotone"
                            dataKey="value"
                            stroke={areaStroke}
                            strokeWidth={2.5}
                            fill="url(#crossAreaGrad)"
                            dot={{ r: 4, fill: areaStroke, strokeWidth: 2, stroke: cardBgHex }}
                            activeDot={{ r: 6, fill: barGradTop, strokeWidth: 2, stroke: cardBgHex }}
                          />
                        </AreaChart>
                      )}
                    </ResponsiveContainer>
                  </CardBody>
                </Card>

                {/* Right: Centered Donut + Ranked Breakdown */}
                <Card>
                  <CardHeader pb={2}>
                    <Flex justify="space-between" align="center">
                      <Box>
                        <Text fontWeight="700" fontSize="sm">
                          「{activeDimension?.label}」结构占比
                        </Text>
                        <Text fontSize="xs" color="gray.500">
                          各分组对比与占比排行
                        </Text>
                      </Box>
                      <Badge colorScheme="purple" variant="subtle" px={2.5} py={0.5} borderRadius="full">
                        占比分析
                      </Badge>
                    </Flex>
                  </CardHeader>
                  <CardBody pt={2}>
                    <Box position="relative" h="168px">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={crossData.slice(0, 8)}
                            dataKey="value"
                            nameKey="group"
                            cx="50%"
                            cy="50%"
                            innerRadius={50}
                            outerRadius={74}
                            paddingAngle={3}
                            cornerRadius={5}
                            stroke={cardBgHex}
                            strokeWidth={2}
                          >
                            {crossData.slice(0, 8).map((entry, i) => (
                              <Cell key={entry.group} fill={getChartColor(i)} />
                            ))}
                          </Pie>
                          <Tooltip
                            content={
                              <ChartTooltipCard
                                unit={effectiveUnit}
                                metricLabel={activeMetric?.label}
                                bg={tooltipBg}
                                borderCol={tooltipBorder}
                                titleCol={titleCol}
                                mutedCol={mutedCol}
                              />
                            }
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <Flex
                        position="absolute"
                        inset={0}
                        direction="column"
                        align="center"
                        justify="center"
                        pointerEvents="none"
                      >
                        <Text fontSize="lg" fontWeight="800" lineHeight="1.15" color={titleCol}>
                          {formatCompactNumber(donutSummary, effectiveUnit)}
                        </Text>
                        <Text fontSize="11px" color={mutedCol} mt={0.5}>
                          {aggMethod === 'avg' && activeMetric?.id !== '__count__' ? '分组均值' : '汇总值'}
                        </Text>
                      </Flex>
                    </Box>

                    <Box mt={2} maxH="120px" overflowY="auto">
                      {crossData.slice(0, 6).map((p, i) => (
                        <Box key={p.group} mb={2}>
                          <Flex justify="space-between" align="center" fontSize="xs" mb={0.5} gap={2}>
                            <HStack spacing={2} minW={0}>
                              <Box w="9px" h="9px" borderRadius="2px" bg={getChartColor(i)} flexShrink={0} />
                              <Text noOfLines={1} fontWeight="500">
                                {p.group}
                              </Text>
                            </HStack>
                            <Text fontWeight="700" fontFamily="mono" flexShrink={0}>
                              {formatCompactNumber(p.value, effectiveUnit)}{' '}
                              <Text as="span" color={mutedCol} fontWeight="400">
                                ({p.sharePct}%)
                              </Text>
                            </Text>
                          </Flex>
                          <Box
                            h="5px"
                            w="full"
                            borderRadius="full"
                            bg={donutTrack}
                            overflow="hidden"
                          >
                            <Box
                              h="full"
                              w={`${Math.max(4, p.sharePct)}%`}
                              bg={getChartColor(i)}
                              borderRadius="full"
                              transition="width 0.25s ease"
                            />
                          </Box>
                        </Box>
                      ))}
                    </Box>
                  </CardBody>
                </Card>
              </Grid>

              {/* Cross-Dimension Pivot Summary Table (when metric is numeric) */}
              {activeMetric && activeMetric.id !== '__count__' && crossData.length > 0 && (
                <Card mb={5}>
                  <CardHeader borderBottomWidth="1px" py={3}>
                    <Flex justify="space-between" align="center">
                      <Text fontWeight="700" fontSize="sm">
                        维度汇总表：「{activeDimension?.label}」 × 「{activeMetric.label}」
                      </Text>
                      <Badge colorScheme="gray" variant="subtle">
                        {crossData.length} 个分组
                      </Badge>
                    </Flex>
                  </CardHeader>
                  <TableContainer>
                    <Table size="sm">
                      <Thead bg="gray.50" _dark={{ bg: 'gray.900' }}>
                        <Tr>
                          <Th>{activeDimension?.label}</Th>
                          <Th isNumeric>样本数</Th>
                          <Th isNumeric>平均值</Th>
                          <Th isNumeric>最小值</Th>
                          <Th isNumeric>最大值</Th>
                          <Th isNumeric>合计</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {crossData.map((row) => (
                          <Tr key={row.group} _hover={{ bg: 'gray.50', _dark: { bg: 'gray.700' } }}>
                            <Td fontWeight="600">{row.group}</Td>
                            <Td isNumeric fontFamily="mono">
                              {row.count}
                            </Td>
                            <Td isNumeric fontFamily="mono" fontWeight="600" color="blue.500">
                              {formatMetricValue(row.avg, activeMetric.unit)}
                            </Td>
                            <Td isNumeric fontFamily="mono">
                              {formatMetricValue(row.min, activeMetric.unit)}
                            </Td>
                            <Td isNumeric fontFamily="mono">
                              {formatMetricValue(row.max, activeMetric.unit)}
                            </Td>
                            <Td isNumeric fontFamily="mono" fontWeight="600">
                              {formatMetricValue(row.sum, activeMetric.unit)}
                            </Td>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </TableContainer>
                </Card>
              )}

              {/* Dynamic Detail Table */}
              <Card>
                <CardHeader borderBottomWidth="1px" py={3.5}>
                  <Flex justify="space-between" align="center">
                    <Text fontWeight="700" fontSize="sm">
                      「{activeTemplate.name}」原始数据明细
                    </Text>
                    <Button
                      size="xs"
                      variant="ghost"
                      rightIcon={<ArrowRight size={14} />}
                      onClick={() => onNavigate('records')}
                    >
                      进入数据管理
                    </Button>
                  </Flex>
                </CardHeader>
                <TableContainer>
                  <Table size="sm">
                    <Thead bg="gray.50" _dark={{ bg: 'gray.900' }}>
                      <Tr>
                        {activeTemplate.fields.map((f) => (
                          <Th key={f.id}>{f.label}</Th>
                        ))}
                        <Th>状态</Th>
                        <Th>关联 PDF 原件</Th>
                      </Tr>
                    </Thead>
                    <Tbody>
                      {filteredRecords.map((rec) => (
                        <Tr key={rec.id} _hover={{ bg: 'gray.50', _dark: { bg: 'gray.700' } }}>
                          {activeTemplate.fields.map((f) => {
                            const val =
                              rec.values.find((v) => v.field_key === f.field_key)?.value ?? '—';
                            return (
                              <Td key={f.id} fontWeight={f.data_type !== 'text' ? '600' : '400'}>
                                {val || '—'}
                              </Td>
                            );
                          })}
                          <Td>
                            <Badge
                              colorScheme={rec.review_status === 'confirmed' ? 'green' : 'orange'}
                            >
                              {rec.review_status === 'confirmed' ? '已确认' : '待校对'}
                            </Badge>
                          </Td>
                          <Td>
                            <Button
                              size="xs"
                              variant="outline"
                              colorScheme="red"
                              leftIcon={<FileText size={12} />}
                              onClick={() => onSelectRecord(rec)}
                            >
                              {rec.pdf_filename}
                            </Button>
                          </Td>
                        </Tr>
                      ))}
                    </Tbody>
                  </Table>
                </TableContainer>
              </Card>
            </>
          )}
        </>
      )}
    </Box>
  );
};
