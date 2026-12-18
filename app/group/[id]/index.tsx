import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  BarChart3,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  MoreHorizontal,
  Pencil,
  Repeat,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { CategoryIcon } from '../../../src/components/CategoryIcon';
import { FloatingActionButton } from '../../../src/components/FloatingActionButton';
import { HairlineDivider } from '../../../src/components/HairlineDivider';
import { IconButton } from '../../../src/components/IconButton';
import { ModalSheet } from '../../../src/components/ModalSheet';
import { MonoAmount } from '../../../src/components/MonoAmount';
import { Screen } from '../../../src/components/Screen';
import { Section } from '../../../src/components/Section';
import {
  getGroupDetail,
  GroupDetail,
  processDueRecurringExpenses,
} from '../../../src/db/repositories';
import {
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  getCategoryMeta,
} from '../../../src/domain/categories';
import {
  formatCents,
  formatMemberDisplayName,
  formatRelativeDateFr,
  getBalanceCaption,
} from '../../../src/domain/format';
import { getExpensePayers, Member, MemberBalance } from '../../../src/domain/types';
import { exportGroupToCsv } from '../../../src/services/csvExport';
import { COLORS, ICON_STROKE_WIDTH } from '../../../src/theme/tokens';
import { hapticLight } from '../../../src/utils/haptics';

const MAX_COLLAPSED_BALANCES = 6;

