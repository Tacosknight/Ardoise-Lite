import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { Settings } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { FloatingActionButton } from '../src/components/FloatingActionButton';
import { HairlineDivider } from '../src/components/HairlineDivider';
import { IconButton } from '../src/components/IconButton';
import { MonoAmount } from '../src/components/MonoAmount';
import { Screen } from '../src/components/Screen';
import { listGroupsWithSummaries } from '../src/db/repositories';
import {
  formatCents,
  formatRelativeDateFr,
  getBalanceCaption,
} from '../src/domain/format';
import { GroupSummary } from '../src/domain/types';
import { hasOnboardingBeenSeen } from '../src/services/onboarding';
import { COLORS, ICON_STROKE_WIDTH } from '../src/theme/tokens';

export default function HomeScreen() {
  const router = useRouter();
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [loaded, setLoaded] = useState(false);

  const shouldShowOnboarding = !hasOnboardingBeenSeen();

  useFocusEffect(
    useCallback(() => {
      if (shouldShowOnboarding) return;
      let active = true;
      listGroupsWithSummaries()
        .then((data) => {
          if (active) {
            setGroups(data);
            setLoaded(true);
          }
        })
        .catch(() => {
          if (active) setLoaded(true);
        });
      return () => {
        active = false;
      };
    }, [shouldShowOnboarding]),
  );

  if (shouldShowOnboarding) {
    return <Redirect href="/onboarding" />;
  }

  return (
    <Screen>
      {/* Minimal Top Header */}
      <View className="flex-row items-center justify-between px-gutter-lg pt-gutter-xl pb-gutter-lg">
        <View className="flex-row items-baseline gap-gutter-sm">
          <Image
            source={require('../logo_titre.png')}
            style={{ width: 131, height: 30 }}
            resizeMode="contain"
            accessibilityLabel="Ardoise Lite"
          />
          <Text className="font-label text-label-sm text-on-surface-muted uppercase tracking-wider">
            Lite
          </Text>
        </View>

        <IconButton
          onPress={() => router.push('/settings')}
          accessibilityLabel="Paramètres"
        >
          <Settings
            size={22}
            color={COLORS.onSurfaceMuted}
            strokeWidth={ICON_STROKE_WIDTH}
          />
        </IconButton>
      </View>

      {/* Clean Vertical List of Groups */}
      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-grow pb-dock-clearance"
      >
        {loaded && groups.length === 0 ? (
          <View className="flex-1 justify-center px-gutter-xl">
            <View className="border border-border bg-surface rounded-DEFAULT px-gutter-xl py-section items-center gap-gutter-sm">
              <Text className="font-headline text-headline-md text-on-surface text-center">
                Aucun groupe
              </Text>
              <Text className="font-body text-body-md text-on-surface-muted text-center">
                Créez un groupe pour suivre vos dépenses partagées entre amis, 100 % hors-ligne.
              </Text>
            </View>
          </View>
        ) : groups.length > 0 ? (
          <View className="border-y border-border bg-surface">
            {groups.map((item, index) => {
              const hasMe = item.myBalanceCents !== null;
              const balance = item.myBalanceCents ?? 0;

              const amountText = hasMe
                ? formatCents(balance, item.group.currency, { signed: true })
                : formatCents(item.totalExpensesCents, item.group.currency);

              const amountColorClass = !hasMe
                ? 'text-on-surface'
                : balance > 0
                  ? 'text-positive'
                  : balance < 0
                    ? 'text-negative'
                    : 'text-on-surface-muted';

              const caption = hasMe
                ? getBalanceCaption(balance, true)
                : 'total du groupe';

              return (
                <React.Fragment key={item.group.id}>
                  {index > 0 ? <HairlineDivider /> : null}
                  <Pressable
                    onPress={() => router.push(`/group/${item.group.id}`)}
                    className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-lg active:opacity-75"
                  >
                    <View className="flex-1 min-w-0 gap-gutter-xs">
                      <Text
                        numberOfLines={1}
                        ellipsizeMode="tail"
                        className="font-title text-title-md text-on-surface"
                      >
                        {item.group.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="font-body text-body-sm text-on-surface-muted"
                        style={{ fontVariant: ['tabular-nums'] }}
                      >
                        {item.memberCount}{' '}
                        {item.memberCount > 1 ? 'personnes' : 'personne'} ·{' '}
                        {formatRelativeDateFr(item.lastActivityAt)}
                      </Text>
                    </View>

                    <View className="items-end gap-gutter-xs shrink-0">
                      <MonoAmount className={amountColorClass}>{amountText}</MonoAmount>
                      <Text className="font-label text-label-sm text-on-surface-muted">
                        {caption}
                      </Text>
                    </View>
                  </Pressable>
                </React.Fragment>
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom Floating Primary Action */}
      <FloatingActionButton
        label="Nouveau groupe"
        showPlusIcon
        onPress={() => router.push('/group/new')}
      />
    </Screen>
  );
}
