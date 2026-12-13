import React, { useEffect, useRef, useState } from 'react';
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
  Heading,
  Input,
  Text,
  VStack,
  useToast,
} from '@chakra-ui/react';
import { ArrowRight, Check, RefreshCw, ScanLine, Upload } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { api } from '../api/client';
import { ChakraSelect } from '../components/ChakraSelect';
import { PdfViewerCanvas } from '../components/PdfViewerCanvas';
import type { RecordFieldValue, Template } from '../types';
import { extractFieldsFromPdf } from '../utils/pdf';

interface UploadExtractPageProps {
  templates: Template[];
  onSaved: () => void;
  onNavigate: (view: string) => void;
}

export const UploadExtractPage: React.FC<UploadExtractPageProps> = ({
  templates,
  onSaved,
  onNavigate,
}) => {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [loadedDoc, setLoadedDoc] = useState<PDFDocumentProxy | null>(null);
  const [extractedValues, setExtractedValues] = useState<RecordFieldValue[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!selectedTemplateId && templates.length > 0) {
      setSelectedTemplateId(templates[0].id);
    }
  }, [templates, selectedTemplateId]);

  const currentTemplate = templates.find((t) => t.id === selectedTemplateId) || null;

  const runExtraction = async (doc: PDFDocumentProxy, tpl: Template) => {
    setExtracting(true);
    try {
      const vals = await extractFieldsFromPdf(doc, tpl.fields);
      setExtractedValues(vals);
      setActiveKey(vals[0]?.field_key ?? null);
    } catch (err: any) {
      toast({ title: '提取失败', description: err?.message, status: 'error' });
    } finally {
      setExtracting(false);
    }
  };

  useEffect(() => {
    if (loadedDoc && currentTemplate) {
      runExtraction(loadedDoc, currentTemplate);
    }
  }, [loadedDoc, selectedTemplateId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast({ title: '请上传 PDF 格式文件', status: 'warning' });
      return;
    }
    const buf = await file.arrayBuffer();
    setSelectedFile(file);
    setPdfBuffer(buf);
    toast({ title: `已载入 ${file.name}，正在按模板坐标提取...`, status: 'info', duration: 2000 });
  };

  const handleSave = async () => {
    if (!selectedFile || !currentTemplate || !loadedDoc) {
      toast({ title: '请先上传 PDF 文件并选择提取模板', status: 'warning' });
      return;
    }
    setSaving(true);
    try {
      const uploaded = await api.uploadFile(selectedFile, loadedDoc.numPages, currentTemplate.id);
      await api.createRecord({
        pdf_file_id: uploaded.id,
        template_id: currentTemplate.id,
        review_status: 'confirmed',
        values: extractedValues,
      });
      toast({
        title: '保存成功',
        description: `已保存提取数据并关联原件 ${selectedFile.name}`,
        status: 'success',
      });
      setSelectedFile(null);
      setPdfBuffer(null);
      setLoadedDoc(null);
      setExtractedValues([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      onSaved();
    } catch (err: any) {
      toast({ title: '保存失败', description: err?.message, status: 'error' });
    } finally {
      setSaving(false);
    }
  };

  // Fallback preview: show current template's sample PDF when user hasn't uploaded yet
  const previewSource =
    pdfBuffer ?? (currentTemplate?.sample_file_id ? api.getFileContentUrl(currentTemplate.sample_file_id) : null);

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

  return (
    <Box>
      <Card mb={5} borderStyle="dashed" borderWidth="2px" borderColor="blue.200" bg="blue.50" _dark={{ bg: 'gray.800', borderColor: 'blue.700' }}>
        <CardBody py={4}>
          <Flex justify="space-between" align="center" gap={4} flexWrap="wrap">
            <Box>
              <Text fontWeight="700" fontSize="sm" color="blue.900" _dark={{ color: 'blue.200' }}>
                上传 PDF 并按指定坐标区域自动提取
              </Text>
              <Text fontSize="xs" color="blue.700" _dark={{ color: 'gray.400' }} mt={0.5}>
                支持任意电子 PDF 文件：选择提取模板后上传，系统将在左图右表工作台自动定位并提取对应区域文本。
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
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
              <Button
                size="sm"
                leftIcon={<Upload size={14} />}
                onClick={() => fileInputRef.current?.click()}
              >
                选择本地 PDF 上传
              </Button>
            </HStack>
          </Flex>
        </CardBody>
      </Card>

      <Grid templateColumns={{ base: '1fr', lg: '1.25fr 1fr' }} gap={5} alignItems="start">
        <PdfViewerCanvas
          source={previewSource}
          filename={
            selectedFile
              ? selectedFile.name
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
          onDocLoaded={(doc) => setLoadedDoc(doc)}
        />

        <Card>
          <CardHeader borderBottomWidth="1px" pb={3}>
            <Flex justify="space-between" align="center">
              <Box>
                <Text fontWeight="700" fontSize="sm">
                  提取结果校对
                </Text>
                <Text fontSize="xs" color="gray.500">
                  {selectedFile
                    ? '可人工修正提取值，点击字段联动高亮左侧 PDF'
                    : '当前展示样本 PDF 试提取结果，上传本地 PDF 后可保存入库'}
                </Text>
              </Box>
              <Badge colorScheme={selectedFile ? 'orange' : 'gray'}>
                {selectedFile ? '待保存' : '样本预览'}
              </Badge>
            </Flex>
          </CardHeader>
          <CardBody>
            <VStack spacing={3} align="stretch">
              {extractedValues.map((v, idx) => {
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
                      onFocus={() => setActiveKey(v.field_key)}
                      onChange={(e) => {
                        const next = [...extractedValues];
                        next[idx] = { ...next[idx], value: e.target.value };
                        setExtractedValues(next);
                      }}
                    />
                  </Box>
                );
              })}
            </VStack>

            <Flex justify="flex-end" gap={2} mt={5}>
              <Button
                size="sm"
                variant="outline"
                colorScheme="gray"
                leftIcon={<RefreshCw size={14} />}
                isLoading={extracting}
                isDisabled={!loadedDoc || !currentTemplate}
                onClick={() => loadedDoc && currentTemplate && runExtraction(loadedDoc, currentTemplate)}
              >
                重新提取
              </Button>
              <Button
                size="sm"
                leftIcon={<Check size={14} />}
                isLoading={saving}
                isDisabled={!selectedFile}
                onClick={handleSave}
              >
                保存数据并关联 PDF
              </Button>
            </Flex>
          </CardBody>
        </Card>
      </Grid>
    </Box>
  );
};