export default function GroupDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [balancesExpanded, setBalancesExpanded] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<ExpenseCategory | 'all'>('all');
  const [optionsOpen, setOptionsOpen] = useState(false);

  const loadGroup = useCallback(async () => {
    if (!id) return;
    await processDueRecurringExpenses(id);
    const data = await getGroupDetail(id);
    if (!data) {
      router.replace('/');
      return;
    }
    setDetail(data);
    setLoading(false);
  }, [id, router]);

  useFocusEffect(
    useCallback(() => {
      loadGroup();
    }, [loadGroup]),
  );

  const handleExportCsv = async () => {
    if (!detail) return;
    setOptionsOpen(false);
    try {
      await exportGroupToCsv(detail);
    } catch (error) {
      Alert.alert(
        'Export impossible',
        error instanceof Error ? error.message : 'Erreur lors de la génération du CSV.',
      );
    }
  };

  if (loading || !detail) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator color={COLORS.primary} />
      </Screen>
    );
  }

  const memberById = new Map(detail.members.map((m) => [m.id, m]));
  const canCollapse = detail.balances.length > MAX_COLLAPSED_BALANCES;
  const visibleBalances =
    canCollapse && !balancesExpanded
      ? detail.balances.slice(0, MAX_COLLAPSED_BALANCES)
      : detail.balances;

  const expenseCount = detail.regularExpenses.length;
  const categoryCounts = new Map<ExpenseCategory, number>();
  for (const exp of detail.regularExpenses) {
    const cat = exp.category ?? 'other';
    categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
  }
  const activeCategories = EXPENSE_CATEGORIES.filter((c) => (categoryCounts.get(c.id) ?? 0) > 0);
  const effectiveFilter =
    categoryFilter !== 'all' && (categoryCounts.get(categoryFilter) ?? 0) > 0
      ? categoryFilter
      : 'all';
  const filteredExpenses =
    effectiveFilter === 'all'
      ? detail.regularExpenses
      : detail.regularExpenses.filter((e) => (e.category ?? 'other') === effectiveFilter);

  return (
    <Screen>
      {/* Contextual Top Header */}
      <View className="flex-row items-center justify-between gap-gutter-sm px-gutter-md pt-gutter-md pb-gutter-md">
        <View className="flex-row items-center gap-gutter-xs flex-1 min-w-0">
          <IconButton
            onPress={() => router.back()}
            accessibilityLabel="Retour aux groupes"
          >
            <ArrowLeft
              size={22}
              color={COLORS.onSurfaceMuted}
              strokeWidth={ICON_STROKE_WIDTH}
            />
          </IconButton>

          <View className="flex-1 min-w-0">
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              className="font-headline text-headline-md text-on-background"
            >
              {detail.group.name}
            </Text>
            <Text
              numberOfLines={1}
              className="font-body text-body-sm text-on-surface-muted"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {detail.members.length}{' '}
              {detail.members.length > 1 ? 'personnes' : 'personne'} · Total{' '}
              {formatCents(detail.totalExpensesCents, detail.group.currency)}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-gutter-xs shrink-0">
          <IconButton
            onPress={() => router.push(`/group/${detail.group.id}/stats`)}
            accessibilityLabel="Statistiques du groupe"
          >
            <BarChart3
              size={20}
              color={COLORS.onSurfaceMuted}
              strokeWidth={ICON_STROKE_WIDTH}
            />
          </IconButton>

          <IconButton
            onPress={() => setOptionsOpen(true)}
            accessibilityLabel="Options du groupe"
          >
            <MoreHorizontal
              size={22}
              color={COLORS.onSurfaceMuted}
              strokeWidth={ICON_STROKE_WIDTH}
            />
          </IconButton>
        </View>
      </View>

      {/* Main Content: Balances & Expense List */}
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-section pt-gutter-sm pb-dock-clearance"
      >
        {/* Section 1: Balances */}
        <Section
          title="Équilibres"
          rightAccessory={
            <Pressable
              onPress={() => router.push(`/group/${detail.group.id}/settle`)}
              hitSlop={10}
              className="active:opacity-75"
            >
              <Text className="font-label text-label-sm text-primary">Tout régler</Text>
            </Pressable>
          }
        >
          {visibleBalances.map((item, index) => {
            const amountColor =
              item.balanceCents > 0
                ? 'text-positive'
                : item.balanceCents < 0
                  ? 'text-negative'
                  : 'text-on-surface-muted';

            return (
              <React.Fragment key={item.memberId}>
                {index > 0 ? <HairlineDivider /> : null}
                <View className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md">
                  <View className="flex-1 min-w-0 gap-gutter-xs">
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      className="font-title text-title-md text-on-surface"
                    >
                      {formatMemberDisplayName(item.member)}
                    </Text>
                    <Text
                      className="font-body text-body-sm text-on-surface-muted"
                      style={{ fontVariant: ['tabular-nums'] }}
                    >
                      Payé{' '}
                      {formatCents(item.totalExpensesPaidCents, detail.group.currency)}
                    </Text>
                  </View>

                  <View className="items-end gap-gutter-xs shrink-0">
                    <MonoAmount className={amountColor}>
                      {formatCents(item.balanceCents, detail.group.currency, {
                        signed: true,
                      })}
                    </MonoAmount>
                    <Text className="font-label text-label-sm text-on-surface-muted">
                      {getBalanceCaption(item.balanceCents, item.member.isMe)}
                    </Text>
                  </View>
                </View>
              </React.Fragment>
            );
          })}

          {canCollapse ? (
            <>
              <HairlineDivider />
              <Pressable
                onPress={() => setBalancesExpanded((prev) => !prev)}
                className="flex-row items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-md active:opacity-75"
              >
                <Text className="font-label text-label-sm text-on-surface-muted">
                  {balancesExpanded
                    ? 'Réduire la liste'
                    : `Afficher les ${detail.balances.length} participants`}
                </Text>
                {balancesExpanded ? (
                  <ChevronUp
                    size={16}
                    color={COLORS.onSurfaceMuted}
                    strokeWidth={ICON_STROKE_WIDTH}
                  />
                ) : (
                  <ChevronDown
                    size={16}
                    color={COLORS.onSurfaceMuted}
                    strokeWidth={ICON_STROKE_WIDTH}
                  />
                )}
              </Pressable>
            </>
          ) : null}
        </Section>

        {/* Section 2: Expense List */}
        <Section
          title="Dépenses"
          boxed={false}
          rightAccessory={
            <Text
              className="font-label text-label-sm text-on-surface-muted"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {filteredExpenses.length}{' '}
              {filteredExpenses.length > 1 ? 'opérations' : 'opération'}
            </Text>
          }
        >
          {activeCategories.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="px-gutter-lg gap-gutter-sm"
            >
              <Pressable
                onPress={() => {
                  hapticLight();
                  setCategoryFilter('all');
                }}
                className={`rounded-full border px-gutter-md py-1 ${
                  effectiveFilter === 'all'
                    ? 'bg-surface border-primary'
                    : 'bg-surface/60 border-border'
                }`}
              >
                <Text
                  className={`font-label text-label-sm ${
                    effectiveFilter === 'all' ? 'text-primary' : 'text-on-surface-muted'
                  }`}
                >
                  Toutes ({expenseCount})
                </Text>
              </Pressable>

              {activeCategories.map((cat) => {
                const selected = effectiveFilter === cat.id;
                const count = categoryCounts.get(cat.id) ?? 0;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => {
                      hapticLight();
                      setCategoryFilter((prev) => (prev === cat.id ? 'all' : cat.id));
                    }}
                    className={`flex-row items-center gap-1.5 rounded-full border px-gutter-md py-1 ${
                      selected
                        ? 'bg-surface border-primary'
                        : 'bg-surface/60 border-border'
                    }`}
                  >
                    <CategoryIcon
                      category={cat.id}
                      size={13}
                      color={selected ? COLORS.primary : COLORS.onSurfaceMuted}
                    />
                    <Text
                      className={`font-label text-label-sm ${
                        selected ? 'text-primary' : 'text-on-surface-muted'
                      }`}
                    >
                      {cat.shortLabelFr} ({count})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <View className="border-y border-border bg-surface">
          {filteredExpenses.length === 0 ? (
            <View className="px-gutter-lg py-gutter-xl items-center gap-gutter-xs">
              <Text className="font-title text-title-sm text-on-surface-muted">
                Aucune dépense enregistrée
              </Text>
              <Text className="font-body text-body-sm text-on-surface-muted text-center">
                Ajoutez une première dépense pour calculer les soldes.
              </Text>
            </View>
          ) : (
            filteredExpenses.map((expense, index) => {
              const payers = getExpensePayers(expense);
              const payerNames = payers.map((p) => {
                const m = memberById.get(p.memberId);
                return m ? formatMemberDisplayName(m) : 'Inconnu';
              });
              const payerLabel =
                payerNames.length <= 2
                  ? payerNames.join(' + ')
                  : `${payerNames[0]} +${payerNames.length - 1}`;
              const partsCount = expense.splits.length;
              const categoryMeta = getCategoryMeta(expense.category);

              return (
                <React.Fragment key={expense.id}>
                  {index > 0 ? <HairlineDivider /> : null}
                  <Pressable
                    onPress={() =>
                      router.push(`/group/${detail.group.id}/expense/${expense.id}`)
                    }
                    className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-lg active:opacity-75"
                  >
                    <View className="h-9 w-9 rounded-sm bg-background border border-border items-center justify-center shrink-0">
                      <CategoryIcon
                        category={categoryMeta.id}
                        size={16}
                        color={categoryMeta.id === 'other' ? COLORS.onSurfaceMuted : categoryMeta.color}
                      />
                    </View>

                    <View className="flex-1 min-w-0 gap-gutter-xs">
                      <Text
                        numberOfLines={1}
                        ellipsizeMode="tail"
                        className="font-title text-title-md text-on-surface"
                      >
                        {expense.title}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="font-body text-body-sm text-on-surface-muted"
                      >
                        Payé par {payerLabel} · {formatRelativeDateFr(expense.date)}
                        {expense.recurringRuleId ? ' · ↻ Récurrente' : ''}
                      </Text>
                    </View>

                    <View className="items-end gap-gutter-xs shrink-0">
                      <MonoAmount className="text-on-surface">
                        {formatCents(expense.amountCents, detail.group.currency)}
                      </MonoAmount>
                      {expense.originalCurrency &&
                      expense.originalCurrency !== detail.group.currency &&
                      expense.originalAmountCents != null ? (
                        <Text
                          className="font-mono text-label-sm text-on-surface-muted"
                          style={{ fontVariant: ['tabular-nums'] }}
                        >
                          {formatCents(expense.originalAmountCents, expense.originalCurrency)}
                        </Text>
                      ) : (
                        <Text
                          className="font-label text-label-sm text-on-surface-muted"
                          style={{ fontVariant: ['tabular-nums'] }}
                        >
                          {partsCount} {partsCount > 1 ? 'parts' : 'part'}
                        </Text>
                      )}
                    </View>
                  </Pressable>
                </React.Fragment>
              );
            })
          )}
          </View>
        </Section>
      </ScrollView>

      {/* Bottom Floating Primary Action */}
      <FloatingActionButton
        label="Ajouter une dépense"
        showPlusIcon
        onPress={() => router.push(`/group/${detail.group.id}/expense/new`)}
      />

      {/* Group Options Sheet */}
      <ModalSheet
        visible={optionsOpen}
        title="Options du groupe"
        onClose={() => setOptionsOpen(false)}
      >
        <Pressable
          onPress={() => {
            setOptionsOpen(false);
            router.push(`/group/${detail.group.id}/recurring`);
          }}
          className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
        >
          <View className="flex-1 min-w-0 gap-gutter-xs">
            <Text className="font-title text-title-md text-on-surface">
              Dépenses récurrentes
            </Text>
            <Text className="font-body text-body-sm text-on-surface-muted">
              Loyer, abonnements et charges automatiques
            </Text>
          </View>
          <Repeat
            size={18}
            color={COLORS.onSurfaceMuted}
            strokeWidth={ICON_STROKE_WIDTH}
          />
        </Pressable>

        <HairlineDivider />

        <Pressable
          onPress={() => {
            setOptionsOpen(false);
            router.push(`/group/${detail.group.id}/edit`);
          }}
          className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
        >
          <View className="flex-1 min-w-0 gap-gutter-xs">
            <Text className="font-title text-title-md text-on-surface">
              Modifier le groupe
            </Text>
            <Text className="font-body text-body-sm text-on-surface-muted">
              Nom, devise, participants ou suppression
            </Text>
          </View>
          <Pencil
            size={18}
            color={COLORS.onSurfaceMuted}
            strokeWidth={ICON_STROKE_WIDTH}
          />
        </Pressable>

        <HairlineDivider />

        <Pressable
          onPress={handleExportCsv}
          className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
        >
          <View className="flex-1 min-w-0 gap-gutter-xs">
            <Text className="font-title text-title-md text-on-surface">
              Exporter en CSV
            </Text>
            <Text className="font-body text-body-sm text-on-surface-muted">
              Partager les dépenses de ce groupe (.csv)
            </Text>
          </View>
          <FileSpreadsheet
            size={18}
            color={COLORS.onSurfaceMuted}
            strokeWidth={ICON_STROKE_WIDTH}
          />
        </Pressable>
      </ModalSheet>
    </Screen>
  );
}
