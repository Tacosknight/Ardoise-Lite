import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Check, Share2 } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from 'react-native';
import { HairlineDivider } from '../../../src/components/HairlineDivider';
import { IconButton } from '../../../src/components/IconButton';
import { MonoAmount } from '../../../src/components/MonoAmount';
import { Screen } from '../../../src/components/Screen';
import { Section } from '../../../src/components/Section';
import {
  deleteSettlement,
  getGroupDetail,
  getSettings,
  GroupDetail,
  recordSettlement,
} from '../../../src/db/repositories';
import { calculateSettlements } from '../../../src/domain/balance';
import { formatSettlementSummaryText } from '../../../src/domain/settlementShare';
import {
  formatCents,
  formatMemberDisplayName,
  formatShortDateFr,
} from '../../../src/domain/format';
import { Member, SuggestedTransfer } from '../../../src/domain/types';
import { COLORS, ICON_STROKE_WIDTH } from '../../../src/theme/tokens';
import { hapticSuccess } from '../../../src/utils/haptics';

function getTransferSubtitle(
  transfer: SuggestedTransfer,
  fromMember?: Member,
  toMember?: Member,
): string {
  if (transfer.settlesDebtor && fromMember) {
    return fromMember.isMe
      ? 'Votre solde complet'
      : `Solde complet de ${fromMember.name}`;
  }
  if (transfer.settlesCreditor && toMember) {
    return toMember.isMe
      ? 'Votre solde complet'
      : `Solde complet de ${toMember.name}`;
  }
  return 'Remboursement partiel';
}

