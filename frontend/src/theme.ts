import { extendTheme, type ThemeConfig } from '@chakra-ui/react';
import { mode, type StyleFunctionProps } from '@chakra-ui/theme-tools';

const config: ThemeConfig = {
  initialColorMode: 'system',
  useSystemColorMode: true,
};

export const theme = extendTheme({
  config,
  fonts: {
    heading: `-apple-system, BlinkMacSystemFont, "PingFang SC", "Inter", "Segoe UI", sans-serif`,
    body: `-apple-system, BlinkMacSystemFont, "PingFang SC", "Inter", "Segoe UI", sans-serif`,
  },
  styles: {
    global: (props: StyleFunctionProps) => ({
      body: {
        bg: mode('gray.50', 'gray.900')(props),
        color: mode('gray.800', 'gray.100')(props),
      },
    }),
  },
  components: {
    Card: {
      baseStyle: (props: StyleFunctionProps) => ({
        container: {
          borderRadius: 'xl',
          borderWidth: '1px',
          borderColor: mode('gray.200', 'gray.700')(props),
          boxShadow: 'xs',
          bg: mode('white', 'gray.800')(props),
          overflow: 'hidden',
        },
      }),
    },
    Button: {
      defaultProps: {
        colorScheme: 'blue',
      },
    },
  },
});
