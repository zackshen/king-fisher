import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Flex,
  HStack,
  Text,
  Tooltip,
  VStack,
  useColorMode,
  useColorModeValue,
  useToast,
} from '@chakra-ui/react';
import {
  Database,
  FileText,
  FolderSearch,
  LayoutDashboard,
  Monitor,
  Moon,
  Plus,
  ScanLine,
  Sun,
  Upload,
} from 'lucide-react';
import { api } from './api/client';
import { KingfisherLogo } from './components/KingfisherLogo';
import { NotificationCenter } from './components/NotificationCenter';
import { TraceDrawer } from './components/TraceDrawer';
import { DashboardPage } from './pages/DashboardPage';
import { FilesPage } from './pages/FilesPage';
import { MonitorPage } from './pages/MonitorPage';
import { RecordsPage } from './pages/RecordsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { UploadExtractPage } from './pages/UploadExtractPage';
import type { ExtractedRecord, MonitorConfig, NotificationItem, Template } from './types';
import { extractFieldsFromPdf, loadPdfDocument } from './utils/pdf';

type ViewId = 'dashboard' | 'upload' | 'templates' | 'monitor' | 'records' | 'files';
type ThemePreference = 'system' | 'light' | 'dark';

const HEADER_HEIGHT = '64px';
const THEME_PREF_KEY = 'kf-theme-preference';
const VALID_VIEWS: ViewId[] = ['dashboard', 'upload', 'templates', 'monitor', 'records', 'files'];

function getViewFromLocation(): ViewId {
  const seg = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0] as ViewId;
  if (VALID_VIEWS.includes(seg)) return seg;
  return 'dashboard';
}

const VIEW_META: Record<ViewId, { title: string; desc: string }> = {
  dashboard: {
    title: 'Dashboard 数据看板',
    desc: '实时汇总已提取的结构化数据与 PDF 处理进度',
  },
  upload: {
    title: '上传与提取工作台',
    desc: '上传 PDF 按模板指定坐标提取数据，左图右表校对并关联保存',
  },
  templates: {
    title: '模板区域标注',
    desc: '在样本 PDF 上可视化框选提取坐标区域，支持复用至同类文档',
  },
  monitor: {
    title: '目录自动监控',
    desc: '监控本地目录新增 PDF，按默认模板自动去重提取并录入系统',
  },
  records: {
    title: '结构化数据管理',
    desc: '检索、编辑、导出已提取数据，一键打开关联原始 PDF 溯源',
  },
  files: {
    title: 'PDF 文件库',
    desc: '集中归档上传的原始 PDF 文件，支持与提取记录双向跳转',
  },
};

