import React, { useEffect, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Card,
  CardBody,
  CardHeader,
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerHeader,
  DrawerOverlay,
  Flex,
  Grid,
  HStack,
  Input,
  Text,
  VStack,
  useToast,
} from '@chakra-ui/react';
import { Check, ExternalLink } from 'lucide-react';
import { api } from '../api/client';
import type { ExtractedRecord, RecordFieldValue } from '../types';
import { PdfViewerCanvas } from './PdfViewerCanvas';
import { formatBytes } from '../utils/pdf';

interface TraceDrawerProps {
  record: ExtractedRecord | null;
  onClose: () => void;
  onUpdated: () => void;
}

export const TraceDrawer: React.FC<TraceDrawerProps> = ({
  record,
  onClose,
  onUpdated,
}) => {
  const toast = useToast();
  const [values, setValues] = useState<RecordFieldValue[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (record) {
      setValues(record.values.map((v) => ({ ...v })));
      setActiveKey(record.values[0]?.field_key ?? null);
    }
  }, [record]);

  if (!record) return null;

  const pdfUrl = api.getFileContentUrl(record.pdf_file_id);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateRecord(record.id, {
        review_status: 'confirmed',
        values,
      });
      toast({
        title: '保存成功',
        description: '数据已更新并标记为「已确认」',
        status: 'success',
        duration: 2500,
      });
      onUpdated();
      onClose();
    } catch (err: any) {
      toast({
        title: '保存失败',
        description: err?.message,
        status: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer isOpen={!!record} placement="right" onClose={onClose} size="xl">
      <DrawerOverlay bg="blackAlpha.500" backdropFilter="blur(2px)" />
      <DrawerContent maxW="1080px">
        <DrawerHeader borderBottomWidth="1px" py={4} pr={12}>
          <Flex justify="space-between" align="center" gap={4} flexWrap="wrap">
            <Box>
              <HStack spacing={2}>
                <Text fontSize="md" fontWeight="700">
                  原件溯源与数据编辑
                </Text>
                <Badge colorScheme={record.review_status === 'confirmed' ? 'green' : 'orange'}>
                  {record.review_status === 'confirmed' ? '已确认' : '待校对'}
                </Badge>
              </HStack>
              <Text fontSize="xs" color="gray.500" mt={0.5}>
                {record.pdf_filename} ({formatBytes(record.pdf_file_size)}) · 模板：{record.template_name}
              </Text>
            </Box>
            <HStack spacing={2}>
              <Button
                as="a"
                href={pdfUrl}
                target="_blank"
                size="sm"
                variant="outline"
                colorScheme="gray"
                leftIcon={<ExternalLink size={14} />}
              >
                新窗口打开 PDF
              </Button>
              <Button
                size="sm"
                leftIcon={<Check size={14} />}
                isLoading={saving}
                onClick={handleSave}
              >
                保存并标记已确认
              </Button>
            </HStack>
          </Flex>
        </DrawerHeader>
        <DrawerCloseButton top={4} />

        <DrawerBody bg="gray.50" _dark={{ bg: 'gray.900' }} p={5}>
          <Grid templateColumns={{ base: '1fr', lg: '1.25fr 1fr' }} gap={5} alignItems="start">
            <PdfViewerCanvas
              source={pdfUrl}
              filename={record.pdf_filename}
              boxes={values.map((v) => ({
                id: v.field_key,
                label: v.label,
                page_number: v.page_number,
                x: v.x,
                y: v.y,
                width: v.width,
                height: v.height,
              }))}
              activeBoxId={activeKey}
              onBoxClick={(id) => setActiveKey(id)}
            />

            <Card>
              <CardHeader pb={3} borderBottomWidth="1px">
                <Text fontWeight="700" fontSize="sm">
                  关联提取字段（点击可定位左侧 PDF 区域）
                </Text>
              </CardHeader>
              <CardBody>
                <VStack spacing={3} align="stretch">
                  {values.map((v, idx) => {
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
                        transition="all 0.12s"
                        onClick={() => setActiveKey(v.field_key)}
                      >
                        <Flex justify="space-between" align="center" mb={1.5}>
                          <Text fontSize="xs" fontWeight="700" color="gray.700">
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
                          value={v.value}
                          onFocus={() => setActiveKey(v.field_key)}
                          onChange={(e) => {
                            const next = [...values];
                            next[idx] = { ...next[idx], value: e.target.value };
                            setValues(next);
                          }}
                        />
                      </Box>
                    );
                  })}
                </VStack>
              </CardBody>
            </Card>
          </Grid>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
};
