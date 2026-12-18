import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Plus, Repeat, Trash2 } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { CategoryIcon } from '../../../src/components/CategoryIcon';
import { HairlineDivider } from '../../../src/components/HairlineDivider';
import { IconButton } from '../../../src/components/IconButton';
import { MonoAmount } from '../../../src/components/MonoAmount';
import { Screen } from '../../../src/components/Screen';
import { Section } from '../../../src/components/Section';
import { ToggleSwitch } from '../../../src/components/ToggleSwitch';
import {
  deleteRecurringExpense,
  getGroupDetail,
  GroupDetail,
  listRecurringExpenses,
  toggleRecurringExpense,
} from '../../../src/db/repositories';
import { getCategoryMeta } from '../../../src/domain/categories';
import { formatCents, formatDateRowFr, formatMemberDisplayName } from '../../../src/domain/format';
import { getRecurrenceFrequencyMeta } from '../../../src/domain/recurrence';
import { getExpensePayers, RecurringExpense } from '../../../src/domain/types';
import { COLORS, ICON_STROKE_WIDTH } from '../../../src/theme/tokens';
import { hapticLight, hapticSuccess } from '../../../src/utils/haptics';

export default function RecurringExpensesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [rules, setRules] = useState<RecurringExpense[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [groupDetail, recurringList] = await Promise.all([
        getGroupDetail(id),
        listRecurringExpenses(id),
      ]);
      setDetail(groupDetail);
      setRules(recurringList);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleToggle = async (rule: RecurringExpense, nextActive: boolean) => {
    hapticLight();
    await toggleRecurringExpense(rule.id, nextActive);
    await load();
  };

  const handleDelete = (rule: RecurringExpense) => {
    Alert.alert(
      'Supprimer la récurrence',
      `Supprimer la règle « ${rule.title} » ? Les dépenses déjà créées seront conservées.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            await deleteRecurringExpense(rule.id);
            hapticSuccess();
            await load();
          },
        },
      ],
    );
  };

  if (loading || !detail) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator color={COLORS.primary} />
      </Screen>
    );
  }

  const memberById = new Map(detail.members.map((m) => [m.id, m]));

  return (
    <Screen>
      {/* Header */}
      <View className="flex-row items-center justify-between gap-gutter-sm px-gutter-md pt-gutter-md pb-gutter-md">
        <View className="flex-row items-center gap-gutter-xs flex-1 min-w-0">
          <IconButton onPress={() => router.back()} accessibilityLabel="Retour au groupe">
            <ArrowLeft size={22} color={COLORS.onSurfaceMuted} strokeWidth={ICON_STROKE_WIDTH} />
          </IconButton>
          <View className="flex-1 min-w-0">
            <Text numberOfLines={1} className="font-headline text-headline-md text-on-background">
              Dépenses récurrentes
            </Text>
            <Text numberOfLines={1} className="font-body text-body-sm text-on-surface-muted">
              {detail.group.name}
            </Text>
          </View>
        </View>

        <IconButton
          onPress={() =>
            router.push(`/group/${detail.group.id}/expense/new?defaultFreq=monthly`)
          }
          accessibilityLabel="Nouvelle dépense récurrente"
        >
          <Plus size={22} color={COLORS.primary} strokeWidth={ICON_STROKE_WIDTH} />
        </IconButton>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-section pt-gutter-xs pb-gutter-2xl"
      >
        <Section
          title="Règles actives et en pause"
          rightAccessory={
            <Text className="font-label text-label-sm text-on-surface-muted">
              {rules.length} {rules.length > 1 ? 'règles' : 'règle'}
            </Text>
          }
        >
          {rules.length === 0 ? (
            <View className="px-gutter-lg py-gutter-xl items-center gap-gutter-sm">
              <Repeat size={28} color={COLORS.onSurfaceMuted} strokeWidth={ICON_STROKE_WIDTH} />
              <Text className="font-title text-title-sm text-on-surface-muted text-center">
                Aucune dépense récurrente
              </Text>
              <Text className="font-body text-body-sm text-on-surface-muted text-center">
                Automatisez un loyer, un abonnement ou des charges fixes : les échéances sont générées hors-ligne dès qu’elles arrivent à terme.
              </Text>
              <Pressable
                onPress={() =>
                  router.push(`/group/${detail.group.id}/expense/new?defaultFreq=monthly`)
                }
                className="mt-gutter-sm rounded-DEFAULT bg-primary px-gutter-lg py-gutter-sm active:opacity-80"
              >
                <Text className="font-label text-label-sm text-on-primary">
                  Créer une récurrence
                </Text>
              </Pressable>
            </View>
          ) : (
            rules.map((rule, idx) => {
              const catMeta = getCategoryMeta(rule.category);
              const freqMeta = getRecurrenceFrequencyMeta(rule.frequency);
              const payers = getExpensePayers(rule);
              const payerNames = payers.map((p) => {
                const m = memberById.get(p.memberId);
                return m ? formatMemberDisplayName(m) : 'Inconnu';
              });
              const payerLabel =
                payerNames.length <= 2
                  ? payerNames.join(' + ')
                  : `${payerNames[0]} +${payerNames.length - 1}`;

              return (
                <React.Fragment key={rule.id}>
                  {idx > 0 ? <HairlineDivider /> : null}
                  <View
                    className="px-gutter-lg py-gutter-md gap-gutter-sm"
                    style={{ opacity: rule.isActive ? 1 : 0.6 }}
                  >
                    <View className="flex-row items-center justify-between gap-gutter-md">
                      <Pressable
                        onPress={() =>
                          router.push(`/group/${detail.group.id}/expense/new?ruleId=${rule.id}`)
                        }
                        className="flex-row items-center gap-gutter-md flex-1 min-w-0 active:opacity-75"
                      >
                        <View className="h-9 w-9 rounded-sm bg-background border border-border items-center justify-center shrink-0">
                          <CategoryIcon
                            category={catMeta.id}
                            size={16}
                            color={catMeta.id === 'other' ? COLORS.onSurfaceMuted : catMeta.color}
                          />
                        </View>
                        <View className="flex-1 min-w-0 gap-0.5">
                          <Text
                            numberOfLines={1}
                            className="font-title text-title-md text-on-surface"
                          >
                            {rule.title}
                          </Text>
                          <Text
                            numberOfLines={1}
                            className="font-body text-body-sm text-on-surface-muted"
                          >
                            {freqMeta.labelFr} · Payé par {payerLabel}
                          </Text>
                        </View>
                      </Pressable>

                      <MonoAmount className="text-on-surface shrink-0">
                        {formatCents(rule.amountCents, detail.group.currency)}
                      </MonoAmount>
                    </View>

                    <View className="flex-row items-center justify-between gap-gutter-sm pl-[48px]">
                      <Text className="font-label text-label-sm text-on-surface-muted">
                        {rule.isActive
                          ? `Prochaine : ${formatDateRowFr(rule.nextDueDate)}`
                          : 'En pause'}
                      </Text>

                      <View className="flex-row items-center gap-gutter-md">
                        <Pressable
                          onPress={() => handleDelete(rule)}
                          hitSlop={8}
                          accessibilityLabel={`Supprimer ${rule.title}`}
                          className="p-1 active:opacity-75"
                        >
                          <Trash2
                            size={16}
                            color={COLORS.negative}
                            strokeWidth={ICON_STROKE_WIDTH}
                          />
                        </Pressable>

                        <ToggleSwitch
                          value={rule.isActive}
                          onValueChange={(next) => handleToggle(rule, next)}
                          accessibilityLabel={`Activer ${rule.title}`}
                        />
                      </View>
                    </View>
                  </View>
                </React.Fragment>
              );
            })
          )}
        </Section>
      </ScrollView>
    </Screen>
  );
}
