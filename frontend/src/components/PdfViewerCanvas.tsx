import React, { useEffect, useRef, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Flex,
  HStack,
  IconButton,
  Spinner,
  Text,
  Tooltip,
} from '@chakra-ui/react';
import { ChevronLeft, ChevronRight, Hand, MousePointer2, ZoomIn, ZoomOut } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { loadPdfDocument, type PdfSource } from '../utils/pdf';

export interface BoxRegion {
  id: string;
  label: string;
  page_number: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PdfViewerCanvasProps {
  source: PdfSource | null;
  boxes: BoxRegion[];
  activeBoxId?: string | null;
  onBoxClick?: (id: string) => void;
  drawable?: boolean;
  onDrawBox?: (box: {
    page_number: number;
    x: number;
    y: number;
    width: number;
    height: number;
  }) => void;
  onDocLoaded?: (doc: PDFDocumentProxy) => void;
  filename?: string;
}

export const PdfViewerCanvas: React.FC<PdfViewerCanvasProps> = ({
  source,
  boxes,
  activeBoxId,
  onBoxClick,
  drawable = false,
  onDrawBox,
  onDocLoaded,
  filename,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(1);
  const [scale, setScale] = useState(1.0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panMode, setPanMode] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const isPanningTool = panMode || spacePressed || !drawable;

  useEffect(() => {
    if (!drawable) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [drawable]);

  const [dragRect, setDragRect] = useState<{
    startX: number;
    startY: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // Load PDF document when source changes
  useEffect(() => {
    let cancelled = false;
    if (!source) {
      setPdfDoc(null);
      return;
    }
    setLoading(true);
    setError(null);

    loadPdfDocument(source)
      .then((doc) => {
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setPageNum(1);
        onDocLoaded?.(doc);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || 'PDF 加载失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [source]);

  // Switch page automatically when activeBoxId belongs to another page
  useEffect(() => {
    if (!activeBoxId) return;
    const target = boxes.find((b) => b.id === activeBoxId);
    if (target && target.page_number >= 1 && target.page_number <= numPages && target.page_number !== pageNum) {
      setPageNum(target.page_number);
    }
  }, [activeBoxId, boxes, numPages]);

  // Render current PDF page onto canvas
  useEffect(() => {
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    if (!pdfDoc || !canvasRef.current) return;

    pdfDoc.getPage(pageNum).then((page) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const baseViewport = page.getViewport({ scale: 1.0 });
      const targetWidth = 540 * scale;
      const effectiveScale = targetWidth / baseViewport.width;
      const viewport = page.getViewport({ scale: effectiveScale * dpr });

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = `${viewport.width / dpr}px`;
      canvas.style.height = `${viewport.height / dpr}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      renderTask = page.render({ canvasContext: ctx, viewport });
      renderTask.promise.catch(() => {
        // Cancelled render on quick re-scale
      });
    });

    return () => {
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNum, scale]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPanningTool) {
      if (!scrollContainerRef.current) return;
      if ((e.target as HTMLElement).dataset.bbox === 'true') return;
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        scrollLeft: scrollContainerRef.current.scrollLeft,
        scrollTop: scrollContainerRef.current.scrollTop,
      };
      return;
    }
    if (!drawable || !overlayRef.current) return;
    if ((e.target as HTMLElement).dataset.bbox === 'true') return;
    const rect = overlayRef.current.getBoundingClientRect();
    const startX = ((e.clientX - rect.left) / rect.width) * 100;
    const startY = ((e.clientY - rect.top) / rect.height) * 100;
    setDragRect({ startX, startY, x: startX, y: startY, width: 0, height: 0 });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (panStartRef.current && scrollContainerRef.current) {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      scrollContainerRef.current.scrollLeft = panStartRef.current.scrollLeft - dx;
      scrollContainerRef.current.scrollTop = panStartRef.current.scrollTop - dy;
      return;
    }
    if (!dragRect || !overlayRef.current) return;
    const rect = overlayRef.current.getBoundingClientRect();
    const curX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const curY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setDragRect({
      ...dragRect,
      x: Math.min(dragRect.startX, curX),
      y: Math.min(dragRect.startY, curY),
      width: Math.abs(curX - dragRect.startX),
      height: Math.abs(curY - dragRect.startY),
    });
  };

  const handleMouseUp = () => {
    if (panStartRef.current) {
      panStartRef.current = null;
      return;
    }
    if (!dragRect) return;
    if (dragRect.width >= 2.5 && dragRect.height >= 1.8) {
      onDrawBox?.({
        page_number: pageNum,
        x: Number(dragRect.x.toFixed(1)),
        y: Number(dragRect.y.toFixed(1)),
        width: Number(dragRect.width.toFixed(1)),
        height: Number(dragRect.height.toFixed(1)),
      });
    }
    setDragRect(null);
  };

  const visibleBoxes = boxes.filter((b) => b.page_number === pageNum);

  return (
    <Box bg="gray.700" borderRadius="xl" p={4} w="full" overflow="hidden">
      <Flex justify="space-between" align="center" mb={3} color="gray.100" fontSize="xs">
        <HStack spacing={2} minW={0}>
          <Text fontWeight="600" noOfLines={1}>
            {filename || 'PDF 预览'}
          </Text>
          {drawable && (
            <Badge colorScheme="green" variant="solid" fontSize="10px">
              可拖拽框选区域
            </Badge>
          )}
        </HStack>

        <HStack spacing={1}>
          {drawable && (
            <HStack spacing={0.5} bg="whiteAlpha.100" p="2px" borderRadius="md" mr={2}>
              <Tooltip label="框选标注模式">
                <IconButton
                  aria-label="框选标注"
                  icon={<MousePointer2 size={13} />}
                  size="xs"
                  variant={!isPanningTool ? 'solid' : 'ghost'}
                  colorScheme={!isPanningTool ? 'blue' : 'gray'}
                  color={!isPanningTool ? 'white' : 'gray.300'}
                  onClick={() => setPanMode(false)}
                />
              </Tooltip>
              <Tooltip label="抓手拖动平移（也可按住空格键拖动）">
                <IconButton
                  aria-label="抓手拖动"
                  icon={<Hand size={13} />}
                  size="xs"
                  variant={isPanningTool ? 'solid' : 'ghost'}
                  colorScheme={isPanningTool ? 'blue' : 'gray'}
                  color={isPanningTool ? 'white' : 'gray.300'}
                  onClick={() => setPanMode(true)}
                />
              </Tooltip>
            </HStack>
          )}
          <IconButton
            aria-label="上一页"
            icon={<ChevronLeft size={14} />}
            size="xs"
            variant="ghost"
            color="gray.200"
            _hover={{ bg: 'whiteAlpha.200' }}
            isDisabled={pageNum <= 1}
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
          />
          <Text fontFamily="mono" px={1}>
            {pageNum} / {numPages}
          </Text>
          <IconButton
            aria-label="下一页"
            icon={<ChevronRight size={14} />}
            size="xs"
            variant="ghost"
            color="gray.200"
            _hover={{ bg: 'whiteAlpha.200' }}
            isDisabled={pageNum >= numPages}
            onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
          />
          <IconButton
            aria-label="缩小"
            icon={<ZoomOut size={14} />}
            size="xs"
            variant="ghost"
            color="gray.200"
            _hover={{ bg: 'whiteAlpha.200' }}
            onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(2))))}
          />
          <Button
            size="xs"
            variant="ghost"
            color="gray.200"
            fontFamily="mono"
            px={1.5}
            minW="44px"
            _hover={{ bg: 'whiteAlpha.200' }}
            onClick={() => setScale(1.0)}
            title="点击重置为 100%"
          >
            {Math.round(scale * 100)}%
          </Button>
          <IconButton
            aria-label="放大"
            icon={<ZoomIn size={14} />}
            size="xs"
            variant="ghost"
            color="gray.200"
            _hover={{ bg: 'whiteAlpha.200' }}
            onClick={() => setScale((s) => Math.min(3.0, Number((s + 0.2).toFixed(2))))}
          />
        </HStack>
      </Flex>

      <Box
        ref={scrollContainerRef}
        minH="460px"
        maxH="72vh"
        overflow="auto"
        p={4}
        borderRadius="md"
        bg="gray.800"
      >
        {loading && (
          <Flex justify="center" align="center" minH="420px">
            <Spinner color="blue.300" size="lg" />
          </Flex>
        )}
        {!loading && error && (
          <Flex justify="center" align="center" minH="420px">
            <Text color="red.300" fontSize="sm">
              {error}
            </Text>
          </Flex>
        )}
        {!loading && !error && !source && (
          <Flex justify="center" align="center" minH="420px">
            <Text color="gray.400" fontSize="sm">
              请先上传或选择一份 PDF 文件
            </Text>
          </Flex>
        )}
        {!loading && !error && source && (
          <Box w="fit-content" mx="auto" py={2}>
            <Box
              ref={overlayRef}
              position="relative"
              display="inline-block"
              bg="white"
              boxShadow="2xl"
              borderRadius="sm"
              userSelect="none"
              cursor={isPanningTool ? 'grab' : 'crosshair'}
              _active={isPanningTool ? { cursor: 'grabbing' } : undefined}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
            >
            <canvas ref={canvasRef} style={{ display: 'block' }} />

            {visibleBoxes.map((b) => {
              const isActive = activeBoxId === b.id;
              return (
                <Box
                  key={b.id}
                  data-bbox="true"
                  position="absolute"
                  left={`${b.x}%`}
                  top={`${b.y}%`}
                  width={`${b.width}%`}
                  height={`${b.height}%`}
                  borderWidth="2px"
                  borderColor={isActive ? 'red.500' : 'blue.500'}
                  bg={isActive ? 'rgba(229, 62, 62, 0.18)' : 'rgba(49, 130, 206, 0.12)'}
                  borderRadius="3px"
                  cursor="pointer"
                  zIndex={isActive ? 10 : 5}
                  boxShadow={isActive ? '0 0 0 3px rgba(229,62,62,0.25)' : 'none'}
                  transition="all 0.12s"
                  onClick={(e) => {
                    e.stopPropagation();
                    onBoxClick?.(b.id);
                  }}
                >
                  <Box
                    position="absolute"
                    top="-19px"
                    left="-2px"
                    bg={isActive ? 'red.500' : 'blue.500'}
                    color="white"
                    fontSize="10px"
                    fontWeight="700"
                    px="6px"
                    py="1px"
                    borderRadius="3px 3px 3px 0"
                    whiteSpace="nowrap"
                    pointerEvents="none"
                  >
                    {b.label}
                  </Box>
                </Box>
              );
            })}

            {dragRect && (
              <Box
                position="absolute"
                left={`${dragRect.x}%`}
                top={`${dragRect.y}%`}
                width={`${dragRect.width}%`}
                height={`${dragRect.height}%`}
                borderWidth="2px"
                borderStyle="dashed"
                borderColor="green.400"
                bg="rgba(56, 161, 105, 0.16)"
                pointerEvents="none"
                zIndex={20}
              />
            )}
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
};
