import React from 'react';
import { Text as RNText, type TextProps as RNTextProps, StyleSheet } from 'react-native';
import { useTheme } from './ThemeContext';
import { type, fontSizes, lineHeights } from './tokens';

type Variant =
  | 'display'      // BricolageGrotesque 700, 38
  | 'headline'     // BricolageGrotesque 700, 24
  | 'title'        // BricolageGrotesque 700, 20
  | 'subtitle'     // Inter 500, 17
  | 'body'         // Inter 400, 15
  | 'bodyMed'      // Inter 500, 15
  | 'caption'      // Inter 400, 13
  | 'captionMed'   // Inter 500, 13
  | 'label'        // Inter 500, 11 uppercase
  | 'mono';        // JetBrains 500, 13

interface TextProps extends RNTextProps {
  variant?: Variant;
  color?: string;
  center?: boolean;
  children: React.ReactNode;
}

const variantStyles: Record<Variant, object> = {
  display:    { fontFamily: type.display,  fontSize: fontSizes['4xl'], lineHeight: fontSizes['4xl'] * lineHeights.tight },
  headline:   { fontFamily: type.display,  fontSize: fontSizes['2xl'], lineHeight: fontSizes['2xl'] * lineHeights.tight },
  title:      { fontFamily: type.display,  fontSize: fontSizes.xl,    lineHeight: fontSizes.xl * lineHeights.tight },
  subtitle:   { fontFamily: type.bodyMed,  fontSize: fontSizes.lg,    lineHeight: fontSizes.lg * lineHeights.normal },
  body:       { fontFamily: type.body,     fontSize: fontSizes.md,    lineHeight: fontSizes.md * lineHeights.normal },
  bodyMed:    { fontFamily: type.bodyMed,  fontSize: fontSizes.md,    lineHeight: fontSizes.md * lineHeights.normal },
  caption:    { fontFamily: type.body,     fontSize: fontSizes.sm,    lineHeight: fontSizes.sm * lineHeights.normal },
  captionMed: { fontFamily: type.bodyMed,  fontSize: fontSizes.sm,    lineHeight: fontSizes.sm * lineHeights.normal },
  label:      { fontFamily: type.bodyMed,  fontSize: fontSizes.xs,    letterSpacing: 0.8, textTransform: 'uppercase' },
  mono:       { fontFamily: type.mono,     fontSize: fontSizes.sm,    lineHeight: fontSizes.sm * lineHeights.normal },
};

export function Text({ variant = 'body', color, center, style, children, ...props }: TextProps) {
  const theme = useTheme();
  return (
    <RNText
      style={[
        variantStyles[variant],
        { color: color ?? theme.text },
        center && styles.center,
        style,
      ]}
      {...props}
    >
      {children}
    </RNText>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
});
