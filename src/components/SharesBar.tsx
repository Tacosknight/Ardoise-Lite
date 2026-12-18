import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { COLORS } from '../theme/tokens';

export interface ShareSegmentPaletteItem {
  fill: string;
  labelColor: string;
}

/**
 * Muted, high-contrast Quiet Luxury tonal palette (no neon, no gradients).
 */
export const SHARE_PALETTE: readonly ShareSegmentPaletteItem[] = [
  { fill: '#C9A96E', labelColor: COLORS.onPrimary },
  { fill: '#4A9B78', labelColor: COLORS.onPrimary },
  { fill: '#8A8A93', labelColor: COLORS.onPrimary },
  { fill: '#A88B57', labelColor: COLORS.onPrimary },
  { fill: '#F4F1EA', labelColor: COLORS.onPrimary },
  { fill: '#585862', labelColor: COLORS.onBackground },
] as const;

export function getShareSegmentStyle(memberIndex: number): ShareSegmentPaletteItem {
  return SHARE_PALETTE[memberIndex % SHARE_PALETTE.length] ?? SHARE_PALETTE[0]!;
}

export interface SharesBarItem {
  memberId: string;
  label: string;
  shares: number;
  memberIndex: number;
}

interface SharesBarProps {
  items: readonly SharesBarItem[];
  highlightedMemberId: string | null;
  onPressSegment: (memberId: string) => void;
}

export function SharesBar({
  items,
  highlightedMemberId,
  onPressSegment,
}: SharesBarProps) {
  const activeItems = items.filter((item) => item.shares > 0);
  const totalShares = activeItems.reduce((acc, item) => acc + item.shares, 0);

  if (totalShares === 0) {
    return (
      <View className="px-gutter-lg">
        <View className="h-8 rounded-DEFAULT border border-border bg-surface items-center justify-center">
          <Text className="font-label text-label-sm text-on-surface-muted">
            Aucune part attribuée
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View className="px-gutter-lg">
      <View className="h-8 rounded-DEFAULT border border-border bg-background overflow-hidden flex-row">
        {activeItems.map((item, idx) => {
          const palette = getShareSegmentStyle(item.memberIndex);
          const ratio = item.shares / totalShares;
          const isHighlighted = highlightedMemberId === item.memberId;

          return (
            <Pressable
              key={item.memberId}
              onPress={() => onPressSegment(item.memberId)}
              accessibilityRole="button"
              accessibilityLabel={`${item.label} : ${item.shares} ${
                item.shares > 1 ? 'parts' : 'part'
              }`}
              className="h-full items-center justify-center"
              style={({ pressed }) => ({
                flexGrow: item.shares,
                flexBasis: 0,
                backgroundColor: palette.fill,
                borderLeftWidth: idx > 0 ? 1 : 0,
                borderLeftColor: COLORS.background,
                opacity: pressed ? 0.75 : highlightedMemberId && !isHighlighted ? 0.65 : 1,
              })}
            >
              {ratio >= 0.09 ? (
                <Text
                  numberOfLines={1}
                  className="font-mono text-label-sm"
                  style={{
                    color: palette.labelColor,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {item.shares}×
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
