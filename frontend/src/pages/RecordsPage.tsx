import React, { useEffect, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Card,
  Flex,
  HStack,
  Input,
  InputGroup,
  InputLeftElement,
  Spinner,
  Table,
  TableContainer,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useToast,
} from '@chakra-ui/react';
import { Download, Eye, FileText, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { ChakraSelect } from '../components/ChakraSelect';
import { DateRangePicker, type DateRange } from '../components/DateRangePicker';
import type { ExtractedRecord, Template } from '../types';

interface RecordsPageProps {
  templates: Template[];
  refreshKey: number;
  onSelectRecord: (rec: ExtractedRecord) => void;
  onChanged: () => void;
  onNavigate: (view: string) => void;
}

export const RecordsPage: React.FC<RecordsPageProps> = ({
  templates,
  refreshKey,
  onSelectRecord,
  onChanged,
  onNavigate,
}) => {
  const toast = useToast();
  const [records, setRecords] = useState<ExtractedRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [templateId, setTemplateId] = useState('all');
  const [status, setStatus] = useState('all');
  const [dateRange, setDateRange] = useState<DateRange>({ start: '', end: '' });

  const fetchRecords = () => {
    setLoading(true);
    api
      .listRecords({ template_id: templateId, status, search })
      .then(setRecords)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = setTimeout(fetchRecords, 150);
    return () => clearTimeout(timer);
  }, [templateId, status, search, refreshKey]);

  const handleDelete = async (id: string) => {
    try {
      await api.deleteRecord(id);
      toast({ title: '已删除数据记录', status: 'info', duration: 2000 });
      onChanged();
    } catch (err: any) {
      toast({ title: '删除失败', description: err?.message, status: 'error' });
    }
  };

  const filteredRecords = records.filter((r) => {
    const day = r.extracted_at.slice(0, 10);
    if (dateRange.start && day < dateRange.start) return false;
    if (dateRange.end && day > dateRange.end) return false;
    return true;
  });

  const handleExportCsv = () => {
    const headers = ['记录ID', '模板', '关联PDF', '状态', '提取时间', '字段明细'];
    const rows = filteredRecords.map((r) => [
      r.id,
      r.template_name,
      r.pdf_filename,
      r.review_status,
      r.extracted_at,
      r.values.map((v) => `${v.label}:${v.value}`).join(' | '),
    ]);
    const csv =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'king-fisher-records.csv';
    a.click();
    toast({ title: '已导出 CSV 文件', status: 'success', duration: 2000 });
  };

  const getField = (rec: ExtractedRecord, key: string, fallbackIdx = 0) =>
    rec.values.find((v) => v.field_key === key)?.value || rec.values[fallbackIdx]?.value || '-';

  const getAmount = (rec: ExtractedRecord) => {
    const f = rec.values.find((v) => v.data_type === 'currency' || v.data_type === 'number');
    if (!f) return '-';
    return f.data_type === 'currency' ? `$${Number(f.value || 0).toLocaleString()}` : f.value;
  };

  return (
    <Box>
      <Flex justify="space-between" align="center" mb={4} gap={3} flexWrap="wrap">
        <HStack spacing={3} flexWrap="wrap">
          <InputGroup size="sm" w="260px">
            <InputLeftElement pointerEvents="none" color="gray.400">
              <Search size={14} />
            </InputLeftElement>
            <Input
              bg="white"
              _dark={{ bg: 'gray.800' }}
              borderRadius="md"
              placeholder="搜索编号、字段内容、PDF名..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </InputGroup>

          <ChakraSelect
            size="sm"
            w="200px"
            value={templateId}
            onChange={setTemplateId}
            options={[
              { value: 'all', label: '全部模板' },
              ...templates.map((t) => ({ value: t.id, label: t.name })),
            ]}
          />

          <ChakraSelect
            size="sm"
            w="120px"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: '全部状态' },
              { value: 'confirmed', label: '已确认' },
              { value: 'pending', label: '待校对' },
            ]}
          />

          <DateRangePicker
            value={dateRange}
            onChange={setDateRange}
            placeholder="提取日期范围"
          />
        </HStack>

        <HStack spacing={2}>
          <Button
            size="sm"
            variant="outline"
            colorScheme="gray"
            leftIcon={<Download size={14} />}
            onClick={handleExportCsv}
          >
            导出 CSV
          </Button>
          <Button size="sm" leftIcon={<Plus size={14} />} onClick={() => onNavigate('upload')}>
            新增提取
          </Button>
        </HStack>
      </Flex>

      <Card>
        {loading ? (
          <Flex justify="center" py={12}>
            <Spinner color="blue.500" />
          </Flex>
        ) : (
          <TableContainer>
            <Table size="sm">
              <Thead bg="gray.50" _dark={{ bg: 'gray.900' }}>
                <Tr>
                  <Th>单据编号</Th>
                  <Th>提取模板</Th>
                  <Th>主体 / 批次</Th>
                  <Th>日期</Th>
                  <Th>核心数值</Th>
                  <Th>状态</Th>
                  <Th>关联 PDF 原件</Th>
                  <Th isNumeric>操作</Th>
                </Tr>
              </Thead>
              <Tbody>
                {filteredRecords.length === 0 ? (
                  <Tr>
                    <Td colSpan={8} textAlign="center" py={10} color="gray.500">
                      暂无匹配的数据记录
                    </Td>
                  </Tr>
                ) : (
                  filteredRecords.map((rec) => (
                    <Tr key={rec.id} _hover={{ bg: 'gray.50', _dark: { bg: 'gray.700' } }}>
                      <Td fontWeight="600">{getField(rec, 'doc_no', 0)}</Td>
                      <Td>
                        <Badge colorScheme="blue" variant="subtle">
                          {rec.template_name}
                        </Badge>
                      </Td>
                      <Td>{getField(rec, 'party_a', 2)}</Td>
                      <Td fontFamily="mono" fontSize="xs" color="gray.600">
                        {getField(rec, 'doc_date', 1)}
                      </Td>
                      <Td fontWeight="700">{getAmount(rec)}</Td>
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
                      <Td isNumeric>
                        <HStack spacing={1} justify="flex-end">
                          <Button
                            size="xs"
                            variant="outline"
                            colorScheme="gray"
                            leftIcon={<Eye size={12} />}
                            onClick={() => onSelectRecord(rec)}
                          >
                            溯源 / 编辑
                          </Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            colorScheme="red"
                            onClick={() => handleDelete(rec.id)}
                          >
                            <Trash2 size={13} />
                          </Button>
                        </HStack>
                      </Td>
                    </Tr>
                  ))
                )}
              </Tbody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </Box>
  );
};
