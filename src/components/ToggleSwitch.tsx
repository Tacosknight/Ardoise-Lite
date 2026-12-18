import React from 'react';
import { Pressable, View } from 'react-native';

interface ToggleSwitchProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  accessibilityLabel: string;
}

export function ToggleSwitch({
  value,
  onValueChange,
  accessibilityLabel,
}: ToggleSwitchProps) {
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      hitSlop={8}
      className={`h-7 w-12 rounded-full p-1 justify-center shrink-0 ${
        value ? 'bg-primary items-end' : 'bg-border items-start'
      }`}
    >
      <View
        className={`h-5 w-5 rounded-full ${
          value ? 'bg-on-primary' : 'bg-on-surface-muted'
        }`}
      />
    </Pressable>
  );
}
