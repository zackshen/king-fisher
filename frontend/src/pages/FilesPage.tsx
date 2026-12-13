import React, { useEffect, useRef, useState } from 'react';
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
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
  useDisclosure,
  useToast,
} from '@chakra-ui/react';
import { ExternalLink, FileText, Search, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { DateRangePicker, type DateRange } from '../components/DateRangePicker';
import type { ExtractedRecord, PdfFile } from '../types';
import { formatBytes } from '../utils/pdf';

interface FilesPageProps {
  refreshKey: number;
  onSelectRecord: (rec: ExtractedRecord) => void;
  onChanged: () => void;
}

export const FilesPage: React.FC<FilesPageProps> = ({
  refreshKey,
  onSelectRecord,
  onChanged,
}) => {
  const toast = useToast();
  const cancelBatchRef = useRef<HTMLButtonElement | null>(null);
  const { isOpen: isBatchOpen, onOpen: onBatchOpen, onClose: onBatchClose } = useDisclosure();

  const [files, setFiles] = useState<PdfFile[]>([]);
  const [records, setRecords] = useState<ExtractedRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState<DateRange>({ start: '', end: '' });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchDeleting, setBatchDeleting] = useState(false);

  useEffect(() => {
    setLoading(true);
    Promise.all([api.listFiles(), api.listRecords()])
      .then(([f, r]) => {
        setFiles(f);
        setRecords(r);
        setSelectedIds((prev) => prev.filter((id) => f.some((item) => item.id === id)));
      })
      .finally(() => setLoading(false));
  }, [refreshKey]);

  const filtered = files.filter((f) => {
    if (!f.filename.toLowerCase().includes(search.trim().toLowerCase())) return false;
    const day = f.uploaded_at.slice(0, 10);
    if (dateRange.start && day < dateRange.start) return false;
    if (dateRange.end && day > dateRange.end) return false;
    return true;
  });

  const filteredIds = filtered.map((f) => f.id);
  const selectedInFiltered = filteredIds.filter((id) => selectedIds.includes(id));
  const allChecked = filteredIds.length > 0 && selectedInFiltered.length === filteredIds.length;
  const isIndeterminate = selectedInFiltered.length > 0 && !allChecked;

  const toggleAll = () => {
    if (allChecked) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteFile(id);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      toast({ title: '已删除 PDF 文件及关联记录', status: 'info', duration: 2000 });
      onChanged();
    } catch (err: any) {
      toast({ title: '删除失败', description: err?.message, status: 'error' });
    }
  };

  const handleBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    setBatchDeleting(true);
    try {
      const count = selectedIds.length;
      await Promise.all(selectedIds.map((id) => api.deleteFile(id)));
      setSelectedIds([]);
      onBatchClose();
      onChanged();
      toast({ title: `已批量删除 ${count} 个 PDF 文件`, status: 'info', duration: 2500 });
    } catch (err: any) {
      toast({ title: '批量删除失败', description: err?.message, status: 'error' });
    } finally {
      setBatchDeleting(false);
    }
  };

  return (
    <Box>
      <Flex justify="space-between" align="center" mb={4} gap={3} flexWrap="wrap">
        <HStack spacing={3} flexWrap="wrap">
          <InputGroup size="sm" w="240px">
            <InputLeftElement pointerEvents="none" color="gray.400">
              <Search size={14} />
            </InputLeftElement>
            <Input
              bg="white"
              _dark={{ bg: 'gray.800' }}
              borderRadius="md"
              placeholder="搜索 PDF 文件名..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </InputGroup>

          <DateRangePicker
            value={dateRange}
            onChange={setDateRange}
            placeholder="上传日期范围"
          />

          {selectedIds.length > 0 && (
            <HStack spacing={2}>
              <Button
                size="sm"
                colorScheme="red"
                leftIcon={<Trash2 size={14} />}
                onClick={onBatchOpen}
              >
                批量删除 ({selectedIds.length})
              </Button>
              <Button
                size="sm"
                variant="ghost"
                colorScheme="gray"
                onClick={() => setSelectedIds([])}
              >
                取消选择
              </Button>
            </HStack>
          )}
        </HStack>
        <Text fontSize="xs" color="gray.500">
          共 {filtered.length} 个文件
        </Text>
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
                  <Th w="40px">
                    <Checkbox
                      isChecked={allChecked}
                      isIndeterminate={isIndeterminate}
                      onChange={toggleAll}
                      isDisabled={filtered.length === 0}
                    />
                  </Th>
                  <Th>PDF 文件名</Th>
                  <Th>应用模板</Th>
                  <Th>大小 / 页数</Th>
                  <Th>上传时间</Th>
                  <Th>关联记录数</Th>
                  <Th>状态</Th>
                  <Th isNumeric>操作</Th>
                </Tr>
              </Thead>
              <Tbody>
                {filtered.length === 0 ? (
                  <Tr>
                    <Td colSpan={8} textAlign="center" py={10} color="gray.500">
                      暂无 PDF 文件
                    </Td>
                  </Tr>
                ) : (
                  filtered.map((f) => {
                    const linkedRec = records.find((r) => r.pdf_file_id === f.id);
                    const isChecked = selectedIds.includes(f.id);
                    return (
                      <Tr
                        key={f.id}
                        bg={isChecked ? 'blue.50' : undefined}
                        _dark={{ bg: isChecked ? 'blue.900' : undefined }}
                        _hover={{ bg: isChecked ? 'blue.50' : 'gray.50', _dark: { bg: isChecked ? 'blue.900' : 'gray.700' } }}
                      >
                        <Td>
                          <Checkbox isChecked={isChecked} onChange={() => toggleOne(f.id)} />
                        </Td>
                        <Td>
                        <HStack spacing={2}>
                          <Box color="red.500">
                            <FileText size={15} />
                          </Box>
                          <Text fontWeight="600">{f.filename}</Text>
                        </HStack>
                      </Td>
                      <Td>
                        {f.template_name ? (
                          <Badge colorScheme="blue" variant="subtle">
                            {f.template_name}
                          </Badge>
                        ) : (
                          <Text color="gray.400" fontSize="xs">
                            样本文件
                          </Text>
                        )}
                      </Td>
                      <Td fontFamily="mono" fontSize="xs" color="gray.600">
                        {formatBytes(f.file_size)} · {f.page_count} 页
                      </Td>
                      <Td fontFamily="mono" fontSize="xs" color="gray.600">
                        {f.uploaded_at.slice(0, 16).replace('T', ' ')}
                      </Td>
                      <Td fontWeight="600">{f.record_count} 条</Td>
                      <Td>
                        <Badge
                          colorScheme={
                            f.status === 'confirmed'
                              ? 'green'
                              : f.status === 'pending'
                              ? 'orange'
                              : 'gray'
                          }
                        >
                          {f.status === 'confirmed'
                            ? '已确认'
                            : f.status === 'pending'
                            ? '待校对'
                            : '已上传'}
                        </Badge>
                      </Td>
                      <Td isNumeric>
                        <HStack spacing={1} justify="flex-end">
                          {linkedRec && (
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => onSelectRecord(linkedRec)}
                            >
                              查看关联数据
                            </Button>
                          )}
                          <Button
                            as="a"
                            href={api.getFileContentUrl(f.id)}
                            target="_blank"
                            size="xs"
                            variant="outline"
                            colorScheme="gray"
                            leftIcon={<ExternalLink size={12} />}
                          >
                            原件
                          </Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            colorScheme="red"
                            onClick={() => handleDelete(f.id)}
                          >
                            <Trash2 size={13} />
                          </Button>
                        </HStack>
                      </Td>
                    </Tr>
                  );
                }))}
              </Tbody>
            </Table>
          </TableContainer>
        )}
      </Card>

      <AlertDialog
        isOpen={isBatchOpen}
        leastDestructiveRef={cancelBatchRef}
        onClose={onBatchClose}
        isCentered
      >
        <AlertDialogOverlay>
          <AlertDialogContent>
            <AlertDialogHeader fontSize="md" fontWeight="700">
              确认批量删除 {selectedIds.length} 个 PDF 文件？
            </AlertDialogHeader>
            <AlertDialogBody fontSize="sm" color="gray.600">
              删除后，所选 PDF 原始文件及其关联的提取数据记录都会被永久移除，无法恢复。
            </AlertDialogBody>
            <AlertDialogFooter gap={2}>
              <Button ref={cancelBatchRef} size="sm" variant="outline" colorScheme="gray" onClick={onBatchClose}>
                取消
              </Button>
              <Button size="sm" colorScheme="red" isLoading={batchDeleting} onClick={handleBatchDelete}>
                确认删除
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogOverlay>
      </AlertDialog>
    </Box>
  );
};
