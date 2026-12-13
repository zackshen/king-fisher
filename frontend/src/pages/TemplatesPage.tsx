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
  CardBody,
  CardHeader,
  Flex,
  Grid,
  HStack,
  IconButton,
  Input,
  Text,
  VStack,
  useDisclosure,
  useToast,
} from '@chakra-ui/react';
import { Plus, Save, Trash2, Upload } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { api, DuplicateFileError } from '../api/client';
import { ChakraSelect } from '../components/ChakraSelect';
import { PdfViewerCanvas } from '../components/PdfViewerCanvas';
import type { DataType, Template, TemplateField } from '../types';
import { extractTextInRegion } from '../utils/pdf';

interface TemplatesPageProps {
  templates: Template[];
  onChanged: () => void;
}

export const TemplatesPage: React.FC<TemplatesPageProps> = ({
  templates,
  onChanged,
}) => {
  const toast = useToast();
  const sampleInputRef = useRef<HTMLInputElement | null>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null);
  const { isOpen: isDeleteOpen, onOpen: onDeleteOpen, onClose: onDeleteClose } = useDisclosure();

  const [selectedId, setSelectedId] = useState<string>('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState<TemplateField[]>([]);
  const [sampleFileId, setSampleFileId] = useState<string | null>(null);
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);
  const [loadedDoc, setLoadedDoc] = useState<PDFDocumentProxy | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!selectedId) {
      if (templates.length > 0) {
        setSelectedId(templates[0].id);
      } else {
        setSelectedId('__new__');
        setName('新提取模板');
      }
    }
  }, [templates, selectedId]);

  useEffect(() => {
    const tpl = templates.find((t) => t.id === selectedId);
    if (tpl) {
      setName(tpl.name);
      setDescription(tpl.description);
      setFields(tpl.fields.map((f) => ({ ...f })));
      setSampleFileId(tpl.sample_file_id);
      setActiveFieldId(tpl.fields[0]?.id ?? null);
    }
  }, [selectedId, templates]);

  // Run live test extraction whenever doc or fields change
  useEffect(() => {
    if (!loadedDoc) return;
    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      for (const f of fields) {
        const res = await extractTextInRegion(loadedDoc, f.page_number, f);
        next[f.id] = res.text;
      }
      if (!cancelled) setPreviews(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadedDoc, fields]);

  const handleDrawBox = (box: {
    page_number: number;
    x: number;
    y: number;
    width: number;
    height: number;
  }) => {
    const n = fields.length + 1;
    const newField: TemplateField = {
      id: `f-${Date.now()}`,
      field_key: `field_${n}`,
      label: `新提取字段 ${n}`,
      data_type: 'text',
      ...box,
    };
    setFields((prev) => [...prev, newField]);
    setActiveFieldId(newField.id);
    toast({
      title: `已新增区域：${newField.label}`,
      description: `P${box.page_number} (x:${box.x}%, y:${box.y}%, w:${box.width}%, h:${box.height}%)`,
      status: 'success',
      duration: 2000,
    });
  };

  const handleUploadSample = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await api.uploadFile(file, 1, selectedId || undefined);
      setSampleFileId(uploaded.id);
      toast({ title: `已更新样本 PDF：${file.name}`, status: 'success' });
    } catch (err: any) {
      if (err instanceof DuplicateFileError && err.existing) {
        setSampleFileId(err.existing.id);
        toast({
          title: '复用已存在的相同 PDF 作为样本',
          description: `已直接关联文件库中的「${err.existing.filename}」`,
          status: 'info',
        });
      } else {
        toast({ title: '样本上传失败', description: err?.message, status: 'error' });
      }
    }
  };

  const handleSaveTemplate = async () => {
    if (!name.trim()) {
      toast({ title: '请输入模板名称', status: 'warning' });
      return;
    }
    setSaving(true);
    try {
      if (selectedId === '__new__') {
        const created = await api.createTemplate({
          name,
          description,
          sample_file_id: sampleFileId,
          fields: fields.map(({ id, ...rest }) => rest),
        });
        toast({ title: '模板创建成功', status: 'success' });
        onChanged();
        setSelectedId(created.id);
      } else {
        await api.updateTemplate(selectedId, {
          name,
          description,
          sample_file_id: sampleFileId,
          fields,
        });
        toast({ title: '模板保存成功', status: 'success' });
        onChanged();
      }
    } catch (err: any) {
      toast({ title: '保存失败', description: err?.message, status: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleNewTemplate = () => {
    setSelectedId('__new__');
    setName('新提取模板');
    setDescription('');
    setFields([]);
    setActiveFieldId(null);
  };

  const handleDeleteTemplate = async () => {
    if (!selectedId || selectedId === '__new__') return;
    setDeleting(true);
    try {
      await api.deleteTemplate(selectedId);
      const remaining = templates.filter((t) => t.id !== selectedId);
      if (remaining.length > 0) {
        setSelectedId(remaining[0].id);
      } else {
        setSelectedId('__new__');
        setName('新提取模板');
        setDescription('');
        setFields([]);
        setSampleFileId(null);
      }
      onDeleteClose();
      onChanged();
      toast({ title: '模板已删除', status: 'info', duration: 2000 });
    } catch (err: any) {
      toast({ title: '删除失败', description: err?.message, status: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const pdfSource = sampleFileId ? api.getFileContentUrl(sampleFileId) : null;

  return (
    <Box>
      <Flex justify="space-between" align="center" mb={4} gap={3} flexWrap="wrap">
        <HStack spacing={3} flexWrap="wrap">
          <ChakraSelect
            size="sm"
            w="230px"
            value={selectedId}
            onChange={setSelectedId}
            placeholder="选择模板"
            options={[
              ...(selectedId === '__new__'
                ? [{ value: '__new__', label: '+ 新建模板（未保存）' }]
                : []),
              ...templates.map((t) => ({ value: t.id, label: t.name })),
            ]}
          />

          <Button size="sm" variant="outline" leftIcon={<Plus size={14} />} onClick={handleNewTemplate}>
            新建模板
          </Button>

          <input
            ref={sampleInputRef}
            type="file"
            accept="application/pdf"
            style={{ display: 'none' }}
            onChange={handleUploadSample}
          />
          <Button
            size="sm"
            variant="outline"
            colorScheme="gray"
            leftIcon={<Upload size={14} />}
            onClick={() => sampleInputRef.current?.click()}
          >
            上传样本 PDF
          </Button>
        </HStack>

        <HStack spacing={2}>
          <Button
            size="sm"
            variant="outline"
            colorScheme="red"
            leftIcon={<Trash2 size={14} />}
            isDisabled={!selectedId || selectedId === '__new__'}
            onClick={onDeleteOpen}
          >
            删除模板
          </Button>
          <Button size="sm" leftIcon={<Save size={14} />} isLoading={saving} onClick={handleSaveTemplate}>
            保存模板配置
          </Button>
        </HStack>
      </Flex>

      <Grid templateColumns={{ base: '1fr', lg: '1.25fr 1fr' }} gap={5} alignItems="start">
        <PdfViewerCanvas
          source={pdfSource}
          filename={name ? `${name} · 样本标注画布` : '样本标注画布'}
          drawable
          boxes={fields.map((f) => ({
            id: f.id,
            label: f.label,
            page_number: f.page_number,
            x: f.x,
            y: f.y,
            width: f.width,
            height: f.height,
          }))}
          activeBoxId={activeFieldId}
          onBoxClick={(id) => setActiveFieldId(id)}
          onDrawBox={handleDrawBox}
          onDocLoaded={(doc) => setLoadedDoc(doc)}
        />

        <Card>
          <CardHeader borderBottomWidth="1px" pb={3}>
            <VStack align="stretch" spacing={2.5}>
              <Flex justify="space-between" align="center">
                <Text fontWeight="700" fontSize="sm">
                  模板信息与提取字段
                </Text>
                <Badge colorScheme="green">{fields.length} 个区域</Badge>
              </Flex>
              <Input
                size="sm"
                placeholder="模板名称"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Input
                size="sm"
                placeholder="模板描述（可选）"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </VStack>
          </CardHeader>
          <CardBody>
            {fields.length === 0 ? (
              <Text fontSize="xs" color="gray.500" textAlign="center" py={8}>
                在左侧 PDF 画布上按住鼠标拖拽，即可添加提取区域框
              </Text>
            ) : (
              <VStack spacing={3} align="stretch">
                {fields.map((f, idx) => {
                  const isActive = activeFieldId === f.id;
                  return (
                    <Box
                      key={f.id}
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
                      onClick={() => setActiveFieldId(f.id)}
                    >
                      <Flex gap={2} mb={2} align="center">
                        <Input
                          size="xs"
                          bg="white"
                          _dark={{ bg: 'gray.800' }}
                          fontWeight="600"
                          value={f.label}
                          onChange={(e) => {
                            const next = [...fields];
                            next[idx] = { ...next[idx], label: e.target.value };
                            setFields(next);
                          }}
                        />
                        <ChakraSelect
                          size="xs"
                          w="92px"
                          minW="92px"
                          value={f.data_type}
                          onChange={(val) => {
                            const next = [...fields];
                            next[idx] = { ...next[idx], data_type: val as DataType };
                            setFields(next);
                          }}
                          options={[
                            { value: 'text', label: '文本' },
                            { value: 'currency', label: '金额' },
                            { value: 'number', label: '数值' },
                            { value: 'date', label: '日期' },
                          ]}
                        />
                        <IconButton
                          aria-label="删除字段"
                          icon={<Trash2 size={13} />}
                          size="xs"
                          variant="ghost"
                          colorScheme="red"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFields((prev) => prev.filter((item) => item.id !== f.id));
                          }}
                        />
                      </Flex>

                      <Flex justify="space-between" align="center" fontSize="11px" color="gray.500">
                        <Text fontFamily="mono">
                          P{f.page_number} · x:{f.x}% y:{f.y}% w:{f.width}% h:{f.height}%
                        </Text>
                        <Text noOfLines={1} maxW="180px" color="gray.700" fontWeight="600">
                          试提取：{previews[f.id] || '—'}
                        </Text>
                      </Flex>
                    </Box>
                  );
                })}
              </VStack>
            )}
          </CardBody>
        </Card>
      </Grid>

      <AlertDialog
        isOpen={isDeleteOpen}
        leastDestructiveRef={cancelDeleteRef}
        onClose={onDeleteClose}
        isCentered
      >
        <AlertDialogOverlay>
          <AlertDialogContent>
            <AlertDialogHeader fontSize="md" fontWeight="700">
              确认删除模板「{name}」？
            </AlertDialogHeader>
            <AlertDialogBody fontSize="sm" color="gray.600">
              删除该模板后，其定义的提取区域以及关联的提取数据记录也将一并移除，且无法恢复（已上传的原始 PDF 文件仍保留在文件库中）。
            </AlertDialogBody>
            <AlertDialogFooter gap={2}>
              <Button ref={cancelDeleteRef} size="sm" variant="outline" colorScheme="gray" onClick={onDeleteClose}>
                取消
              </Button>
              <Button size="sm" colorScheme="red" isLoading={deleting} onClick={handleDeleteTemplate}>
                确认删除
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogOverlay>
      </AlertDialog>
    </Box>
  );
};
