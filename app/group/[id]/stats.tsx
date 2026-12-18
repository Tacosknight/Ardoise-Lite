import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, FileSpreadsheet } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { CategoryIcon } from '../../../src/components/CategoryIcon';
import { HairlineDivider } from '../../../src/components/HairlineDivider';
import { IconButton } from '../../../src/components/IconButton';
import { MonoAmount } from '../../../src/components/MonoAmount';
import { Screen } from '../../../src/components/Screen';
import { getGroupDetail, GroupDetail } from '../../../src/db/repositories';
import { formatCents, formatMemberDisplayName, getBalanceCaption } from '../../../src/domain/format';
import { calculateGroupStats, StatsPeriod } from '../../../src/domain/stats';
import { exportGroupToCsv } from '../../../src/services/csvExport';
import { COLORS, ICON_STROKE_WIDTH } from '../../../src/theme/tokens';
import { hapticLight } from '../../../src/utils/haptics';

const PERIOD_TABS: readonly { period: StatsPeriod; label: string }[] = [
  { period: 'all', label: 'Tout le séjour' },
  { period: 'month', label: '30 jours' },
  { period: 'week', label: '7 jours' },
];

const BAR_TONES = [
  COLORS.primary,
  COLORS.onSurface,
  COLORS.chartStone,
  COLORS.chartSlate,
] as const;

