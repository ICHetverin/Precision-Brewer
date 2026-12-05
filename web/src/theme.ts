import {
  createTheme,
  defaultVariantColorsResolver,
  type MantineColorsTuple,
  type VariantColorsResolver,
} from '@mantine/core';

const ink: MantineColorsTuple = [
  '#f7f7f5',
  '#ececea',
  '#d9d9d6',
  '#bdbdb9',
  '#9b9a97',
  '#787774',
  '#5a5955',
  '#3f3e3a',
  '#2f2e2b',
  '#191919',
];

const variantColorResolver: VariantColorsResolver = (input) => {
  const resolved = defaultVariantColorsResolver(input);
  const color = input.color ?? input.theme.primaryColor;
  if (input.variant === 'filled' && color === 'ink') {
    return {
      ...resolved,
      background: 'var(--ink-filled)',
      hover: 'var(--ink-filled-hover)',
      color: 'var(--ink-on-filled)',
    };
  }
  return resolved;
};

export const theme = createTheme({
  variantColorResolver,
  primaryColor: 'ink',
  primaryShade: { light: 9, dark: 1 },
  colors: { ink },
  fontFamily:
    'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", Helvetica, "Apple Color Emoji", Arial, sans-serif',
  headings: { fontWeight: '700' },
  defaultRadius: 'sm',
  cursorType: 'pointer',
  respectReducedMotion: true,
  components: {
    Card: { defaultProps: { withBorder: true, radius: 'md' } },
    Paper: { defaultProps: { radius: 'md' } },
    Badge: { defaultProps: { variant: 'light', radius: 'sm', tt: 'none', fw: 500 } },
    Modal: { defaultProps: { radius: 'md', centered: true, zIndex: 250 } },
    Rating: { defaultProps: { color: 'ink' } },
  },
});
