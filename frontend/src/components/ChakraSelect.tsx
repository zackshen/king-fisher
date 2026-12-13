import React from 'react';
import {
  Button,
  Flex,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
  Text,
  useColorModeValue,
} from '@chakra-ui/react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

interface ChakraSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  size?: 'xs' | 'sm' | 'md';
  w?: string | number;
  minW?: string | number;
  isDisabled?: boolean;
}

export const ChakraSelect: React.FC<ChakraSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = '请选择',
  size = 'sm',
  w,
  minW,
  isDisabled = false,
}) => {
  const bg = useColorModeValue('white', 'gray.800');
  const borderCol = useColorModeValue('gray.200', 'gray.600');
  const hoverBg = useColorModeValue('gray.50', 'gray.700');
  const activeBg = useColorModeValue('blue.50', 'blue.900');
  const activeCol = useColorModeValue('blue.600', 'blue.200');
  const textCol = useColorModeValue('gray.700', 'gray.100');
  const mutedCol = useColorModeValue('gray.400', 'gray.500');

  const selected = options.find((o) => o.value === value);

  return (
    <Menu matchWidth placement="bottom-start">
      <MenuButton
        as={Button}
        size={size}
        w={w}
        minW={minW}
        isDisabled={isDisabled}
        variant="outline"
        colorScheme="gray"
        bg={bg}
        borderColor={borderCol}
        fontWeight="500"
        textAlign="left"
        _hover={{ bg: hoverBg }}
        _active={{ bg: hoverBg, borderColor: 'blue.400' }}
        rightIcon={<ChevronDown size={14} />}
        px={size === 'xs' ? 2 : 3}
      >
        <Text
          as="span"
          display="block"
          noOfLines={1}
          color={selected ? textCol : mutedCol}
        >
          {selected ? selected.label : placeholder}
        </Text>
      </MenuButton>
      <Portal>
        <MenuList
          bg={bg}
          borderColor={borderCol}
          shadow="lg"
          py={1}
          minW={w || minW || '140px'}
          maxH="260px"
          overflowY="auto"
          zIndex={1500}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <MenuItem
                key={opt.value}
                fontSize={size === 'xs' ? 'xs' : 'sm'}
                bg={isSelected ? activeBg : 'transparent'}
                color={isSelected ? activeCol : textCol}
                fontWeight={isSelected ? '600' : '400'}
                _hover={{ bg: isSelected ? activeBg : hoverBg }}
                onClick={() => onChange(opt.value)}
              >
                <Flex justify="space-between" align="center" w="full" gap={2}>
                  <Text noOfLines={1}>{opt.label}</Text>
                  {isSelected && <Check size={14} />}
                </Flex>
              </MenuItem>
            );
          })}
        </MenuList>
      </Portal>
    </Menu>
  );
};
