import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  AlertDescription,
  AlertIcon,
  AlertTitle,
  Badge,
  Box,
  Button,
  Card,
  CardBody,
  CardHeader,
  CloseButton,
  Flex,
  Grid,
  HStack,
  Heading,
  IconButton,
  Input,
  Text,
  VStack,
  Wrap,
  WrapItem,
  useColorModeValue,
  useToast,
} from '@chakra-ui/react';
import {
  ArrowRight,
  Check,
  CheckCheck,
  FileText,
  RefreshCw,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { api, DuplicateFileError } from '../api/client';
import { ChakraSelect } from '../components/ChakraSelect';
import { PdfViewerCanvas } from '../components/PdfViewerCanvas';
import type { RecordFieldValue, Template } from '../types';
import {
  computeSha256Hex,
  extractFieldsFromPdf,
  loadPdfDocument,
} from '../utils/pdf';

interface UploadExtractPageProps {
  templates: Template[];
  onSaved: () => void;
  onNavigate: (view: string) => void;
}

interface QueuedPdfItem {
  id: string;
  file: File;
  buffer: ArrayBuffer;
  hash: string | null;
  pageCount: number;
  values: RecordFieldValue[];
}

export const UploadExtractPage: React.FC<UploadExtractPageProps> = ({
  templates,
  onSaved,
  onNavigate,
}) => {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [queue, setQueue] = useState<QueuedPdfItem[]>([]);
  const [activeQueueId, setActiveQueueId] = useState<string | null>(null);
  const [sampleValues, setSampleValues] = useState<RecordFieldValue[]>([]);
  const [sampleDoc, setSampleDoc] = useState<PDFDocumentProxy | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [rejectedDuplicates, setRejectedDuplicates] = useState<string[]>([]);

  const queueChipBg = useColorModeValue('white', 'gray.700');
  const queueChipActiveBg = useColorModeValue('blue.50', 'blue.900');
  const queueChipBorder = useColorModeValue('gray.200', 'gray.600');

  useEffect(() => {
    if (!selectedTemplateId && templates.length > 0) {
      setSelectedTemplateId(templates[0].id);
    }
  }, [templates, selectedTemplateId]);

  const currentTemplate = templates.find((t) => t.id === selectedTemplateId) || null;
  const activeItem = queue.find((item) => item.id === activeQueueId) || null;

  // Re-extract sample preview when no queued files
  useEffect(() => {
    if (queue.length === 0 && sampleDoc && currentTemplate) {
      extractFieldsFromPdf(sampleDoc, currentTemplate.fields).then((vals) => {
        setSampleValues(vals);
        setActiveKey(vals[0]?.field_key ?? null);
      });
    }
  }, [sampleDoc, selectedTemplateId, queue.length]);

  // Re-extract all queued items when template switches
  useEffect(() => {
    if (queue.length === 0 || !currentTemplate) return;
    let cancelled = false;
    setExtracting(true);
    (async () => {
      try {
        const updated: QueuedPdfItem[] = [];
        for (const item of queue) {
          const doc = await loadPdfDocument(item.buffer);
          const vals = await extractFieldsFromPdf(doc, currentTemplate.fields);
          updated.push({ ...item, pageCount: doc.numPages, values: vals });
        }
        if (!cancelled) {
          setQueue(updated);
          setActiveKey(currentTemplate.fields[0]?.field_key ?? null);
        }
      } finally {
        if (!cancelled) setExtracting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedTemplateId]);

  const processFiles = async (fileList: File[]) => {
    if (!currentTemplate || fileList.length === 0) return;

    setExtracting(true);
    try {
      // Fetch existing server PDF hashes for immediate deduplication
      const serverFiles = await api.listFiles();
      const serverHashMap = new Map<string, string>();
      serverFiles.forEach((f) => {
        if (f.content_hash) serverHashMap.set(f.content_hash, f.filename);
      });

      const seenHashes = new Set<string>(
        queue.map((q) => q.hash).filter((h): h is string => Boolean(h))
      );
      const newItems: QueuedPdfItem[] = [];
      const skippedDuplicates: string[] = [];
      const skippedInvalid: string[] = [];

      for (const file of fileList) {
        if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
          skippedInvalid.push(file.name);
          continue;
        }
        const buffer = await file.arrayBuffer();
        const hash = await computeSha256Hex(buffer);

        if (hash && (serverHashMap.has(hash) || seenHashes.has(hash))) {
          skippedDuplicates.push(file.name);
          continue;
        }

        if (hash) seenHashes.add(hash);
        const doc = await loadPdfDocument(buffer);
        const values = await extractFieldsFromPdf(doc, currentTemplate.fields);
        newItems.push({
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          buffer,
          hash,
          pageCount: doc.numPages,
          values,
        });
      }

      if (newItems.length > 0) {
        setQueue((prev) => [...prev, ...newItems]);
        if (!activeQueueId) {
          setActiveQueueId(newItems[0].id);
        }
        setActiveKey(currentTemplate.fields[0]?.field_key ?? null);
        toast({
          title: `已载入并提取 ${newItems.length} 份 PDF`,
          status: 'success',
          duration: 2200,
        });
      }

      if (skippedDuplicates.length > 0) {
        setRejectedDuplicates(skippedDuplicates);
        toast({
          title: `不能上传重复的 PDF 文件（已拦截 ${skippedDuplicates.length} 份）`,
          description: skippedDuplicates.slice(0, 4).join('、') + (skippedDuplicates.length > 4 ? ' 等' : ''),
          status: 'warning',
          duration: 4500,
        });
      } else {
        setRejectedDuplicates([]);
      }

      if (skippedInvalid.length > 0) {
        toast({
          title: `已忽略 ${skippedInvalid.length} 个非 PDF 文件`,
          status: 'warning',
          duration: 2500,
        });
      }
    } catch (err: any) {
      toast({ title: 'PDF 解析失败', description: err?.message, status: 'error' });
    } finally {
      setExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    await processFiles(files);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    await processFiles(files);
  };

  const removeQueueItem = (id: string) => {
    setQueue((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (activeQueueId === id) {
        setActiveQueueId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const updateActiveItemValue = (idx: number, newVal: string) => {
    if (!activeItem) return;
    setQueue((prev) =>
      prev.map((item) => {
        if (item.id !== activeItem.id) return item;
        const nextVals = [...item.values];
        nextVals[idx] = { ...nextVals[idx], value: newVal };
        return { ...item, values: nextVals };
      })
    );
  };

  const reExtractActive = async () => {
    if (!activeItem || !currentTemplate) return;
    setExtracting(true);
    try {
      const doc = await loadPdfDocument(activeItem.buffer);
      const vals = await extractFieldsFromPdf(doc, currentTemplate.fields);
      setQueue((prev) =>
        prev.map((item) => (item.id === activeItem.id ? { ...item, values: vals } : item))
      );
      toast({ title: '已重新提取当前 PDF', status: 'info', duration: 1500 });
    } finally {
      setExtracting(false);
    }
  };

  const saveItems = async (itemsToSave: QueuedPdfItem[]) => {
    if (!currentTemplate || itemsToSave.length === 0) return;
    setSaving(true);
    let savedCount = 0;
    const duplicateNames: string[] = [];
    const savedIds = new Set<string>();

    try {
      for (const item of itemsToSave) {
        try {
          const uploaded = await api.uploadFile(item.file, item.pageCount, currentTemplate.id);
          await api.createRecord({
            pdf_file_id: uploaded.id,
            template_id: currentTemplate.id,
            review_status: 'confirmed',
            values: item.values,
          });
          savedCount++;
          savedIds.add(item.id);
        } catch (err: any) {
          if (err instanceof DuplicateFileError) {
            duplicateNames.push(item.file.name);
            savedIds.add(item.id);
          } else {
            throw err;
          }
        }
      }

      const remaining = queue.filter((q) => !savedIds.has(q.id));
      setQueue(remaining);
      setActiveQueueId(remaining[0]?.id ?? null);

      if (savedCount > 0) {
        toast({
          title: `成功保存 ${savedCount} 份报告并关联 PDF`,
          status: 'success',
          duration: 2600,
        });
      }
      if (duplicateNames.length > 0) {
        setRejectedDuplicates(duplicateNames);
        toast({
          title: `不能上传重复的 PDF（已拦截 ${duplicateNames.length} 份）`,
          description: duplicateNames.join('、'),
          status: 'warning',
          duration: 4500,
        });
      }

      if (remaining.length === 0 && savedCount > 0) {
        onSaved();
      }
    } catch (err: any) {
      toast({ title: '保存失败', description: err?.message, status: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (templates.length === 0) {
    return (
      <Card>
        <CardBody py={16} px={6}>
          <VStack spacing={4} maxW="460px" mx="auto" textAlign="center">
            <Flex
              w="56px"
              h="56px"
              borderRadius="2xl"
              bg="blue.50"
              color="blue.600"
              _dark={{ bg: 'blue.900', color: 'blue.200' }}
              align="center"
              justify="center"
            >
              <ScanLine size={26} />
            </Flex>
            <Heading size="md">请先创建报告提取模板</Heading>
            <Text fontSize="sm" color="gray.500" lineHeight="1.7">
              当前还没有可用的提取模板。请先前往「模板区域标注」上传一份样本 PDF，用鼠标框选需要提取的数据位置并保存模板，之后即可在此批量上传同类 PDF 自动提取。
            </Text>
            <Button
              mt={2}
              size="md"
              rightIcon={<ArrowRight size={16} />}
              onClick={() => onNavigate('templates')}
            >
              前往创建第一个模板
            </Button>
          </VStack>
        </CardBody>
      </Card>
    );
  }

  const displayedValues = activeItem ? activeItem.values : sampleValues;
  const previewSource = activeItem
    ? activeItem.buffer
    : currentTemplate?.sample_file_id
    ? api.getFileContentUrl(currentTemplate.sample_file_id)
    : null;

  return (
    <Box>
      <Card
        mb={4}
        borderStyle="dashed"
        borderWidth="2px"
        borderColor={isDragging ? 'blue.500' : 'blue.200'}
        bg={isDragging ? 'blue.100' : 'blue.50'}
        _dark={{
          bg: isDragging ? 'blue.900' : 'gray.800',
          borderColor: isDragging ? 'blue.400' : 'blue.700',
        }}
        boxShadow={isDragging ? '0 0 0 3px rgba(66, 153, 225, 0.28)' : undefined}
        transition="all 0.15s ease"
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <CardBody py={4}>
          <Flex justify="space-between" align="center" gap={4} flexWrap="wrap">
            <Box>
              <Text fontWeight="700" fontSize="sm" color="blue.900" _dark={{ color: 'blue.200' }}>
                {isDragging
                  ? '松开鼠标即可批量上传并自动去重提取'
                  : '上传 PDF 并按指定坐标区域自动提取（支持多选 & 自动去重）'}
              </Text>
              <Text fontSize="xs" color="blue.700" _dark={{ color: 'gray.400' }} mt={0.5}>
                可一次多选或拖拽多份本地 PDF 到此区域；系统会基于文件内容自动去重，已上传过的 PDF 将自动跳过。
              </Text>
            </Box>

            <HStack spacing={3} flexWrap="wrap">
              <ChakraSelect
                size="sm"
                w="230px"
                value={selectedTemplateId}
                onChange={setSelectedTemplateId}
                placeholder="选择提取模板"
                options={templates.map((t) => ({
                  value: t.id,
                  label: `${t.name} (${t.fields.length} 字段)`,
                }))}
              />

              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                multiple
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
              <Button
                size="sm"
                leftIcon={<Upload size={14} />}
                isLoading={extracting}
                onClick={() => fileInputRef.current?.click()}
              >
                选择本地 PDF（可多选）
              </Button>
            </HStack>
          </Flex>
        </CardBody>
      </Card>

      {/* Rejected duplicate PDFs alert */}
      {rejectedDuplicates.length > 0 && (
        <Alert status="warning" borderRadius="xl" mb={4} variant="subtle">
          <AlertIcon />
          <Box flex="1">
            <AlertTitle fontSize="sm">已阻止上传重复的 PDF 文件</AlertTitle>
            <AlertDescription fontSize="xs">
              以下文件内容已存在于 PDF 文件库或当前队列中，系统禁止重复上传：
              <Text as="span" fontWeight="700" ml={1}>
                {rejectedDuplicates.join('、')}
              </Text>
            </AlertDescription>
          </Box>
          <CloseButton alignSelf="flex-start" onClick={() => setRejectedDuplicates([])} />
        </Alert>
      )}

      {/* Multi-file Queue Bar */}
      {queue.length > 0 && (
        <Card mb={4}>
          <CardBody py={3}>
            <Flex justify="space-between" align="center" gap={3} flexWrap="wrap" mb={2.5}>
              <HStack spacing={2}>
                <Text fontSize="xs" fontWeight="700">
                  待校对队列
                </Text>
                <Badge colorScheme="blue" borderRadius="full" px={2}>
                  {queue.length} 份 PDF
                </Badge>
                <Text fontSize="xs" color="gray.500">
                  点击文件切换下方校对视图
                </Text>
              </HStack>

              <HStack spacing={2}>
                <Button
                  size="xs"
                  variant="ghost"
                  colorScheme="gray"
                  onClick={() => {
                    setQueue([]);
                    setActiveQueueId(null);
                  }}
                >
                  清空队列
                </Button>
                <Button
                  size="xs"
                  leftIcon={<CheckCheck size={14} />}
                  isLoading={saving}
                  onClick={() => saveItems(queue)}
                >
                  全部保存并关联 PDF ({queue.length})
                </Button>
              </HStack>
            </Flex>

            <Wrap spacing={2}>
              {queue.map((item) => {
                const isActive = item.id === activeItem?.id;
                return (
                  <WrapItem key={item.id}>
                    <Flex
                      align="center"
                      gap={2}
                      px={2.5}
                      py={1.5}
                      borderRadius="lg"
                      borderWidth="1px"
                      borderColor={isActive ? 'blue.400' : queueChipBorder}
                      bg={isActive ? queueChipActiveBg : queueChipBg}
                      cursor="pointer"
                      transition="all 0.12s"
                      onClick={() => setActiveQueueId(item.id)}
                    >
                      <Box color="red.500">
                        <FileText size={13} />
                      </Box>
                      <Text fontSize="xs" fontWeight={isActive ? '700' : '500'} maxW="200px" noOfLines={1}>
                        {item.file.name}
                      </Text>
                      <IconButton
                        aria-label="移出队列"
                        icon={<X size={12} />}
                        size="xs"
                        h="18px"
                        minW="18px"
                        variant="ghost"
                        colorScheme="gray"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeQueueItem(item.id);
                        }}
                      />
                    </Flex>
                  </WrapItem>
                );
              })}
            </Wrap>
          </CardBody>
        </Card>
      )}

      <Grid templateColumns={{ base: '1fr', lg: '1.25fr 1fr' }} gap={5} alignItems="start">
        <PdfViewerCanvas
          source={previewSource}
          filename={
            activeItem
              ? activeItem.file.name
              : currentTemplate
              ? `${currentTemplate.name}（样本预览）`
              : '未选择文件'
          }
          boxes={(currentTemplate?.fields ?? []).map((f) => ({
            id: f.field_key,
            label: f.label,
            page_number: f.page_number,
            x: f.x,
            y: f.y,
            width: f.width,
            height: f.height,
          }))}
          activeBoxId={activeKey}
          onBoxClick={(id) => setActiveKey(id)}
          onDocLoaded={(doc) => {
            if (!activeItem) setSampleDoc(doc);
          }}
        />

        <Card>
          <CardHeader borderBottomWidth="1px" pb={3}>
            <Flex justify="space-between" align="center">
              <Box>
                <Text fontWeight="700" fontSize="sm">
                  提取结果校对
                </Text>
                <Text fontSize="xs" color="gray.500">
                  {activeItem
                    ? `当前文件：${activeItem.file.name}`
                    : '当前展示样本 PDF 试提取结果，上传本地 PDF 后可保存入库'}
                </Text>
              </Box>
              <Badge colorScheme={activeItem ? 'orange' : 'gray'}>
                {activeItem ? '待保存' : '样本预览'}
              </Badge>
            </Flex>
          </CardHeader>
          <CardBody>
            <VStack spacing={3} align="stretch">
              {displayedValues.map((v, idx) => {
                const isActive = activeKey === v.field_key;
                return (
                  <Box
                    key={v.field_key}
                    p={3}
                    borderWidth="1px"
                    borderRadius="lg"
                    borderColor={isActive ? 'red.400' : 'gray.200'}
                    bg={isActive ? 'red.50' : 'white'}
                    _dark={{
                      borderColor: isActive ? 'red.400' : 'gray.600',
                      bg: isActive ? 'rgba(229, 62, 62, 0.14)' : 'gray.700',
                    }}
                    cursor="pointer"
                    onClick={() => setActiveKey(v.field_key)}
                  >
                    <Flex justify="space-between" align="center" mb={1.5}>
                      <Text fontSize="xs" fontWeight="700">
                        {v.label}
                      </Text>
                      <Text fontSize="11px" fontFamily="mono" color="gray.500">
                        P{v.page_number} · x:{v.x}% y:{v.y}%
                      </Text>
                    </Flex>
                    <Input
                      size="sm"
                      bg="white"
                      _dark={{ bg: 'gray.800' }}
                      placeholder="该区域未检测到文本，可手动输入"
                      value={v.value}
                      isReadOnly={!activeItem}
                      onFocus={() => setActiveKey(v.field_key)}
                      onChange={(e) => updateActiveItemValue(idx, e.target.value)}
                    />
                  </Box>
                );
              })}
            </VStack>

            <Flex justify="flex-end" gap={2} mt={5} flexWrap="wrap">
              <Button
                size="sm"
                variant="outline"
                colorScheme="gray"
                leftIcon={<RefreshCw size={14} />}
                isLoading={extracting}
                isDisabled={!activeItem || !currentTemplate}
                onClick={reExtractActive}
              >
                重新提取
              </Button>
              <Button
                size="sm"
                variant={queue.length > 1 ? 'outline' : 'solid'}
                leftIcon={<Check size={14} />}
                isLoading={saving}
                isDisabled={!activeItem}
                onClick={() => activeItem && saveItems([activeItem])}
              >
                保存当前文件
              </Button>
              {queue.length > 1 && (
                <Button
                  size="sm"
                  leftIcon={<CheckCheck size={14} />}
                  isLoading={saving}
                  onClick={() => saveItems(queue)}
                >
                  全部保存 ({queue.length})
                </Button>
              )}
            </Flex>
          </CardBody>
        </Card>
      </Grid>
    </Box>
  );
};
