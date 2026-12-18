import { X } from 'lucide-react-native';
import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, ICON_STROKE_WIDTH } from '../theme/tokens';
import { IconButton } from './IconButton';

interface ModalSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function ModalSheet({ visible, title, onClose, children }: ModalSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end"
      >
        <Pressable
          onPress={onClose}
          className="flex-1"
          style={{ backgroundColor: 'rgba(11, 11, 12, 0.78)' }}
          accessibilityLabel="Fermer la fenêtre"
        />

        <View
          className="bg-surface border-t border-border"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <View className="flex-row items-center justify-between px-gutter-lg py-gutter-sm border-b border-border">
            <Text className="font-headline text-title-md text-on-surface">{title}</Text>
            <IconButton onPress={onClose} accessibilityLabel="Fermer">
              <X size={20} color={COLORS.onSurfaceMuted} strokeWidth={ICON_STROKE_WIDTH} />
            </IconButton>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