export default function App() {
  const toast = useToast();
  const [activeView, setActiveViewState] = useState<ViewId>(getViewFromLocation);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [recordCount, setRecordCount] = useState(0);
  const [fileCount, setFileCount] = useState(0);
  const [monitorEnabled, setMonitorEnabled] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedRecord, setSelectedRecord] = useState<ExtractedRecord | null>(null);

  const templatesRef = useRef<Template[]>([]);
  templatesRef.current = templates;
  const processingPdfIdsRef = useRef<Set<string>>(new Set());

  const setActiveView = useCallback((view: ViewId) => {
    setActiveViewState(view);
    const targetPath = `/${view}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ view }, '', targetPath);
    }
  }, []);

  useEffect(() => {
    if (window.location.pathname === '/' || window.location.pathname === '') {
      window.history.replaceState({ view: activeView }, '', `/${activeView}`);
    }
    const onPopState = () => {
      setActiveViewState(getViewFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const { setColorMode } = useColorMode();
  const [themePref, setThemePref] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem(THEME_PREF_KEY);
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
  });

  useEffect(() => {
    localStorage.setItem(THEME_PREF_KEY, themePref);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      if (themePref === 'system') {
        setColorMode(mq.matches ? 'dark' : 'light');
      } else {
        setColorMode(themePref);
      }
    };
    apply();
    if (themePref === 'system') {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [themePref, setColorMode]);

  const appBg = useColorModeValue('gray.50', 'gray.900');
  const surfaceBg = useColorModeValue('white', 'gray.800');
  const borderCol = useColorModeValue('gray.200', 'gray.700');
  const headingCol = useColorModeValue('gray.800', 'gray.100');
  const mutedCol = useColorModeValue('gray.500', 'gray.400');
  const navActiveBg = useColorModeValue('blue.50', 'blue.900');
  const navActiveCol = useColorModeValue('blue.600', 'blue.200');
  const navIdleCol = useColorModeValue('gray.600', 'gray.300');
  const navHoverBg = useColorModeValue('gray.100', 'gray.700');
  const switcherBg = useColorModeValue('gray.100', 'gray.900');
  const switcherActiveBg = useColorModeValue('white', 'gray.700');

  const refreshAll = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const resp = await api.listNotifications();
      setNotifications(resp.items);
      setUnreadCount(resp.unread_count);
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    Promise.all([
      api.listTemplates(),
      api.listRecords(),
      api.listFiles(),
      api.getMonitorConfig(),
      api.listNotifications(),
    ])
      .then(([tpls, recs, files, mCfg, ntf]) => {
        setTemplates(tpls);
        setRecordCount(recs.length);
        setFileCount(files.length);
        setMonitorEnabled(mCfg.enabled);
        setNotifications(ntf.items);
        setUnreadCount(ntf.unread_count);
      })
      .catch(() => {
        // Backend starting up
      });
  }, [refreshKey]);

  const handleClickNotification = async (item: NotificationItem) => {
    if (!item.is_read) {
      await api.markNotificationRead(item.id).catch(() => {});
      fetchNotifications();
    }
    if (item.record_id) {
      try {
        const recs = await api.listRecords();
        const found = recs.find((r) => r.id === item.record_id);
        if (found) {
          setSelectedRecord(found);
          return;
        }
      } catch {
        // Fallback to monitor view
      }
    }
    setActiveView('monitor');
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead().catch(() => {});
    fetchNotifications();
  };

  const handleClearNotifications = async () => {
    await api.clearNotifications().catch(() => {});
    setNotifications([]);
    setUnreadCount(0);
  };

  // Global background worker: automatically extract any PDFs ingested by the Rust folder monitor
  useEffect(() => {
    let cancelled = false;
    const processPending = async () => {
      try {
        await fetchNotifications();
        const pending = await api.listPendingMonitorPdfs();
        if (cancelled || pending.length === 0) return;

        let tpls = templatesRef.current;
        if (tpls.length === 0) {
          tpls = await api.listTemplates();
          if (cancelled) return;
          setTemplates(tpls);
        }

        let completedAny = false;
        for (const pdf of pending) {
          if (processingPdfIdsRef.current.has(pdf.id)) continue;
          const tpl = tpls.find((t) => t.id === pdf.template_id);
          if (!tpl) continue;

          processingPdfIdsRef.current.add(pdf.id);
          try {
            const doc = await loadPdfDocument(api.getFileContentUrl(pdf.id));
            const values = await extractFieldsFromPdf(doc, tpl.fields);
            await api.completeMonitorTask({
              pdf_file_id: pdf.id,
              template_id: tpl.id,
              page_count: doc.numPages,
              values,
            });
            completedAny = true;
            toast({
              title: `目录监控已自动入库：${pdf.filename}`,
              description: `使用模板「${tpl.name}」提取了 ${values.length} 个字段`,
              status: 'success',
              duration: 3500,
            });
          } catch (err) {
            console.error('Auto-extract monitored PDF failed:', pdf.filename, err);
          } finally {
            processingPdfIdsRef.current.delete(pdf.id);
          }
        }

        if (completedAny && !cancelled) {
          refreshAll();
        }
      } catch {
        // Ignore transient poll errors
      }
    };

    processPending();
    const timer = setInterval(processPending, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [refreshAll, fetchNotifications, toast]);

  const navItems: {
    id: ViewId;
    label: string;
    icon: React.ReactNode;
    badge?: number | string;
    badgeScheme?: string;
    section: 'workflow' | 'assets';
  }[] = [
    { id: 'dashboard', label: 'Dashboard 看板', icon: <LayoutDashboard size={16} />, section: 'workflow' },
    { id: 'upload', label: '上传与提取', icon: <Upload size={16} />, section: 'workflow' },
    {
      id: 'templates',
      label: '模板区域标注',
      icon: <ScanLine size={16} />,
      badge: templates.length,
      section: 'workflow',
    },
    {
      id: 'monitor',
      label: '目录自动监控',
      icon: <FolderSearch size={16} />,
      badge: monitorEnabled ? 'ON' : undefined,
      badgeScheme: 'green',
      section: 'workflow',
    },
    {
      id: 'records',
      label: '数据管理',
      icon: <Database size={16} />,
      badge: recordCount,
      section: 'assets',
    },
    {
      id: 'files',
      label: 'PDF 文件库',
      icon: <FileText size={16} />,
      badge: fileCount,
      section: 'assets',
    },
  ];

  const meta = VIEW_META[activeView];

  return (
    <Flex h="100vh" w="100vw" overflow="hidden" bg={appBg}>
      {/* Sidebar */}
      <Flex
        direction="column"
        w="240px"
        flexShrink={0}
        bg={surfaceBg}
        borderRightWidth="1px"
        borderColor={borderCol}
      >
        {/* Sidebar Header: exact 64px height aligned with main topbar */}
        <Flex
          h={HEADER_HEIGHT}
          px={5}
          align="center"
          gap={3}
          borderBottomWidth="1px"
          borderColor={borderCol}
          flexShrink={0}
        >
          <KingfisherLogo size={36} />
          <Box lineHeight="1.2">
            <Text fontWeight="700" fontSize="sm" color={headingCol}>
              King-Fisher
            </Text>
            <Text fontSize="11px" color={mutedCol}>
              实验数据报告管理平台
            </Text>
          </Box>
        </Flex>

        {/* Navigation */}
        <VStack align="stretch" spacing={1} p={3} flex={1} overflowY="auto">
          <Text
            fontSize="11px"
            fontWeight="700"
            color={mutedCol}
            textTransform="uppercase"
            px={3}
            pt={2}
            pb={1}
          >
            核心工作流
          </Text>
          {navItems
            .filter((i) => i.section === 'workflow')
            .map((item) => {
              const isActive = activeView === item.id;
              return (
                <Flex
                  key={item.id}
                  align="center"
                  gap={3}
                  px={3}
                  py={2.5}
                  borderRadius="lg"
                  cursor="pointer"
                  fontSize="sm"
                  fontWeight={isActive ? '600' : '500'}
                  bg={isActive ? navActiveBg : 'transparent'}
                  color={isActive ? navActiveCol : navIdleCol}
                  _hover={{ bg: isActive ? navActiveBg : navHoverBg, color: isActive ? navActiveCol : headingCol }}
                  transition="all 0.12s"
                  onClick={() => setActiveView(item.id)}
                >
                  {item.icon}
                  <Text flex={1}>{item.label}</Text>
                  {item.badge !== undefined && (
                    <Badge
                      colorScheme={item.badgeScheme || (isActive ? 'blue' : 'gray')}
                      borderRadius="full"
                      px={2}
                      fontSize="11px"
                    >
                      {item.badge}
                    </Badge>
                  )}
                </Flex>
              );
            })}

          <Text
            fontSize="11px"
            fontWeight="700"
            color={mutedCol}
            textTransform="uppercase"
            px={3}
            pt={4}
            pb={1}
          >
            数据与资产
          </Text>
          {navItems
            .filter((i) => i.section === 'assets')
            .map((item) => {
              const isActive = activeView === item.id;
              return (
                <Flex
                  key={item.id}
                  align="center"
                  gap={3}
                  px={3}
                  py={2.5}
                  borderRadius="lg"
                  cursor="pointer"
                  fontSize="sm"
                  fontWeight={isActive ? '600' : '500'}
                  bg={isActive ? navActiveBg : 'transparent'}
                  color={isActive ? navActiveCol : navIdleCol}
                  _hover={{ bg: isActive ? navActiveBg : navHoverBg, color: isActive ? navActiveCol : headingCol }}
                  transition="all 0.12s"
                  onClick={() => setActiveView(item.id)}
                >
                  {item.icon}
                  <Text flex={1}>{item.label}</Text>
                  {item.badge !== undefined && (
                    <Badge
                      colorScheme={item.badgeScheme || (isActive ? 'blue' : 'gray')}
                      borderRadius="full"
                      px={2}
                      fontSize="11px"
                    >
                      {item.badge}
                    </Badge>
                  )}
                </Flex>
              );
            })}
        </VStack>

        {/* Theme Switcher */}
        <Box p={3} borderTopWidth="1px" borderColor={borderCol}>
          <HStack spacing={1} bg={switcherBg} p={1} borderRadius="lg">
            {(
              [
                { id: 'system', label: '跟随系统', icon: <Monitor size={14} /> },
                { id: 'light', label: '浅色', icon: <Sun size={14} /> },
                { id: 'dark', label: '深色', icon: <Moon size={14} /> },
              ] as { id: ThemePreference; label: string; icon: React.ReactElement }[]
            ).map((opt) => {
              const active = themePref === opt.id;
              return (
                <Tooltip key={opt.id} label={opt.label} openDelay={300}>
                  <Button
                    flex={1}
                    size="xs"
                    h="28px"
                    variant="ghost"
                    colorScheme="gray"
                    bg={active ? switcherActiveBg : 'transparent'}
                    color={active ? headingCol : mutedCol}
                    boxShadow={active ? 'xs' : 'none'}
                    _hover={{ bg: active ? switcherActiveBg : 'transparent', color: headingCol }}
                    leftIcon={opt.icon}
                    fontWeight={active ? '600' : '500'}
                    fontSize="11px"
                    px={1.5}
                    onClick={() => setThemePref(opt.id)}
                  >
                    {opt.id === 'system' ? '系统' : opt.label}
                  </Button>
                </Tooltip>
              );
            })}
          </HStack>
        </Box>
      </Flex>

      {/* Main Column */}
      <Flex direction="column" flex={1} minW={0} overflow="hidden">
        {/* Main Header: exact 64px height aligned with Sidebar Header */}
        <Flex
          h={HEADER_HEIGHT}
          px={6}
          bg={surfaceBg}
          borderBottomWidth="1px"
          borderColor={borderCol}
          align="center"
          justify="space-between"
          flexShrink={0}
        >
          <Box lineHeight="1.25">
            <Text fontSize="md" fontWeight="700" color={headingCol}>
              {meta.title}
            </Text>
            <Text fontSize="xs" color={mutedCol}>
              {meta.desc}
            </Text>
          </Box>

          <HStack spacing={2.5}>
            <NotificationCenter
              items={notifications}
              unreadCount={unreadCount}
              onClickItem={handleClickNotification}
              onMarkAllRead={handleMarkAllRead}
              onClearAll={handleClearNotifications}
            />
            <Button
              size="sm"
              variant="outline"
              colorScheme="gray"
              leftIcon={<ScanLine size={14} />}
              onClick={() => setActiveView('templates')}
            >
              配置模板
            </Button>
            <Button
              size="sm"
              leftIcon={<Plus size={14} />}
              onClick={() => setActiveView('upload')}
            >
              上传 PDF 提取
            </Button>
          </HStack>
        </Flex>

        {/* Scrollable Content */}
        <Box flex={1} overflowY="auto" p={6}>
          <Box maxW="1400px" mx="auto">
            {activeView === 'dashboard' && (
              <DashboardPage
                templates={templates}
                refreshKey={refreshKey}
                onSelectRecord={(rec) => setSelectedRecord(rec)}
                onNavigate={(v) => setActiveView(v as ViewId)}
              />
            )}
            {activeView === 'upload' && (
              <UploadExtractPage
                templates={templates}
                onNavigate={(v) => setActiveView(v as ViewId)}
                onSaved={() => {
                  refreshAll();
                  setActiveView('records');
                }}
              />
            )}
            {activeView === 'templates' && (
              <TemplatesPage templates={templates} onChanged={refreshAll} />
            )}
            {activeView === 'monitor' && (
              <MonitorPage
                templates={templates}
                refreshKey={refreshKey}
                onConfigChanged={(cfg: MonitorConfig) => setMonitorEnabled(cfg.enabled)}
                onSelectRecord={(rec) => setSelectedRecord(rec)}
                onNavigate={(v) => setActiveView(v as ViewId)}
              />
            )}
            {activeView === 'records' && (
              <RecordsPage
                templates={templates}
                refreshKey={refreshKey}
                onSelectRecord={(rec) => setSelectedRecord(rec)}
                onChanged={refreshAll}
                onNavigate={(v) => setActiveView(v as ViewId)}
              />
            )}
            {activeView === 'files' && (
              <FilesPage
                refreshKey={refreshKey}
                onSelectRecord={(rec) => setSelectedRecord(rec)}
                onChanged={refreshAll}
              />
            )}
          </Box>
        </Box>
      </Flex>

      {/* Traceability Drawer */}
      <TraceDrawer
        record={selectedRecord}
        onClose={() => setSelectedRecord(null)}
        onUpdated={refreshAll}
      />
    </Flex>
  );
}
