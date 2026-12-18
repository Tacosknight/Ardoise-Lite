import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ViewProps } from 'react-native';
import { Edge, SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../theme/tokens';

interface ScreenProps extends ViewProps {
  children: React.ReactNode;
  edges?: readonly Edge[];
}

export function Screen({
  children,
  edges = ['top', 'left', 'right'],
  className = '',
  ...rest
}: ScreenProps) {
  return (
    <SafeAreaView
      edges={edges}
      className={`flex-1 bg-background ${className}`}
      {...rest}
    >
      <StatusBar style="light" />
      {children}
    </SafeAreaView>
  );
}
