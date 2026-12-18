import React from 'react';
import { Text, TextProps } from 'react-native';

interface MonoAmountProps extends TextProps {
  children: React.ReactNode;
}

export function MonoAmount({
  children,
  className = '',
  style,
  ...rest
}: MonoAmountProps) {
  return (
    <Text
      className={`font-mono text-mono-amount ${className}`}
      style={[{ fontVariant: ['tabular-nums'] }, style]}
      {...rest}
    >
      {children}
    </Text>
  );
}
