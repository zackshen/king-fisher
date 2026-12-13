import React, { useEffect, useState } from 'react';
import {
  Alert,
  AlertDescription,
  AlertIcon,
  Badge,
  Box,
  Button,
  Card,
  CardBody,
  CardHeader,
  Flex,
  FormControl,
  FormHelperText,
  FormLabel,
  Grid,
  HStack,
  Input,
  Spinner,
  Switch,
  Table,
  TableContainer,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  VStack,
  useToast,
} from '@chakra-ui/react';
import {
  CheckCircle2,
  Eye,
  FolderOpen,
  FolderSearch,
  Play,
  Save,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../api/client';
import { ChakraSelect } from '../components/ChakraSelect';
import type { ExtractedRecord, MonitorConfig, MonitorLog, Template } from '../types';

interface MonitorPageProps {
  templates: Template[];
  refreshKey: number;
  onConfigChanged: (cfg: MonitorConfig) => void;
  onSelectRecord: (rec: ExtractedRecord) => void;
  onNavigate: (view: string) => void;
}

export const MonitorPage: React.FC<MonitorPageProps> = ({
  templates,
  refreshKey,
  onConfigChanged,
  onSelectRecord,
  onNavigate,
}) => {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [pickingDir, setPickingDir] = useState(false);

  const [enabled, setEnabled] = useState(false);
  const [watchDir, setWatchDir] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [pollInterval, setPollInterval] = useState('3');
  const [configMeta, setConfigMeta] = useState<MonitorConfig | null>(null);
  const [logs, setLogs] = useState<MonitorLog[]>([]);
  const [records, setRecords] = useState<ExtractedRecord[]>([]);

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [cfg, logList, recList] = await Promise.all([
        api.getMonitorConfig(),
        api.listMonitorLogs(),
        api.listRecords(),
      ]);
      setConfigMeta(cfg);
      setLogs(logList);
      setRecords(recList);
      if (!silent) {
        setEnabled(cfg.enabled);
        setWatchDir(cfg.watch_dir);
        setTemplateId(cfg.template_id || templates[0]?.id || '');
        setPollInterval(String(cfg.poll_interval_secs || 3));
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  useEffect(() => {
    loadData(true);
  }, [refreshKey]);

  // Auto-refresh logs every 3s while viewing Monitor page
  useEffect(() => {
    const timer = setInterval(() => {
      loadData(true);
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  const handlePickDirectory = async () => {
    setPickingDir(true);
    try {
      const res = await api.pickMonitorDirectory();
      if (!res.cancelled && res.path) {
        setWatchDir(res.path);
        toast({
          title: '已选择监控目录',
          description: res.path,
          status: 'success',
          duration: 2000,
        });
      }
    } catch (err: any) {
      toast({
        title: '无法打开目录选择器',
        description: err?.message || '请手动输入目录路径',
        status: 'error',
      });
    } finally {
      setPickingDir(false);
    }
  };

  const handleToggleEnabled = async (nextEnabled: boolean) => {
    if (nextEnabled && !watchDir.trim()) {
      toast({ title: '请先选择或填写监控目录路径', status: 'warning' });
      return;
    }
    if (nextEnabled && !templateId) {
      toast({ title: '请先选择默认处理模板', status: 'warning' });
      return;
    }
    setEnabled(nextEnabled);
    try {
      const updated = await api.updateMonitorConfig({
        enabled: nextEnabled,
        watch_dir: watchDir.trim(),
        template_id: templateId || null,
        poll_interval_secs: Number(pollInterval) || 3,
      });
      setConfigMeta(updated);
      onConfigChanged(updated);
      toast({
        title: nextEnabled ? '已开启自动目录监控' : '已关闭自动目录监控',
        status: 'info',
        duration: 2000,
      });
    } catch (err: any) {
      setEnabled(!nextEnabled);
      toast({ title: '切换状态失败', description: err?.message, status: 'error' });
    }
  };

  const handleSave = async () => {
    if (enabled && !watchDir.trim()) {
      toast({ title: '请填写需要监控的本地目录路径', status: 'warning' });
      return;
    }
    if (enabled && !templateId) {
      toast({ title: '请选择默认处理模板', status: 'warning' });
      return;
    }
    setSaving(true);
    try {
      const updated = await api.updateMonitorConfig({
        enabled,
        watch_dir: watchDir.trim(),
        template_id: templateId || null,
        poll_interval_secs: Number(pollInterval) || 3,
      });
      setConfigMeta(updated);
      onConfigChanged(updated);
      toast({
        title: updated.enabled ? '目录监控已保存并开启' : '目录监控配置已保存',
        description:
          updated.enabled && !updated.dir_exists
            ? '注意：当前填写的目录路径不存在，请检查路径是否正确'
            : undefined,
        status: updated.enabled && !updated.dir_exists ? 'warning' : 'success',
      });
    } catch (err: any) {
      toast({ title: '保存失败', description: err?.message, status: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleManualScan = async () => {
    setScanning(true);
    try {
      // Save latest form values first so scan uses current path & template
      const updated = await api.updateMonitorConfig({
        enabled,
        watch_dir: watchDir.trim(),
        template_id: templateId || null,
        poll_interval_secs: Number(pollInterval) || 3,
      });
      setConfigMeta(updated);
      onConfigChanged(updated);

      const summary = await api.triggerMonitorScan();
      if (summary.error) {
        toast({ title: '扫描失败', description: summary.error, status: 'error' });
      } else if (summary.ingested_new > 0) {
        toast({
          title: `发现 ${summary.ingested_new} 份新 PDF`,
          description: `共扫描 ${summary.scanned_files} 份，跳过重复 ${summary.skipped_duplicates} 份，正在自动提取入库...`,
          status: 'success',
        });
      } else {
        toast({
          title: '扫描完成，未发现新的 PDF',
          description: `共扫描 ${summary.scanned_files} 份，已去重跳过 ${summary.skipped_duplicates} 份`,
          status: 'info',
        });
      }
      loadData(true);
    } catch (err: any) {
      toast({ title: '扫描失败', description: err?.message, status: 'error' });
    } finally {
      setScanning(false);
    }
  };

  const handleClearLogs = async () => {
    await api.clearMonitorLogs();
    setLogs([]);
    toast({ title: '已清空监控日志', status: 'info', duration: 1800 });
  };

  if (loading) {
    return (
      <Flex justify="center" align="center" minH="320px">
        <Spinner size="lg" color="blue.500" />
      </Flex>
    );
  }

  return (
    <Box>
      {templates.length === 0 && (
        <Alert status="warning" borderRadius="xl" mb={4}>
          <AlertIcon />
          <AlertDescription fontSize="sm">
            当前尚未创建任何提取模板，目录监控需要绑定默认模板才能自动提取数据。
            <Button
              size="xs"
              ml={3}
              onClick={() => onNavigate('templates')}
            >
              前往创建模板
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Grid templateColumns={{ base: '1fr', lg: '1fr 1.35fr' }} gap={5} alignItems="start">
        {/* Left: Monitor Configuration Card */}
        <Card>
          <CardHeader borderBottomWidth="1px" pb={3.5}>
            <Flex justify="space-between" align="center">
              <HStack spacing={2}>
                <FolderSearch size={17} />
                <Text fontWeight="700" fontSize="sm">
                  目录监控配置
                </Text>
              </HStack>
              <Badge
                colorScheme={configMeta?.enabled ? 'green' : 'gray'}
                variant="subtle"
                px={2.5}
                py={0.5}
                borderRadius="full"
              >
                {configMeta?.enabled ? '监控运行中' : '已停用'}
              </Badge>
            </Flex>
          </CardHeader>

          <CardBody>
            <VStack spacing={4} align="stretch">
              <Flex
                justify="space-between"
                align="center"
                p={3.5}
                borderRadius="lg"
                borderWidth="1px"
                borderColor="gray.200"
                bg="gray.50"
                _dark={{ borderColor: 'gray.700', bg: 'gray.900' }}
              >
                <Box>
                  <Text fontSize="sm" fontWeight="600">
                    启用自动目录监控
                  </Text>
                  <Text fontSize="xs" color="gray.500">
                    开启后，后台将定时递归扫描目录及所有子目录中的新 PDF 并自动去重提取入库
                  </Text>
                </Box>
                <Switch
                  colorScheme="blue"
                  size="md"
                  isChecked={enabled}
                  onChange={(e) => handleToggleEnabled(e.target.checked)}
                />
              </Flex>

              <FormControl>
                <FormLabel fontSize="xs" fontWeight="700" mb={1.5}>
                  监控目录路径（本机绝对路径）
                </FormLabel>
                <HStack spacing={2}>
                  <Input
                    size="sm"
                    bg="white"
                    _dark={{ bg: 'gray.800' }}
                    placeholder="点击右侧按钮选择目录，或手动输入路径..."
                    value={watchDir}
                    onChange={(e) => setWatchDir(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    colorScheme="gray"
                    flexShrink={0}
                    leftIcon={<FolderOpen size={14} />}
                    isLoading={pickingDir}
                    onClick={handlePickDirectory}
                  >
                    选择目录
                  </Button>
                </HStack>
                <FormHelperText fontSize="xs">
                  {configMeta?.watch_dir ? (
                    configMeta.dir_exists ? (
                      <HStack spacing={1} color="green.500" mt={1}>
                        <CheckCircle2 size={13} />
                        <Text>当前已配置目录存在且可读</Text>
                      </HStack>
                    ) : (
                      <HStack spacing={1} color="orange.500" mt={1}>
                        <AlertTriangle size={13} />
                        <Text>目录不存在，请先创建目录或核对路径</Text>
                      </HStack>
                    )
                  ) : (
                    '实验仪器导出或人工放入该目录的新 PDF 文件都会被自动捕获'
                  )}
                </FormHelperText>
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" fontWeight="700" mb={1.5}>
                  默认处理模板
                </FormLabel>
                <ChakraSelect
                  size="sm"
                  w="100%"
                  value={templateId}
                  onChange={setTemplateId}
                  placeholder="选择默认提取模板"
                  options={templates.map((t) => ({
                    value: t.id,
                    label: `${t.name} (${t.fields.length} 字段)`,
                  }))}
                />
                <FormHelperText fontSize="xs">
                  监控目录中新发现的 PDF 将默认按此模板定义的坐标自动提取字段
                </FormHelperText>
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" fontWeight="700" mb={1.5}>
                  目录扫描间隔
                </FormLabel>
                <ChakraSelect
                  size="sm"
                  w="100%"
                  value={pollInterval}
                  onChange={setPollInterval}
                  options={[
                    { value: '2', label: '每 2 秒扫描一次' },
                    { value: '3', label: '每 3 秒扫描一次（推荐）' },
                    { value: '5', label: '每 5 秒扫描一次' },
                    { value: '10', label: '每 10 秒扫描一次' },
                    { value: '30', label: '每 30 秒扫描一次' },
                    { value: '60', label: '每 1 分钟扫描一次' },
                    { value: '300', label: '每 5 分钟扫描一次' },
                    { value: '900', label: '每 15 分钟扫描一次' },
                    { value: '3600', label: '每 1 小时扫描一次' },
                    { value: '21600', label: '每 6 小时扫描一次' },
                    { value: '43200', label: '每 12 小时扫描一次' },
                    { value: '86400', label: '每 1 天扫描一次' },
                  ]}
                />
              </FormControl>

              {configMeta?.last_scan_at && (
                <Text fontSize="xs" color="gray.500">
                  最近扫描时间：{configMeta.last_scan_at.slice(0, 19).replace('T', ' ')}
                </Text>
              )}

              <Flex justify="flex-end" gap={2} pt={2}>
                <Button
                  size="sm"
                  variant="outline"
                  colorScheme="gray"
                  leftIcon={<Play size={14} />}
                  isLoading={scanning}
                  onClick={handleManualScan}
                >
                  立即扫描一次
                </Button>
                <Button
                  size="sm"
                  leftIcon={<Save size={14} />}
                  isLoading={saving}
                  onClick={handleSave}
                >
                  保存配置
                </Button>
              </Flex>
            </VStack>
          </CardBody>
        </Card>

        {/* Right: Real-time Monitor Activity Logs */}
        <Card>
          <CardHeader borderBottomWidth="1px" py={3.5}>
            <Flex justify="space-between" align="center">
              <Box>
                <Text fontWeight="700" fontSize="sm">
                  自动处理日志
                </Text>
                <Text fontSize="xs" color="gray.500">
                  实时记录监控目录捕获的新 PDF 与自动提取入库状态
                </Text>
              </Box>
              {logs.length > 0 && (
                <Button
                  size="xs"
                  variant="ghost"
                  colorScheme="gray"
                  leftIcon={<Trash2 size={13} />}
                  onClick={handleClearLogs}
                >
                  清空日志
                </Button>
              )}
            </Flex>
          </CardHeader>

          <TableContainer>
            <Table size="sm">
              <Thead bg="gray.50" _dark={{ bg: 'gray.900' }}>
                <Tr>
                  <Th>PDF 文件</Th>
                  <Th>状态</Th>
                  <Th>处理说明</Th>
                  <Th>时间</Th>
                  <Th isNumeric>操作</Th>
                </Tr>
              </Thead>
              <Tbody>
                {logs.length === 0 ? (
                  <Tr>
                    <Td colSpan={5} textAlign="center" py={12} color="gray.500" fontSize="xs">
                      暂无监控处理记录。配置目录并放入新的 PDF 文件后，系统将自动提取并显示在这里。
                    </Td>
                  </Tr>
                ) : (
                  logs.map((log) => {
                    const linkedRec = log.record_id
                      ? records.find((r) => r.id === log.record_id)
                      : undefined;
                    return (
                      <Tr key={log.id} _hover={{ bg: 'gray.50', _dark: { bg: 'gray.700' } }}>
                        <Td fontWeight="600" maxW="170px" isTruncated>
                          {log.filename}
                        </Td>
                        <Td>
                          <Badge
                            colorScheme={
                              log.status === 'completed'
                                ? 'green'
                                : log.status === 'pending_extract'
                                ? 'blue'
                                : log.status === 'error'
                                ? 'red'
                                : 'orange'
                            }
                          >
                            {log.status === 'completed'
                              ? '已自动入库'
                              : log.status === 'pending_extract'
                              ? '提取中...'
                              : log.status === 'error'
                              ? '失败'
                              : '已跳过'}
                          </Badge>
                        </Td>
                        <Td fontSize="xs" color="gray.500" maxW="200px" isTruncated>
                          {log.message}
                        </Td>
                        <Td fontFamily="mono" fontSize="xs" color="gray.500" whiteSpace="nowrap">
                          {log.created_at.slice(5, 19).replace('T', ' ')}
                        </Td>
                        <Td isNumeric>
                          {linkedRec ? (
                            <Button
                              size="xs"
                              variant="outline"
                              colorScheme="gray"
                              leftIcon={<Eye size={12} />}
                              onClick={() => onSelectRecord(linkedRec)}
                            >
                              溯源
                            </Button>
                          ) : (
                            <Text fontSize="xs" color="gray.400">
                              —
                            </Text>
                          )}
                        </Td>
                      </Tr>
                    );
                  })
                )}
              </Tbody>
            </Table>
          </TableContainer>
        </Card>
      </Grid>
    </Box>
  );
};
