import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Divider,
  Flex,
  HStack,
  IconButton,
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverTrigger,
  Portal,
  SimpleGrid,
  Text,
  useColorModeValue,
  useDisclosure,
} from '@chakra-ui/react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface DateRange {
  start: string; // YYYY-MM-DD or ''
  end: string;   // YYYY-MM-DD or ''
}

interface DateRangePickerProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
  placeholder?: string;
}

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  value,
  onChange,
  placeholder = '选择日期范围',
}) => {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0-11

  const bg = useColorModeValue('white', 'gray.800');
  const borderCol = useColorModeValue('gray.200', 'gray.600');
  const hoverBg = useColorModeValue('gray.50', 'gray.700');
  const rangeBg = useColorModeValue('blue.50', 'blue.900');
  const rangeCol = useColorModeValue('blue.700', 'blue.200');
  const mutedCol = useColorModeValue('gray.500', 'gray.400');

  const days = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      cells.push(toYmd(new Date(viewYear, viewMonth, d)));
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handleDayClick = (ymd: string) => {
    if (!value.start || (value.start && value.end)) {
      onChange({ start: ymd, end: '' });
    } else {
      if (ymd < value.start) {
        onChange({ start: ymd, end: value.start });
      } else {
        onChange({ start: value.start, end: ymd });
      }
    }
  };

  const applyPreset = (daysBack: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (daysBack - 1));
    onChange({ start: toYmd(start), end: toYmd(end) });
    onClose();
  };

  const applyThisMonth = () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    onChange({ start: toYmd(start), end: toYmd(now) });
    onClose();
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const hasValue = Boolean(value.start || value.end);
  const label = value.start
    ? value.end
      ? `${value.start} ~ ${value.end}`
      : `${value.start} 起`
    : placeholder;

  return (
    <Popover isOpen={isOpen} onOpen={onOpen} onClose={onClose} placement="bottom-start">
      <PopoverTrigger>
        <Button
          size="sm"
          variant="outline"
          colorScheme="gray"
          bg={bg}
          borderColor={hasValue ? 'blue.400' : borderCol}
          fontWeight="500"
          _hover={{ bg: hoverBg }}
          leftIcon={<Calendar size={14} />}
          rightIcon={
            hasValue ? (
              <Box
                as="span"
                display="inline-flex"
                p={0.5}
                borderRadius="full"
                _hover={{ bg: 'blackAlpha.100' }}
                onClick={(e: React.MouseEvent) => {
                  e.stopPropagation();
                  onChange({ start: '', end: '' });
                }}
              >
                <X size={12} />
              </Box>
            ) : undefined
          }
        >
          <Text fontSize="xs" fontFamily={hasValue ? 'mono' : 'inherit'} color={hasValue ? undefined : mutedCol}>
            {label}
          </Text>
        </Button>
      </PopoverTrigger>
      <Portal>
        <PopoverContent w="292px" bg={bg} borderColor={borderCol} shadow="xl" zIndex={1500}>
          <PopoverBody p={3}>
            {/* Presets */}
            <HStack spacing={1.5} mb={2.5} flexWrap="wrap">
              <Button size="xs" variant="subtle" colorScheme="blue" onClick={() => applyPreset(7)}>
                近 7 天
              </Button>
              <Button size="xs" variant="subtle" colorScheme="blue" onClick={() => applyPreset(30)}>
                近 30 天
              </Button>
              <Button size="xs" variant="subtle" colorScheme="blue" onClick={applyThisMonth}>
                本月
              </Button>
              {hasValue && (
                <Button
                  size="xs"
                  variant="ghost"
                  colorScheme="gray"
                  ml="auto"
                  onClick={() => {
                    onChange({ start: '', end: '' });
                    onClose();
                  }}
                >
                  清空
                </Button>
              )}
            </HStack>

            <Divider mb={2.5} />

            {/* Month navigation */}
            <Flex justify="space-between" align="center" mb={2}>
              <IconButton
                aria-label="上个月"
                icon={<ChevronLeft size={14} />}
                size="xs"
                variant="ghost"
                colorScheme="gray"
                onClick={prevMonth}
              />
              <Text fontSize="xs" fontWeight="700">
                {viewYear} 年 {viewMonth + 1} 月
              </Text>
              <IconButton
                aria-label="下个月"
                icon={<ChevronRight size={14} />}
                size="xs"
                variant="ghost"
                colorScheme="gray"
                onClick={nextMonth}
              />
            </Flex>

            {/* Weekday header */}
            <SimpleGrid columns={7} spacing={0.5} mb={1}>
              {WEEKDAYS.map((w) => (
                <Text key={w} textAlign="center" fontSize="11px" color={mutedCol} fontWeight="600">
                  {w}
                </Text>
              ))}
            </SimpleGrid>

            {/* Days grid */}
            <SimpleGrid columns={7} spacing={0.5}>
              {days.map((ymd, i) => {
                if (!ymd) return <Box key={`empty-${i}`} h="28px" />;
                const isStart = value.start === ymd;
                const isEnd = value.end === ymd;
                const isInRange =
                  Boolean(value.start && value.end) && ymd > value.start && ymd < value.end;
                const dayNum = Number(ymd.slice(8, 10));
                return (
                  <Button
                    key={ymd}
                    size="xs"
                    h="28px"
                    minW="0"
                    p={0}
                    borderRadius="md"
                    variant={isStart || isEnd ? 'solid' : 'ghost'}
                    colorScheme={isStart || isEnd ? 'blue' : 'gray'}
                    bg={isInRange ? rangeBg : undefined}
                    color={isInRange ? rangeCol : undefined}
                    fontWeight={isStart || isEnd ? '700' : '400'}
                    onClick={() => handleDayClick(ymd)}
                  >
                    {dayNum}
                  </Button>
                );
              })}
            </SimpleGrid>

            <Flex justify="space-between" align="center" mt={3} pt={2} borderTopWidth="1px" borderColor={borderCol}>
              <Text fontSize="11px" color={mutedCol}>
                {value.start && !value.end ? '请点击结束日期' : '点击日期选择起止范围'}
              </Text>
              <Button size="xs" onClick={onClose}>
                确定
              </Button>
            </Flex>
          </PopoverBody>
        </PopoverContent>
      </Portal>
    </Popover>
  );
};