export default function GroupStatsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<StatsPeriod>('all');

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const data = await getGroupDetail(id);
      setDetail(data);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const stats = useMemo(() => {
    if (!detail) return null;
    return calculateGroupStats(detail.members, detail.expenses, period);
  }, [detail, period]);

  const handleExportCsv = async () => {
    if (!detail) return;
    try {
      await exportGroupToCsv(detail);
    } catch (error) {
      Alert.alert(
        'Export impossible',
        error instanceof Error ? error.message : 'Erreur lors de la génération du CSV.',
      );
    }
  };

  if (loading || !detail || !stats) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator color={COLORS.primary} />
      </Screen>
    );
  }

  const currency = detail.group.currency;
  const myBalance = detail.balances.find((b) => b.member.isMe) ?? null;
  const balanceByMemberId = new Map(detail.balances.map((b) => [b.memberId, b.balanceCents]));

  const mySharePercent =
    stats.totalCents > 0 && stats.myConsumedCents !== null
      ? (Math.round((stats.myConsumedCents / stats.totalCents) * 1000) / 10).toFixed(1).replace('.', ',')
      : '0,0';

  const maxTimelineAmount = Math.max(
    1,
    ...stats.timeline.map((b) => b.totalCents),
  );
  const rawMax = stats.timeline.length > 0 ? maxTimelineAmount : 0;
  const yTicks =
    rawMax > 0
      ? [rawMax, Math.round((rawMax * 2) / 3), Math.round(rawMax / 3), 0]
      : [0, 0, 0, 0];

  const peakBucketKey =
    stats.timeline.reduce<{ key: string; totalCents: number } | null>(
      (best, b) => (!best || b.totalCents > best.totalCents ? b : best),
      null,
    )?.key ?? null;

  return (
    <Screen>
      {/* Top Navigation Header */}
      <View className="flex-row items-center justify-between gap-gutter-sm px-gutter-md pt-gutter-md pb-gutter-md border-b border-border">
        <View className="flex-row items-center gap-gutter-xs flex-1 min-w-0">
          <IconButton onPress={() => router.back()} accessibilityLabel="Retour au groupe">
            <ArrowLeft size={22} color={COLORS.onSurfaceMuted} strokeWidth={ICON_STROKE_WIDTH} />
          </IconButton>
          <View className="flex-1 min-w-0">
            <Text numberOfLines={1} className="font-headline text-headline-md text-on-background">
              Statistiques
            </Text>
            <Text numberOfLines={1} className="font-body text-body-sm text-on-surface-muted">
              {detail.group.name}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={handleExportCsv}
          accessibilityRole="button"
          accessibilityLabel="Exporter CSV"
          className="flex-row items-center gap-1.5 rounded-DEFAULT border border-border bg-surface px-gutter-md py-gutter-sm active:opacity-75"
        >
          <FileSpreadsheet size={15} color={COLORS.onSurface} strokeWidth={ICON_STROKE_WIDTH} />
          <Text className="font-label text-label-sm text-on-surface">CSV</Text>
        </Pressable>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-section px-gutter-lg pt-gutter-lg pb-gutter-2xl"
      >
        {/* Segmented Time Filter */}
        <View className="flex-row bg-surface border border-border rounded-DEFAULT p-gutter-xs gap-gutter-xs">
          {PERIOD_TABS.map((tab) => {
            const selected = period === tab.period;
            return (
              <Pressable
                key={tab.period}
                onPress={() => {
                  hapticLight();
                  setPeriod(tab.period);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                className={`flex-1 rounded-sm py-gutter-xs px-gutter-sm items-center justify-center border ${
                  selected ? 'bg-background border-border' : 'border-transparent'
                }`}
              >
                <Text
                  numberOfLines={1}
                  className={`font-label text-label-sm ${
                    selected ? 'text-primary' : 'text-on-surface-muted'
                  }`}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Top KPI 2x2 Grid */}
        <View className="border border-border bg-surface">
          <View className="flex-row border-b border-border">
            <View className="flex-1 p-gutter-md gap-gutter-xs border-r border-border">
              <Text className="font-body text-body-sm text-on-surface-muted">
                Total du groupe
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                className="font-mono text-[22px] leading-[28px] text-on-surface"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {formatCents(stats.totalCents, currency)}
              </Text>
              <Text
                numberOfLines={1}
                className="font-label text-label-sm text-on-surface-muted"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {stats.expenseCount} {stats.expenseCount > 1 ? 'opérations' : 'opération'} ·{' '}
                {detail.members.length} pers.
              </Text>
            </View>

            <View className="flex-1 p-gutter-md gap-gutter-xs">
              <Text className="font-body text-body-sm text-on-surface-muted">
                {stats.myConsumedCents !== null ? 'Votre part réelle' : 'Moy. / personne'}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                className="font-mono text-[22px] leading-[28px] text-on-surface"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {formatCents(
                  stats.myConsumedCents !== null
                    ? stats.myConsumedCents
                    : stats.averagePerMemberCents,
                  currency,
                )}
              </Text>
              <Text
                numberOfLines={1}
                className="font-label text-label-sm text-on-surface-muted"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {stats.myConsumedCents !== null
                  ? `${mySharePercent} % du total`
                  : `${detail.members.length} participants`}
              </Text>
            </View>
          </View>

          <View className="flex-row">
            <View className="flex-1 p-gutter-md gap-gutter-xs border-r border-border">
              <Text className="font-body text-body-sm text-on-surface-muted">
                Moyenne par jour
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                className="font-mono text-[22px] leading-[28px] text-on-surface"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {formatCents(stats.averagePerDayCents, currency)}
              </Text>
              <Text
                numberOfLines={1}
                className="font-label text-label-sm text-on-surface-muted"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                Sur {stats.daySpan} {stats.daySpan > 1 ? 'jours' : 'jour'}
              </Text>
            </View>

            <View className="flex-1 p-gutter-md gap-gutter-xs">
              <Text className="font-body text-body-sm text-on-surface-muted">
                Votre solde net
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                className={`font-mono text-[22px] leading-[28px] ${
                  myBalance
                    ? myBalance.balanceCents > 0
                      ? 'text-positive'
                      : myBalance.balanceCents < 0
                        ? 'text-negative'
                        : 'text-on-surface'
                    : 'text-on-surface-muted'
                }`}
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {myBalance
                  ? formatCents(myBalance.balanceCents, currency, { signed: true })
                  : '—'}
              </Text>
              <Text numberOfLines={1} className="font-label text-label-sm text-on-surface-muted">
                {myBalance ? getBalanceCaption(myBalance.balanceCents, true) : 'Aucun profil'}
              </Text>
            </View>
          </View>
        </View>

        {/* Évolution des dépenses */}
        <View className="border border-border bg-surface p-gutter-lg gap-gutter-lg">
          <View className="flex-row items-baseline justify-between gap-gutter-sm">
            <Text className="font-headline text-headline-md text-on-surface">
              Évolution des dépenses
            </Text>
            <Text className="font-label text-label-sm text-on-surface-muted">
              {stats.timelineGranularity === 'day' ? 'Par jour' : 'Par mois'}
            </Text>
          </View>

          {stats.timeline.length === 0 ? (
            <Text className="font-body text-body-sm text-on-surface-muted py-gutter-md text-center">
              Aucune dépense sur cette période.
            </Text>
          ) : (
            <View className="flex-row gap-gutter-sm items-stretch h-[196px]">
              {/* Y-Axis */}
              <View className="justify-between items-end pb-[26px] shrink-0">
                {yTicks.map((val, idx) => (
                  <Text
                    key={idx}
                    className="font-mono text-[11px] leading-[14px] text-on-surface-muted"
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {formatCents(val, currency)}
                  </Text>
                ))}
              </View>

              {/* Plot Area + Scrollable Bars */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                className="flex-1"
                contentContainerClassName="flex-grow"
              >
                <View className="flex-1 min-w-full flex-col">
                  <View className="relative flex-1 border-b border-border justify-end">
                    <View className="absolute inset-x-0 top-0 border-t border-border" />
                    <View className="absolute inset-x-0 top-1/3 border-t border-border" />
                    <View className="absolute inset-x-0 top-2/3 border-t border-border" />

                    <View className="flex-row items-end justify-around h-full px-gutter-sm gap-gutter-md">
                      {stats.timeline.map((bucket) => {
                        const isPeak = bucket.key === peakBucketKey && bucket.totalCents > 0;
                        const barHeight = Math.max(
                          4,
                          Math.round((bucket.totalCents / maxTimelineAmount) * 136),
                        );
                        return (
                          <View
                            key={bucket.key}
                            className="items-center justify-end gap-1 min-w-[54px] h-full"
                          >
                            <Text
                              className={`font-mono text-[11px] leading-[14px] ${
                                isPeak ? 'text-primary' : 'text-on-surface-muted'
                              }`}
                              style={{ fontVariant: ['tabular-nums'] }}
                            >
                              {formatCents(bucket.totalCents, currency)}
                            </Text>
                            <View
                              style={{
                                height: barHeight,
                                width: 32,
                                backgroundColor: isPeak ? COLORS.primary : COLORS.chartSlate,
                              }}
                            />
                          </View>
                        );
                      })}
                    </View>
                  </View>

                  <View className="flex-row justify-around px-gutter-sm gap-gutter-md pt-gutter-xs">
                    {stats.timeline.map((bucket) => {
                      const isPeak = bucket.key === peakBucketKey && bucket.totalCents > 0;
                      return (
                        <Text
                          key={bucket.key}
                          className={`min-w-[54px] text-center font-label text-label-sm ${
                            isPeak ? 'text-primary' : 'text-on-surface-muted'
                          }`}
                        >
                          {bucket.label}
                        </Text>
                      );
                    })}
                  </View>
                </View>
              </ScrollView>
            </View>
          )}
        </View>

        {/* Répartition par catégorie */}
        <View className="border border-border bg-surface p-gutter-lg gap-gutter-lg">
          <View className="flex-row items-baseline justify-between gap-gutter-sm">
            <Text className="font-headline text-headline-md text-on-surface">
              Répartition par catégorie
            </Text>
            <Text className="font-label text-label-sm text-on-surface-muted">
              {stats.byCategory.length} {stats.byCategory.length > 1 ? 'postes' : 'poste'}
            </Text>
          </View>

          {stats.byCategory.length === 0 ? (
            <Text className="font-body text-body-sm text-on-surface-muted py-gutter-sm text-center">
              Aucune catégorie sur cette période.
            </Text>
          ) : (
            <View className="gap-gutter-lg">
              {stats.byCategory.map((cat, idx) => {
                const toneColor = BAR_TONES[Math.min(idx, BAR_TONES.length - 1)] ?? COLORS.chartSlate;
                const pctText = cat.percentage.toFixed(1).replace('.', ',');
                return (
                  <View key={cat.category} className="gap-gutter-sm">
                    <View className="flex-row items-baseline justify-between gap-gutter-sm">
                      <View className="flex-row items-center gap-gutter-sm flex-1 min-w-0">
                        <CategoryIcon category={cat.category} size={14} color={toneColor} />
                        <Text numberOfLines={1} className="font-title text-title-sm text-on-surface">
                          {cat.labelFr}
                        </Text>
                      </View>
                      <View className="flex-row items-baseline gap-gutter-xs shrink-0">
                        <MonoAmount className="text-title-sm text-on-surface">
                          {formatCents(cat.totalCents, currency)}
                        </MonoAmount>
                        <Text
                          className="font-mono text-label-sm text-on-surface-muted"
                          style={{ fontVariant: ['tabular-nums'] }}
                        >
                          ({pctText} %)
                        </Text>
                      </View>
                    </View>
                    <View className="w-full h-1 bg-border">
                      <View
                        className="h-full"
                        style={{
                          width: `${Math.max(2, cat.percentage)}%`,
                          backgroundColor: toneColor,
                        }}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Contribution par participant */}
        <View className="gap-gutter-md">
          <View className="flex-row items-baseline justify-between gap-gutter-sm">
            <Text className="font-headline text-headline-md text-on-background">
              Contribution par participant
            </Text>
            <Text className="font-label text-label-sm text-on-surface-muted">
              {stats.byMember.length}{' '}
              {stats.byMember.length > 1 ? 'participants' : 'participant'}
            </Text>
          </View>

          <View className="border border-border bg-surface">
            {stats.byMember.map((ms, idx) => {
              const overallBalance = balanceByMemberId.get(ms.member.id) ?? ms.netCents;
              const statusText = getBalanceCaption(overallBalance, ms.member.isMe);
              return (
                <React.Fragment key={ms.member.id}>
                  {idx > 0 ? <HairlineDivider /> : null}
                  <View className="px-gutter-lg py-gutter-md gap-gutter-xs">
                    <View className="flex-row items-baseline justify-between gap-gutter-sm">
                      <Text
                        numberOfLines={1}
                        className="font-title text-title-md text-on-surface flex-1 min-w-0"
                      >
                        {formatMemberDisplayName(ms.member)}
                      </Text>
                      <MonoAmount
                        className={`text-mono-amount ${
                          overallBalance > 0
                            ? 'text-positive'
                            : overallBalance < 0
                              ? 'text-negative'
                              : 'text-on-surface-muted'
                        }`}
                      >
                        {formatCents(overallBalance, currency, { signed: true })}
                      </MonoAmount>
                    </View>

                    <View className="flex-row items-baseline justify-between gap-gutter-sm">
                      <Text
                        className="font-mono text-body-sm text-on-surface-muted"
                        style={{ fontVariant: ['tabular-nums'] }}
                      >
                        Avancé {formatCents(ms.paidCents, currency)} · Part{' '}
                        {formatCents(ms.consumedCents, currency)}
                      </Text>
                      <Text className="font-label text-label-sm text-on-surface-muted">
                        {statusText}
                      </Text>
                    </View>
                  </View>
                </React.Fragment>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
