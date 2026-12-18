import React from 'react';
import { Text, View } from 'react-native';

interface SectionProps {
  title?: string;
  rightAccessory?: React.ReactNode;
  children: React.ReactNode;
  /** Set false when the children render their own surface containers (e.g., segmented control + list). */
  boxed?: boolean;
}

export function Section({
  title,
  rightAccessory,
  children,
  boxed = true,
}: SectionProps) {
  return (
    <View className="gap-gutter-sm">
      {title || rightAccessory ? (
        <View className="flex-row items-baseline justify-between px-gutter-lg gap-gutter-sm">
          {title ? (
            <Text className="font-title text-title-sm text-on-surface-muted">{title}</Text>
          ) : (
            <View />
          )}
          {rightAccessory}
        </View>
      ) : null}
      {boxed ? (
        <View className="border-y border-border bg-surface">{children}</View>
      ) : (
        children
      )}
    </View>
  );
}
