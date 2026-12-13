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
  Tr,
  Wrap,
  WrapItem,
} from '@chakra-ui/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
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
  TrendingUp,
} from 'lucide-react';
import { api } from '../api/client';
import type { ExtractedRecord, PdfFile, Template } from '../types';
import {
  buildTemplateAnalytics,
  formatMetricValue,
  getChartColor,
} from '../utils/analytics';

interface DashboardPageProps {
  templates: Template[];
  refreshKey: number;
  onSelectRecord: (rec: ExtractedRecord) => void;
  onNavigate: (view: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  templates,
  refreshKey,
  onSelectRecord,
  onNavigate,
}) => {
  const [selectedTabIdx, setSelectedTabIdx] = useState(0); // 0 = All Overview, 1..N = specific template
  const [records, setRecords] = useState<ExtractedRecord[]>([]);
  const [files, setFiles] = useState<PdfFile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([api.listRecords(), api.listFiles()])
      .then(([recs, pdfs]) => {
        setRecords(recs);
        setFiles(pdfs);
      })
      .finally(() => setLoading(false));
  }, [refreshKey]);

  // Reset tab if templates list shrinks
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

  // Overview analytics (when "全部报告总览" is selected)
  const overviewData = useMemo(() => {
    const byTemplate = templates.map((t, idx) => ({
      template_id: t.id,
      template_name: t.name,
      color: t.color || getChartColor(idx),
      count: records.filter((r) => r.template_id === t.id).length,
    }));

    const dayMap = new Map<string, number>();
    records.forEach((r) => {
      const day = r.extracted_at.slice(0, 10);
      dayMap.set(day, (dayMap.get(day) ?? 0) + 1);
    });
    const dailyCounts = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));

    return {
      totalPdfs: files.length,
      totalRecords: records.length,
      confirmedCount: records.filter((r) => r.review_status === 'confirmed').length,
      pendingCount: records.filter((r) => r.review_status === 'pending').length,
      byTemplate,
      dailyCounts,
    };
  }, [templates, records, files]);

  // Dynamic field-driven analytics for the selected template
  const templateAnalytics = useMemo(() => {
    if (!activeTemplate) return null;
    return buildTemplateAnalytics(activeTemplate, filteredRecords);
  }, [activeTemplate, filteredRecords]);

  if (loading && records.length === 0) {
    return (
      <Flex justify="center" align="center" minH="320px">
        <Spinner size="lg" color="blue.500" />
      </Flex>
    );
  }

  return (
    <Box>
      {/* Dynamic Template Switcher Tabs */}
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
                    点击上方模板标签查看专属字段看板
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

          <Grid templateColumns={{ base: '1fr', lg: '1.8fr 1fr' }} gap={5} mb={5}>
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
                  <Badge colorScheme="blue">按日统计</Badge>
                </Flex>
              </CardHeader>
              <CardBody h="250px">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overviewData.dailyCounts}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" fontSize={12} stroke="#718096" />
                    <YAxis allowDecimals={false} fontSize={12} stroke="#718096" />
                    <Tooltip />
                    <Bar dataKey="count" name="报告份数" fill="#3182CE" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </CardBody>
            </Card>

            <Card>
              <CardHeader pb={2}>
                <Flex justify="space-between" align="center">
                  <Box>
                    <Text fontWeight="700" fontSize="sm">
                      各模板报告占比
                    </Text>
                    <Text fontSize="xs" color="gray.500">
                      点击上方对应模板标签可查看字段级分析
                    </Text>
                  </Box>
                </Flex>
              </CardHeader>
              <CardBody>
                <Box h="155px">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={overviewData.byTemplate.filter((b) => b.count > 0)}
                        dataKey="count"
                        nameKey="template_name"
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={66}
                        paddingAngle={3}
                      >
                        {overviewData.byTemplate
                          .filter((b) => b.count > 0)
                          .map((entry) => (
                            <Cell key={entry.template_id} fill={entry.color} />
                          ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </Box>
                <Box mt={2}>
                  {overviewData.byTemplate.map((b, i) => (
                    <Flex
                      key={b.template_id}
                      justify="space-between"
                      align="center"
                      fontSize="xs"
                      py={1}
                      px={1.5}
                      borderRadius="md"
                      cursor="pointer"
                      _hover={{ bg: 'gray.50', _dark: { bg: 'gray.700' } }}
                      onClick={() => setSelectedTabIdx(i + 1)}
                    >
                      <HStack spacing={2}>
                        <Box w="10px" h="10px" borderRadius="sm" bg={b.color} />
                        <Text fontWeight="500">{b.template_name}</Text>
                      </HStack>
                      <Text fontWeight="700">{b.count} 份</Text>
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

      {/* ================= MODE B: DYNAMIC TEMPLATE-DRIVEN DASHBOARD ================= */}
      {activeTemplate && templateAnalytics && (
        <>
          {/* Dynamic KPI Grid: Base Count + Auto-generated KPI per Numeric Field */}
          <SimpleGrid
            columns={{
              base: 1,
              md: 2,
              lg: Math.min(4, 2 + templateAnalytics.numericMetrics.length),
            }}
            spacing={4}
            mb={5}
          >
            <Card>
              <CardBody>
                <Stat>
                  <Flex justify="space-between" align="center" mb={1}>
                    <StatLabel color="gray.500" fontSize="xs" fontWeight="600">
                      {activeTemplate.name} · 报告总数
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

            <Card>
              <CardBody>
                <Stat>
                  <Flex justify="space-between" align="center" mb={1}>
                    <StatLabel color="gray.500" fontSize="xs" fontWeight="600">
                      定义提取字段
                    </StatLabel>
                    <Box p={2} borderRadius="lg" bg="purple.50" color="purple.600" _dark={{ bg: 'purple.900', color: 'purple.200' }}>
                      <BarChart3 size={16} />
                    </Box>
                  </Flex>
                  <StatNumber fontSize="2xl" fontWeight="800">
                    {activeTemplate.fields.length}
                  </StatNumber>
                  <StatHelpText mb={0} color="gray.500" fontSize="xs">
                    数值指标 {templateAnalytics.numericMetrics.length} 个 · 分类字段 {templateAnalytics.categoryDistributions.length} 个
                  </StatHelpText>
                </Stat>
              </CardBody>
            </Card>

            {templateAnalytics.numericMetrics.slice(0, 6).map((m, idx) => (
              <Card key={m.field.id}>
                <CardBody>
                  <Stat>
                    <Flex justify="space-between" align="center" mb={1}>
                      <StatLabel color="gray.500" fontSize="xs" fontWeight="600">
                        {m.field.label}（{m.field.data_type === 'currency' ? '合计' : '均值'}）
                      </StatLabel>
                      <Box
                        p={2}
                        borderRadius="lg"
                        bg="green.50"
                        color="green.600"
                        _dark={{ bg: 'green.900', color: 'green.200' }}
                      >
                        <TrendingUp size={16} />
                      </Box>
                    </Flex>
                    <StatNumber fontSize="2xl" fontWeight="800" color={getChartColor(idx)}>
                      {formatMetricValue(
                        m.field.data_type === 'currency' ? m.sum : m.avg,
                        m.unit
                      )}
                    </StatNumber>
                    <StatHelpText mb={0} color="gray.500" fontSize="xs">
                      范围：{formatMetricValue(m.min, m.unit)} ~ {formatMetricValue(m.max, m.unit)}（{m.count} 份样本）
                    </StatHelpText>
                  </Stat>
                </CardBody>
              </Card>
            ))}
          </SimpleGrid>

          {/* Empty state when template has no records yet */}
          {filteredRecords.length === 0 ? (
            <Card mb={5}>
              <CardBody py={12} textAlign="center">
                <Text fontWeight="600" mb={1}>
                  「{activeTemplate.name}」暂无提取数据
                </Text>
                <Text fontSize="xs" color="gray.500" mb={4}>
                  上传该类型的 PDF 报告并保存提取结果后，系统将自动根据模板字段生成统计图表与数据表。
                </Text>
                <Button size="sm" onClick={() => onNavigate('upload')}>
                  去上传 PDF 提取
                </Button>
              </CardBody>
            </Card>
          ) : (
            <>
              {/* Auto-generated Charts for Numeric & Categorical Fields */}
              {(templateAnalytics.numericMetrics.length > 0 ||
                templateAnalytics.categoryDistributions.length > 0) && (
                <SimpleGrid
                  columns={{
                    base: 1,
                    lg:
                      templateAnalytics.numericMetrics.length +
                        templateAnalytics.categoryDistributions.length ===
                      1
                        ? 1
                        : 2,
                  }}
                  spacing={5}
                  mb={5}
                >
                  {templateAnalytics.numericMetrics.map((m, idx) => {
                    const color = getChartColor(idx);
                    const useLine = m.series.length >= 6;
                    return (
                      <Card key={m.field.id}>
                        <CardHeader pb={2}>
                          <Flex justify="space-between" align="center">
                            <Box>
                              <Text fontWeight="700" fontSize="sm">
                                {m.field.label} {m.unit ? `(${m.unit})` : ''} 分布对比
                              </Text>
                              <Text fontSize="xs" color="gray.500">
                                均值 {formatMetricValue(m.avg, m.unit)} · 最小 {formatMetricValue(m.min, m.unit)} · 最大 {formatMetricValue(m.max, m.unit)}
                              </Text>
                            </Box>
                            <Badge colorScheme="blue">数值指标</Badge>
                          </Flex>
                        </CardHeader>
                        <CardBody h="260px">
                          <ResponsiveContainer width="100%" height="100%">
                            {useLine ? (
                              <LineChart data={m.series}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                <XAxis dataKey="label" fontSize={11} stroke="#718096" />
                                <YAxis fontSize={11} stroke="#718096" />
                                <Tooltip
                                  formatter={(val: any) => [
                                    formatMetricValue(Number(val), m.unit),
                                    m.field.label,
                                  ]}
                                />
                                <Line
                                  type="monotone"
                                  dataKey="value"
                                  stroke={color}
                                  strokeWidth={2.5}
                                  dot={{ r: 4 }}
                                />
                              </LineChart>
                            ) : (
                              <BarChart data={m.series}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                <XAxis dataKey="label" fontSize={11} stroke="#718096" />
                                <YAxis fontSize={11} stroke="#718096" />
                                <Tooltip
                                  formatter={(val: any) => [
                                    formatMetricValue(Number(val), m.unit),
                                    m.field.label,
                                  ]}
                                />
                                <Bar
                                  dataKey="value"
                                  name={m.field.label}
                                  fill={color}
                                  radius={[6, 6, 0, 0]}
                                  maxBarSize={48}
                                />
                              </BarChart>
                            )}
                          </ResponsiveContainer>
                        </CardBody>
                      </Card>
                    );
                  })}

                  {templateAnalytics.categoryDistributions.slice(0, 2).map((dist) => (
                    <Card key={dist.field.id}>
                      <CardHeader pb={2}>
                        <Flex justify="space-between" align="center">
                          <Box>
                            <Text fontWeight="700" fontSize="sm">
                              {dist.field.label} 分类分布
                            </Text>
                            <Text fontSize="xs" color="gray.500">
                              共 {dist.items.length} 种不同取值
                            </Text>
                          </Box>
                          <Badge colorScheme="purple">分类统计</Badge>
                        </Flex>
                      </CardHeader>
                      <CardBody>
                        <Grid templateColumns={{ base: '1fr', sm: '160px 1fr' }} gap={4} alignItems="center">
                          <Box h="170px">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={dist.items}
                                  dataKey="count"
                                  nameKey="name"
                                  cx="50%"
                                  cy="50%"
                                  innerRadius={38}
                                  outerRadius={66}
                                  paddingAngle={2}
                                >
                                  {dist.items.map((item, i) => (
                                    <Cell key={item.name} fill={getChartColor(i)} />
                                  ))}
                                </Pie>
                                <Tooltip />
                              </PieChart>
                            </ResponsiveContainer>
                          </Box>
                          <Box maxH="180px" overflowY="auto">
                            {dist.items.map((item, i) => (
                              <Flex
                                key={item.name}
                                justify="space-between"
                                align="center"
                                fontSize="xs"
                                py={1}
                                gap={2}
                              >
                                <HStack spacing={2} minW={0}>
                                  <Box
                                    w="10px"
                                    h="10px"
                                    borderRadius="sm"
                                    bg={getChartColor(i)}
                                    flexShrink={0}
                                  />
                                  <Text noOfLines={1}>{item.name}</Text>
                                </HStack>
                                <Text fontWeight="700" flexShrink={0}>
                                  {item.count} 份
                                </Text>
                              </Flex>
                            ))}
                          </Box>
                        </Grid>
                      </CardBody>
                    </Card>
                  ))}
                </SimpleGrid>
              )}

              {/* Dynamic Table: Columns strictly mirror this template's fields */}
              <Card>
                <CardHeader borderBottomWidth="1px" py={3.5}>
                  <Flex justify="space-between" align="center">
                    <Text fontWeight="700" fontSize="sm">
                      「{activeTemplate.name}」数据明细（按模板字段自动生成列）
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
