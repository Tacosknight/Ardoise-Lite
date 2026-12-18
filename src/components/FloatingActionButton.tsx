import { Plus } from 'lucide-react-native';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, ICON_STROKE_WIDTH } from '../theme/tokens';

interface FloatingActionButtonProps {
  label: string;
  onPress: () => void;
  showPlusIcon?: boolean;
  disabled?: boolean;
  /** Visually dims the button while keeping it tappable to surface validation feedback. */
  muted?: boolean;
}

export function FloatingActionButton({
  label,
  onPress,
  showPlusIcon = false,
  disabled = false,
  muted = false,
}: FloatingActionButtonProps) {
  const insets = useSafeAreaInsets();
  const bottomOffset = Math.max(insets.bottom, 12) + 12;

  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-0 items-center z-20"
      style={{ bottom: bottomOffset }}
    >
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        className="bg-primary rounded-full px-gutter-xl py-gutter-md flex-row items-center justify-center gap-gutter-sm"
        style={({ pressed }) => ({
          opacity: disabled || muted ? 0.45 : pressed ? 0.8 : 1,
        })}
      >
        {showPlusIcon ? (
          <Plus size={18} color={COLORS.onPrimary} strokeWidth={ICON_STROKE_WIDTH} />
        ) : null}
        <Text className="font-label-bold text-label-lg text-on-primary">{label}</Text>
      </Pressable>
    </View>
  );
}
