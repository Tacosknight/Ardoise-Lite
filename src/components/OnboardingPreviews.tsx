import {
  Check,
  ChevronDown,
  FileSpreadsheet,
  Globe,
  Repeat,
  Share2,
  WifiOff,
} from 'lucide-react-native';
import React from 'react';
import { Image, Text, View } from 'react-native';
import { COLORS, ICON_STROKE_WIDTH } from '../theme/tokens';
import { CategoryIcon } from './CategoryIcon';
import { HairlineDivider } from './HairlineDivider';
import { MonoAmount } from './MonoAmount';
import { getShareSegmentStyle, SharesBar } from './SharesBar';
import { ToggleSwitch } from './ToggleSwitch';

export function WelcomePreview() {
  return (
    <View className="items-center gap-gutter-lg py-gutter-md">
      <Image
        source={require('../assets/icon-preview.png')}
        style={{ width: 96, height: 96 }}
        resizeMode="contain"
        accessibilityLabel="Icône Ardoise"
      />

      <Image
        source={require('../../logo_titre.png')}
        style={{ width: 158, height: 36 }}
        resizeMode="contain"
        accessibilityLabel="Ardoise"
      />
    </View>
  );
}

const CALC_OPS = ['+', '−', '×', '÷', '='] as const;

export function CurrencyCalcPreview() {
  return (
    <View className="w-full border border-border bg-surface rounded-DEFAULT overflow-hidden">
      <View className="px-gutter-md py-gutter-md items-center gap-gutter-sm">
        <View className="flex-row items-center gap-gutter-sm border-b border-border pb-gutter-xs px-gutter-sm">
          <Text
            className="font-mono text-display-brand text-on-background"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            4500+1800
          </Text>
          <View className="flex-row items-center gap-1 bg-background border border-border rounded-sm px-gutter-sm py-1">
            <Text className="font-mono text-title-sm text-on-surface">JPY</Text>
            <ChevronDown size={13} color={COLORS.onSurfaceMuted} strokeWidth={ICON_STROKE_WIDTH} />
          </View>
        </View>

        <View className="flex-row items-center justify-between w-full px-gutter-xs">
          <Text
            className="font-mono text-label-sm text-primary"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            = 6 300 ¥ · ≈ 38,77 €
          </Text>
          <View className="flex-row items-center gap-1">
            {CALC_OPS.map((op) => {
              const isEquals = op === '=';
              return (
                <View
                  key={op}
                  className={`h-6 w-6 rounded-sm items-center justify-center border ${
                    isEquals ? 'bg-primary border-primary' : 'bg-background border-border'
                  }`}
                >
                  <Text
                    className={`font-mono text-label-sm ${
                      isEquals ? 'text-on-primary' : 'text-on-surface'
                    }`}
                  >
                    {op}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>

      <HairlineDivider />

      <View className="flex-row items-center justify-between px-gutter-md py-gutter-sm">
        <View className="flex-row items-center gap-gutter-xs">
          <Globe size={14} color={COLORS.onSurfaceMuted} strokeWidth={ICON_STROKE_WIDTH} />
          <Text className="font-body text-body-sm text-on-surface-muted">
            20 devises · taux hors-ligne
          </Text>
        </View>
        <Text className="font-label text-label-sm text-primary">Ajustable</Text>
      </View>
    </View>
  );
}

const SAMPLE_SHARES = [
  { memberId: '1', label: 'Vous', shares: 2, amount: '34,00 €', pct: '50 %', memberIndex: 0 },
  { memberId: '2', label: 'Camille', shares: 1, amount: '17,00 €', pct: '25 %', memberIndex: 1 },
  { memberId: '3', label: 'Thomas', shares: 1, amount: '17,00 €', pct: '25 %', memberIndex: 2 },
] as const;

export function SharesPreview() {
  return (
    <View className="w-full border border-border bg-surface rounded-DEFAULT overflow-hidden">
      <View className="px-gutter-md pt-gutter-md pb-gutter-sm gap-0.5">
        <View className="flex-row items-baseline justify-between">
          <Text className="font-title text-title-sm text-on-surface">
            Dîner · Payeurs multiples
          </Text>
          <MonoAmount className="text-title-sm text-on-surface">68,00 €</MonoAmount>
        </View>
        <Text
          className="font-body text-body-sm text-on-surface-muted"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          Payé par Vous (40,00 €) + Camille (28,00 €)
        </Text>
      </View>

      <View className="pb-gutter-md">
        <SharesBar
          items={SAMPLE_SHARES}
          highlightedMemberId={null}
          onPressSegment={() => {}}
        />
      </View>

      <HairlineDivider />

      {SAMPLE_SHARES.map((row, idx) => {
        const segment = getShareSegmentStyle(row.memberIndex);
        return (
          <React.Fragment key={row.memberId}>
            {idx > 0 ? <HairlineDivider /> : null}
            <View className="flex-row items-center justify-between px-gutter-md py-gutter-sm">
              <View className="flex-row items-center gap-gutter-sm">
                <View
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: segment.fill }}
                />
                <Text className="font-title text-title-sm text-on-surface">
                  {row.label}
                </Text>
              </View>
              <View className="flex-row items-center gap-gutter-sm">
                <MonoAmount className="text-body-sm text-on-surface-muted">
                  {row.amount}
                </MonoAmount>
                <View className="rounded-full border border-border bg-background px-gutter-sm py-0.5">
                  <Text
                    className="font-mono text-label-sm text-on-surface"
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {row.shares}×
                  </Text>
                </View>
              </View>
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
}

const SAMPLE_CATEGORIES = [
  { id: 'lodging' as const, label: 'Hébergement', amount: '520,00 €', pct: 42, color: COLORS.primary },
  { id: 'food' as const, label: 'Restauration', amount: '345,00 €', pct: 28, color: COLORS.onSurface },
  { id: 'transport' as const, label: 'Transport', amount: '210,00 €', pct: 17, color: COLORS.chartStone },
] as const;

export function StatsPreview() {
  return (
    <View className="w-full border border-border bg-surface rounded-DEFAULT overflow-hidden">
      <View className="flex-row border-b border-border">
        <View className="flex-1 px-gutter-md py-gutter-sm border-r border-border">
          <Text className="font-label text-label-sm text-on-surface-muted">Total du groupe</Text>
          <MonoAmount className="text-title-md text-on-surface">1 075,00 €</MonoAmount>
        </View>
        <View className="flex-1 px-gutter-md py-gutter-sm">
          <Text className="font-label text-label-sm text-on-surface-muted">Votre part réelle</Text>
          <MonoAmount className="text-title-md text-primary">268,75 €</MonoAmount>
        </View>
      </View>

      <View className="px-gutter-md py-gutter-md gap-gutter-sm">
        {SAMPLE_CATEGORIES.map((cat) => (
          <View key={cat.id} className="gap-1">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <CategoryIcon category={cat.id} size={13} color={cat.color} />
                <Text className="font-title text-title-sm text-on-surface">{cat.label}</Text>
              </View>
              <Text
                className="font-mono text-label-sm text-on-surface-muted"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {cat.amount} ({cat.pct} %)
              </Text>
            </View>
            <View className="w-full h-1 bg-border">
              <View
                className="h-full"
                style={{ width: `${cat.pct}%`, backgroundColor: cat.color }}
              />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export function RecurringPreview() {
  return (
    <View className="w-full border border-border bg-surface rounded-DEFAULT overflow-hidden">
      <View className="flex-row items-center justify-between gap-gutter-md px-gutter-md py-gutter-md">
        <View className="flex-row items-center gap-gutter-sm flex-1 min-w-0">
          <View className="h-8 w-8 rounded-sm bg-background border border-border items-center justify-center shrink-0">
            <Repeat size={15} color={COLORS.primary} strokeWidth={ICON_STROKE_WIDTH} />
          </View>
          <View className="flex-1 min-w-0 gap-0.5">
            <Text numberOfLines={1} className="font-title text-title-md text-on-surface">
              Loyer coloc
            </Text>
            <Text numberOfLines={1} className="font-body text-body-sm text-on-surface-muted">
              Chaque mois · Prochaine : 1 janv.
            </Text>
          </View>
        </View>
        <View className="flex-row items-center gap-gutter-sm shrink-0">
          <MonoAmount className="text-title-sm text-on-surface">900,00 €</MonoAmount>
          <ToggleSwitch value onValueChange={() => {}} accessibilityLabel="Règle active" />
        </View>
      </View>

      <HairlineDivider />

      <View
        className="flex-row items-center justify-between gap-gutter-md px-gutter-md py-gutter-md"
        style={{ opacity: 0.6 }}
      >
        <View className="flex-row items-center gap-gutter-sm flex-1 min-w-0">
          <View className="h-8 w-8 rounded-sm bg-background border border-border items-center justify-center shrink-0">
            <CategoryIcon category="bills" size={15} color={COLORS.onSurfaceMuted} />
          </View>
          <View className="flex-1 min-w-0 gap-0.5">
            <Text numberOfLines={1} className="font-title text-title-md text-on-surface">
              Fibre & Électricité
            </Text>
            <Text numberOfLines={1} className="font-body text-body-sm text-on-surface-muted">
              En pause · Historique conservé
            </Text>
          </View>
        </View>
        <View className="flex-row items-center gap-gutter-sm shrink-0">
          <MonoAmount className="text-title-sm text-on-surface-muted">45,00 €</MonoAmount>
          <ToggleSwitch value={false} onValueChange={() => {}} accessibilityLabel="Règle en pause" />
        </View>
      </View>
    </View>
  );
}

export function SettlePreview() {
  return (
    <View className="w-full border border-border bg-surface rounded-DEFAULT overflow-hidden">
      <View className="flex-row items-center justify-between px-gutter-md py-gutter-md">
        <View className="gap-gutter-xs flex-1 min-w-0">
          <Text className="font-title text-title-md text-on-surface">
            Léa → Vous
          </Text>
          <Text className="font-body text-body-sm text-on-surface-muted">
            Solde complet de Léa
          </Text>
        </View>
        <View className="items-end gap-gutter-xs shrink-0">
          <MonoAmount className="text-on-surface">33,50 €</MonoAmount>
          <View className="rounded-full border border-primary px-gutter-md py-gutter-xs">
            <Text className="font-label text-label-sm text-primary">
              Marquer payé
            </Text>
          </View>
        </View>
      </View>

      <HairlineDivider />

      <View className="flex-row items-center justify-between px-gutter-md py-gutter-md">
        <View className="gap-gutter-xs flex-1 min-w-0">
          <Text
            className="font-title text-title-md text-on-surface"
            style={{ opacity: 0.75 }}
          >
            Camille → Vous
          </Text>
          <Text className="font-body text-body-sm text-on-surface-muted">
            Remboursement enregistré
          </Text>
        </View>
        <View className="items-end gap-gutter-xs shrink-0">
          <MonoAmount className="text-on-surface-muted">20,00 €</MonoAmount>
          <View className="flex-row items-center gap-gutter-xs">
            <Check size={14} color={COLORS.positive} strokeWidth={1.75} />
            <Text className="font-label text-label-sm text-positive">Réglé</Text>
          </View>
        </View>
      </View>

      <HairlineDivider />

      <View className="flex-row items-center justify-center gap-gutter-xs py-gutter-sm bg-background/40">
        <Share2 size={13} color={COLORS.primary} strokeWidth={ICON_STROKE_WIDTH} />
        <Text className="font-label text-label-sm text-primary">
          Partager le récapitulatif texte
        </Text>
      </View>
    </View>
  );
}

export function LocalDataPreview() {
  return (
    <View className="w-full border border-border bg-surface rounded-DEFAULT overflow-hidden">
      <View className="px-gutter-md py-gutter-md items-center gap-gutter-xs">
        <Text className="font-label text-label-sm text-on-surface-muted">
          Stockage 100 % sur votre appareil
        </Text>
        <Text
          className="font-mono text-display-brand text-primary"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          SQLite
        </Text>
      </View>

      <HairlineDivider />

      <View className="flex-row">
        <View className="flex-1 items-center justify-center gap-1 py-gutter-md px-gutter-xs">
          <WifiOff size={15} color={COLORS.primary} strokeWidth={ICON_STROKE_WIDTH} />
          <Text className="font-label text-label-sm text-on-surface text-center">
            Hors-ligne
          </Text>
        </View>
        <View className="w-[1px] bg-border" />
        <View className="flex-1 items-center justify-center gap-1 py-gutter-md px-gutter-xs">
          <FileSpreadsheet size={15} color={COLORS.onSurfaceMuted} strokeWidth={ICON_STROKE_WIDTH} />
          <Text className="font-label text-label-sm text-on-surface-muted text-center">
            Export CSV
          </Text>
        </View>
        <View className="w-[1px] bg-border" />
        <View className="flex-1 items-center justify-center gap-1 py-gutter-md px-gutter-xs">
          <Share2 size={15} color={COLORS.onSurfaceMuted} strokeWidth={ICON_STROKE_WIDTH} />
          <Text className="font-label text-label-sm text-on-surface-muted text-center">
            Backup JSON
          </Text>
        </View>
      </View>
    </View>
  );
}
