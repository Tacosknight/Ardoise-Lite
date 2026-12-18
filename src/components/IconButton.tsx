import React from 'react';
import { Pressable } from 'react-native';

interface IconButtonProps {
  onPress: () => void;
  accessibilityLabel: string;
  children: React.ReactNode;
  disabled?: boolean;
}

export function IconButton({
  onPress,
  accessibilityLabel,
  children,
  disabled = false,
}: IconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className="w-11 h-11 rounded-full items-center justify-center shrink-0 active:bg-surface"
      style={({ pressed }) => ({ opacity: disabled ? 0.4 : pressed ? 0.75 : 1 })}
    >
      {children}
    </Pressable>
  );
}
