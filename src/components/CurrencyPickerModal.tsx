import { Check, Search } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { CURRENCIES, CurrencyCode } from '../domain/types';
import { COLORS, ICON_STROKE_WIDTH } from '../theme/tokens';
import { HairlineDivider } from './HairlineDivider';
import { ModalSheet } from './ModalSheet';

interface CurrencyPickerModalProps {
  visible: boolean;
  title: string;
  selectedCurrency: CurrencyCode;
  onSelect: (code: CurrencyCode) => void;
  onClose: () => void;
}

export function CurrencyPickerModal({
  visible,
  title,
  selectedCurrency,
  onSelect,
  onClose,
}: CurrencyPickerModalProps) {
  const [query, setQuery] = useState('');

  const filteredCurrencies = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return CURRENCIES;
    return CURRENCIES.filter(
      (item) =>
        item.code.toLowerCase().includes(normalized) ||
        item.nameFr.toLowerCase().includes(normalized) ||
        item.symbol.toLowerCase().includes(normalized),
    );
  }, [query]);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  return (
    <ModalSheet visible={visible} title={title} onClose={handleClose}>
      <View className="px-gutter-lg py-gutter-sm border-b border-border">
        <View className="flex-row items-center gap-gutter-sm bg-background border border-border rounded-DEFAULT px-gutter-md py-gutter-sm">
          <Search
            size={16}
            color={COLORS.onSurfaceMuted}
            strokeWidth={ICON_STROKE_WIDTH}
          />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Rechercher (EUR, Yen, DH...)"
            placeholderTextColor={COLORS.onSurfaceMuted}
            autoCapitalize="none"
            autoCorrect={false}
            className="flex-1 font-body text-body-md text-on-surface py-0"
          />
        </View>
      </View>

      <ScrollView
        style={{ maxHeight: 380 }}
        keyboardShouldPersistTaps="handled"
      >
        {filteredCurrencies.length === 0 ? (
          <View className="px-gutter-lg py-gutter-xl items-center">
            <Text className="font-body text-body-sm text-on-surface-muted">
              Aucune devise trouvée
            </Text>
          </View>
        ) : (
          filteredCurrencies.map((item, idx) => {
            const isSelected = selectedCurrency === item.code;
            return (
              <React.Fragment key={item.code}>
                {idx > 0 ? <HairlineDivider /> : null}
                <Pressable
                  onPress={() => {
                    setQuery('');
                    onSelect(item.code);
                    onClose();
                  }}
                  className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
                >
                  <View className="flex-row items-center gap-gutter-md flex-1 min-w-0">
                    <Text className="font-mono text-title-md text-on-surface w-12">
                      {item.code}
                    </Text>
                    <View className="flex-1 min-w-0">
                      <Text
                        numberOfLines={1}
                        className="font-body text-body-md text-on-surface"
                      >
                        {item.nameFr}
                      </Text>
                    </View>
                    <Text className="font-mono text-body-sm text-on-surface-muted">
                      {item.symbol}
                    </Text>
                  </View>

                  {isSelected ? (
                    <Check
                      size={18}
                      color={COLORS.primary}
                      strokeWidth={ICON_STROKE_WIDTH}
                    />
                  ) : (
                    <View className="w-[18px]" />
                  )}
                </Pressable>
              </React.Fragment>
            );
          })
        )}
      </ScrollView>
    </ModalSheet>
  );
}