export default function SettleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [simplifyDebts, setSimplifyDebts] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!id) return;
    const [groupData, settings] = await Promise.all([
      getGroupDetail(id),
      getSettings(),
    ]);
    if (!groupData) {
      router.replace('/');
      return;
    }
    setDetail(groupData);
    setSimplifyDebts(settings.simplifyDebts);
    setLoading(false);
  }, [id, router]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const suggestedTransfers = useMemo(() => {
    if (!detail) return [];
    return calculateSettlements(detail.members, detail.expenses, {
      simplify: simplifyDebts,
    });
  }, [detail, simplifyDebts]);

  const handleMarkPaid = async (transfer: SuggestedTransfer) => {
    if (!detail || busyKey) return;
    const key = `${transfer.fromMemberId}-${transfer.toMemberId}`;
    setBusyKey(key);
    try {
      await recordSettlement({
        groupId: detail.group.id,
        fromMemberId: transfer.fromMemberId,
        toMemberId: transfer.toMemberId,
        amountCents: transfer.amountCents,
      });
      hapticSuccess();
      await loadData();
    } finally {
      setBusyKey(null);
    }
  };

  const handleUndoSettlement = (settlementId: string, label: string, amountText: string) => {
    Alert.alert(
      'Annuler ce règlement ?',
      `Supprimer le règlement ${label} (${amountText}) et rétablir les soldes ?`,
      [
        { text: 'Conserver', style: 'cancel' },
        {
          text: 'Annuler le règlement',
          style: 'destructive',
          onPress: async () => {
            await deleteSettlement(settlementId);
            await loadData();
          },
        },
      ],
    );
  };

  const handleShareSummary = async () => {
    if (!detail) return;
    const membersMap = new Map(detail.members.map((m) => [m.id, m]));

    const message = formatSettlementSummaryText({
      groupName: detail.group.name,
      currency: detail.group.currency,
      totalExpensesCents: detail.totalExpensesCents,
      transfers: suggestedTransfers,
      membersById: membersMap,
    });

    await Share.share({ message });
  };

  if (loading || !detail) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator color={COLORS.primary} />
      </Screen>
    );
  }

  const memberById = new Map(detail.members.map((m) => [m.id, m]));
  const remainingCount = suggestedTransfers.length;
  const headerSubtitle =
    remainingCount === 0
      ? `${detail.group.name} · Équilibré`
      : `${detail.group.name} · ${remainingCount} ${
          remainingCount > 1 ? 'virements' : 'virement'
        }`;

  return (
    <Screen>
      {/* Contextual Top Header */}
      <View className="flex-row items-center gap-gutter-xs px-gutter-md pt-gutter-md pb-gutter-md">
        <IconButton onPress={() => router.back()} accessibilityLabel="Retour au groupe">
          <ArrowLeft
            size={22}
            color={COLORS.onSurfaceMuted}
            strokeWidth={ICON_STROKE_WIDTH}
          />
        </IconButton>

        <View className="flex-1 min-w-0">
          <Text className="font-headline text-headline-md text-on-background">
            Tout régler
          </Text>
          <Text
            numberOfLines={1}
            className="font-body text-body-sm text-on-surface-muted"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {headerSubtitle}
          </Text>
        </View>
      </View>

      {/* Main Content */}
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-section pt-gutter-sm pb-gutter-xl"
      >
        {/* Section 1: Suggested Transfers */}
        <Section
          title="Remboursements suggérés"
          rightAccessory={
            <Pressable
              onPress={handleShareSummary}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Partager le récapitulatif"
              className="flex-row items-center gap-1 active:opacity-75"
            >
              <Share2
                size={14}
                color={COLORS.primary}
                strokeWidth={ICON_STROKE_WIDTH}
              />
              <Text className="font-label text-label-sm text-primary">Partager</Text>
            </Pressable>
          }
        >
          {suggestedTransfers.length === 0 ? (
            <View className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-lg">
              <View className="flex-1 min-w-0 gap-gutter-xs">
                <Text className="font-title text-title-md text-on-surface">
                  Tous les comptes sont équilibrés
                </Text>
                <Text className="font-body text-body-sm text-on-surface-muted">
                  Aucun virement nécessaire pour ce groupe
                </Text>
              </View>
              <Check
                size={20}
                color={COLORS.positive}
                strokeWidth={ICON_STROKE_WIDTH}
              />
            </View>
          ) : (
            suggestedTransfers.map((transfer, index) => {
              const fromMember = memberById.get(transfer.fromMemberId);
              const toMember = memberById.get(transfer.toMemberId);
              const fromName = fromMember
                ? formatMemberDisplayName(fromMember)
                : 'Inconnu';
              const toName = toMember ? formatMemberDisplayName(toMember) : 'Inconnu';
              const rowKey = `${transfer.fromMemberId}-${transfer.toMemberId}`;

              return (
                <React.Fragment key={rowKey}>
                  {index > 0 ? <HairlineDivider /> : null}
                  <View className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-lg">
                    <View className="flex-1 min-w-0 gap-gutter-xs">
                      <Text
                        numberOfLines={1}
                        ellipsizeMode="tail"
                        className="font-title text-title-md text-on-surface"
                      >
                        {fromName} → {toName}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="font-body text-body-sm text-on-surface-muted"
                      >
                        {getTransferSubtitle(transfer, fromMember, toMember)}
                      </Text>
                    </View>

                    <View className="items-end gap-gutter-sm shrink-0">
                      <MonoAmount className="text-on-surface">
                        {formatCents(transfer.amountCents, detail.group.currency)}
                      </MonoAmount>

                      <Pressable
                        onPress={() => handleMarkPaid(transfer)}
                        disabled={busyKey !== null}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel={`Marquer payé ${fromName} vers ${toName}`}
                        className="rounded-full border border-primary px-gutter-md py-gutter-xs items-center justify-center active:opacity-75"
                        style={{ opacity: busyKey === rowKey ? 0.5 : 1 }}
                      >
                        <Text className="font-label text-label-sm text-primary">
                          Marquer payé
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                </React.Fragment>
              );
            })
          )}
        </Section>

        {/* Section 2: Recently Settled */}
        <Section title="Déjà réglés">
          {detail.settlements.length === 0 ? (
            <View className="px-gutter-lg py-gutter-lg">
              <Text className="font-body text-body-sm text-on-surface-muted">
                Aucun remboursement enregistré pour le moment
              </Text>
            </View>
          ) : (
            detail.settlements.map((settlement, index) => {
              const fromMember = memberById.get(settlement.paidById);
              const toId = settlement.splits[0]?.memberId;
              const toMember = toId ? memberById.get(toId) : undefined;
              const fromName = fromMember
                ? formatMemberDisplayName(fromMember)
                : 'Inconnu';
              const toName = toMember ? formatMemberDisplayName(toMember) : 'Inconnu';
              const label = `${fromName} → ${toName}`;
              const amountText = formatCents(
                settlement.amountCents,
                detail.group.currency,
              );

              return (
                <React.Fragment key={settlement.id}>
                  {index > 0 ? <HairlineDivider /> : null}
                  <Pressable
                    onPress={() =>
                      handleUndoSettlement(settlement.id, label, amountText)
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Annuler le règlement ${label}`}
                    className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-lg active:opacity-75"
                  >
                    <View className="flex-1 min-w-0 gap-gutter-xs">
                      <Text
                        numberOfLines={1}
                        ellipsizeMode="tail"
                        className="font-title text-title-md text-on-surface"
                        style={{ opacity: 0.8 }}
                      >
                        {label}
                      </Text>
                      <Text className="font-body text-body-sm text-on-surface-muted">
                        Payé le {formatShortDateFr(settlement.date)} · Toucher pour annuler
                      </Text>
                    </View>

                    <View className="items-end gap-gutter-xs shrink-0">
                      <MonoAmount className="text-on-surface-muted">
                        {amountText}
                      </MonoAmount>
                      <View className="flex-row items-center gap-gutter-xs">
                        <Check
                          size={15}
                          color={COLORS.positive}
                          strokeWidth={1.75}
                        />
                        <Text className="font-label text-label-sm text-positive">
                          Réglé
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                </React.Fragment>
              );
            })
          )}
        </Section>
      </ScrollView>
    </Screen>
  );
}
