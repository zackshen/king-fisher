import React from 'react';
import {
  Badge,
  Box,
  Button,
  Divider,
  Flex,
  HStack,
  IconButton,
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  Portal,
  Text,
  VStack,
  useColorModeValue,
  useDisclosure,
} from '@chakra-ui/react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  FileText,
  Info,
  Trash2,
} from 'lucide-react';
import type { NotificationItem } from '../types';

interface NotificationCenterProps {
  items: NotificationItem[];
  unreadCount: number;
  onClickItem: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  items,
  unreadCount,
  onClickItem,
  onMarkAllRead,
  onClearAll,
}) => {
  const { isOpen, onOpen, onClose } = useDisclosure();

  const surfaceBg = useColorModeValue('white', 'gray.800');
  const borderCol = useColorModeValue('gray.200', 'gray.700');
  const unreadBg = useColorModeValue('blue.50', 'rgba(49, 130, 206, 0.14)');
  const hoverBg = useColorModeValue('gray.50', 'gray.700');
  const titleCol = useColorModeValue('gray.800', 'gray.100');
  const mutedCol = useColorModeValue('gray.500', 'gray.400');

  const renderIcon = (level: NotificationItem['level']) => {
    if (level === 'success') {
      return (
        <Box color="green.500" mt={0.5} flexShrink={0}>
          <CheckCircle2 size={16} />
        </Box>
      );
    }
    if (level === 'warning' || level === 'error') {
      return (
        <Box color={level === 'error' ? 'red.500' : 'orange.500'} mt={0.5} flexShrink={0}>
          <AlertTriangle size={16} />
        </Box>
      );
    }
    return (
      <Box color="blue.500" mt={0.5} flexShrink={0}>
        <Info size={16} />
      </Box>
    );
  };

  return (
    <Popover isOpen={isOpen} onOpen={onOpen} onClose={onClose} placement="bottom-end">
      <PopoverTrigger>
        <Box position="relative" display="inline-block">
          <IconButton
            aria-label="通知中心"
            icon={<Bell size={16} />}
            size="sm"
            variant="outline"
            colorScheme="gray"
            borderColor={unreadCount > 0 ? 'blue.400' : borderCol}
          />
          {unreadCount > 0 && (
            <Badge
              position="absolute"
              top="-5px"
              right="-5px"
              colorScheme="red"
              variant="solid"
              borderRadius="full"
              fontSize="10px"
              minW="18px"
              h="18px"
              display="flex"
              alignItems="center"
              justifyContent="center"
              px={1}
              pointerEvents="none"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </Badge>
          )}
        </Box>
      </PopoverTrigger>

      <Portal>
        <PopoverContent
          w="380px"
          maxW="92vw"
          bg={surfaceBg}
          borderColor={borderCol}
          shadow="xl"
          borderRadius="xl"
          overflow="hidden"
          zIndex={1500}
        >
          <PopoverHeader borderBottomWidth="1px" borderColor={borderCol} py={3} px={4}>
            <Flex justify="space-between" align="center">
              <HStack spacing={2}>
                <Text fontWeight="700" fontSize="sm" color={titleCol}>
                  通知中心
                </Text>
                {unreadCount > 0 && (
                  <Badge colorScheme="red" borderRadius="full" fontSize="10px" px={2}>
                    {unreadCount} 未读
                  </Badge>
                )}
              </HStack>

              <HStack spacing={1}>
                {unreadCount > 0 && (
                  <Button
                    size="xs"
                    variant="ghost"
                    colorScheme="blue"
                    leftIcon={<CheckCheck size={13} />}
                    onClick={onMarkAllRead}
                  >
                    全部已读
                  </Button>
                )}
                {items.length > 0 && (
                  <IconButton
                    aria-label="清空通知"
                    icon={<Trash2 size={13} />}
                    size="xs"
                    variant="ghost"
                    colorScheme="gray"
                    onClick={onClearAll}
                  />
                )}
              </HStack>
            </Flex>
          </PopoverHeader>

          <PopoverBody p={0} maxH="420px" overflowY="auto">
            {items.length === 0 ? (
              <VStack py={10} px={4} spacing={2} color={mutedCol}>
                <Bell size={24} opacity={0.45} />
                <Text fontSize="xs">暂无通知</Text>
                <Text fontSize="11px" textAlign="center">
                  目录监控扫描到新 PDF 文件并自动处理时，将在这里实时提醒
                </Text>
              </VStack>
            ) : (
              <VStack spacing={0} align="stretch" divider={<Divider borderColor={borderCol} />}>
                {items.map((item) => (
                  <Box
                    key={item.id}
                    px={4}
                    py={3}
                    bg={item.is_read ? 'transparent' : unreadBg}
                    cursor="pointer"
                    transition="background 0.12s"
                    _hover={{ bg: hoverBg }}
                    onClick={() => {
                      onClickItem(item);
                      onClose();
                    }}
                  >
                    <Flex gap={3} align="flex-start">
                      {renderIcon(item.level)}
                      <Box flex={1} minW={0}>
                        <Flex justify="space-between" align="center" gap={2} mb={0.5}>
                          <HStack spacing={1.5} minW={0}>
                            {!item.is_read && (
                              <Box w="7px" h="7px" borderRadius="full" bg="blue.500" flexShrink={0} />
                            )}
                            <Text fontSize="xs" fontWeight="700" color={titleCol} noOfLines={1}>
                              {item.title}
                            </Text>
                          </HStack>
                          <Text fontSize="10px" fontFamily="mono" color={mutedCol} flexShrink={0}>
                            {item.created_at.slice(5, 16).replace('T', ' ')}
                          </Text>
                        </Flex>

                        {item.filename && (
                          <HStack spacing={1} mb={1} color="blue.500">
                            <FileText size={11} />
                            <Text fontSize="11px" fontWeight="600" noOfLines={1}>
                              {item.filename}
                            </Text>
                          </HStack>
                        )}

                        <Text fontSize="xs" color={mutedCol} noOfLines={2}>
                          {item.message}
                        </Text>
                      </Box>
                    </Flex>
                  </Box>
                ))}
              </VStack>
            )}
          </PopoverBody>
        </PopoverContent>
      </Portal>
    </Popover>
  );
};
