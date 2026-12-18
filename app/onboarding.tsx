import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CurrencyCalcPreview,
  LocalDataPreview,
  RecurringPreview,
  SettlePreview,
  SharesPreview,
  StatsPreview,
  WelcomePreview,
} from '../src/components/OnboardingPreviews';
import { Screen } from '../src/components/Screen';
import { markOnboardingCompleted } from '../src/services/onboarding';
import { COLORS, ICON_STROKE_WIDTH } from '../src/theme/tokens';
import { hapticLight, hapticSuccess } from '../src/utils/haptics';

interface OnboardingSlide {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  renderPreview: () => React.ReactNode;
}

const SLIDES: readonly OnboardingSlide[] = [
  {
    id: 'welcome',
    eyebrow: 'BIENVENUE',
    title: 'Merci d’avoir téléchargé Ardoise Lite',
    description:
      'Vos comptes entre amis, clairs, rapides et 100 % privés — sans création de compte, sans serveur ni publicité.',
    renderPreview: () => <WelcomePreview />,
  },
  {
    id: 'currency-calc',
    eyebrow: 'SAISIE & DEVISES',
    title: 'Calculez en voyage, sans effort',
    description:
      'Additionnez directement au clavier et saisissez dans 20 devises grâce aux taux hors-ligne ajustables.',
    renderPreview: () => <CurrencyCalcPreview />,
  },
  {
    id: 'shares',
    eyebrow: 'PAYEURS & RÉPARTITION',
    title: 'Plusieurs payeurs, à la carte',
    description:
      'Partagez une addition entre plusieurs payeurs et divisez à parts égales, au centime près ou par parts.',
    renderPreview: () => <SharesPreview />,
  },
  {
    id: 'stats',
    eyebrow: 'CATÉGORIES & STATISTIQUES',
    title: 'Suivez où part votre budget',
    description:
      'Catégories détectées selon le libellé, filtres rapides, évolution par jour et part réelle par personne.',
    renderPreview: () => <StatsPreview />,
  },
  {
    id: 'recurring',
    eyebrow: 'RÉCURRENCES',
    title: 'Automatisez loyer et abonnements',
    description:
      'Programmez vos charges hebdomadaires, mensuelles ou annuelles : elles se créent toutes seules hors-ligne.',
    renderPreview: () => <RecurringPreview />,
  },
  {
    id: 'settle',
    eyebrow: 'ÉQUILIBRES',
    title: 'Réglez en un minimum de virements',
    description:
      'Ardoise simplifie les dettes, suit les remboursements et partage le récapitulatif en un message.',
    renderPreview: () => <SettlePreview />,
  },
  {
    id: 'local-data',
    eyebrow: 'LIBERTÉ & DONNÉES',
    title: '100 % local, vos données vous appartiennent',
    description:
      'Tout reste stocké sur votre appareil en SQLite. Exportez vos groupes en CSV ou sauvegardez tout en JSON à tout moment.',
    renderPreview: () => <LocalDataPreview />,
  },
] as const;

interface SlideCardProps {
  item: OnboardingSlide;
  index: number;
  width: number;
  scrollX: SharedValue<number>;
}

function SlideCard({ item, index, width, scrollX }: SlideCardProps) {
  const animatedStyle = useAnimatedStyle(() => {
    const inputRange = [(index - 1) * width, index * width, (index + 1) * width];
    const opacity = interpolate(
      scrollX.value,
      inputRange,
      [0.3, 1, 0.3],
      Extrapolation.CLAMP,
    );
    const scale = interpolate(
      scrollX.value,
      inputRange,
      [0.95, 1, 0.95],
      Extrapolation.CLAMP,
    );

    return {
      opacity,
      transform: [{ scale }],
    };
  });

  return (
    <View
      style={{ width }}
      className="flex-1 justify-center px-gutter-xl gap-section"
    >
      <Animated.View style={animatedStyle} className="items-center gap-section">
        <View className="w-full items-center">{item.renderPreview()}</View>

        <View className="items-center gap-gutter-sm px-gutter-xs">
          <Text className="font-label text-label-sm text-primary tracking-widest">
            {item.eyebrow}
          </Text>
          <Text className="font-headline text-headline-md text-on-background text-center">
            {item.title}
          </Text>
          <Text className="font-body text-body-md text-on-surface-muted text-center">
            {item.description}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}

interface PaginationPillProps {
  index: number;
  width: number;
  scrollX: SharedValue<number>;
}

function PaginationPill({ index, width, scrollX }: PaginationPillProps) {
  const pillStyle = useAnimatedStyle(() => {
    const inputRange = [(index - 1) * width, index * width, (index + 1) * width];
    const pillWidth = interpolate(
      scrollX.value,
      inputRange,
      [8, 24, 8],
      Extrapolation.CLAMP,
    );
    const opacity = interpolate(
      scrollX.value,
      inputRange,
      [0.35, 1, 0.35],
      Extrapolation.CLAMP,
    );

    return {
      width: pillWidth,
      opacity,
      backgroundColor: COLORS.primary,
    };
  });

  return <Animated.View style={pillStyle} className="h-2 rounded-full" />;
}

export default function OnboardingScreen() {
  const router = useRouter();
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  const isPreview = preview === '1';

  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scrollX = useSharedValue(0);
  const listRef = useRef<FlatList<OnboardingSlide>>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const isLastSlide = activeIndex === SLIDES.length - 1;

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: readonly { index?: number | null }[] }) => {
      const first = viewableItems[0];
      if (first && typeof first.index === 'number') {
        setActiveIndex(first.index);
      }
    },
  ).current;

  const finishOnboarding = async () => {
    hapticSuccess();
    if (isPreview) {
      router.back();
      return;
    }
    await markOnboardingCompleted();
    router.replace('/');
  };

  const handleNext = () => {
    if (isLastSlide) {
      void finishOnboarding();
      return;
    }
    hapticLight();
    const nextIndex = Math.min(SLIDES.length - 1, activeIndex + 1);
    listRef.current?.scrollToIndex({ index: nextIndex, animated: true });
    setActiveIndex(nextIndex);
  };

  return (
    <Screen edges={['top', 'left', 'right']}>
      {/* Top Bar with Persistent Skip */}
      <View className="flex-row items-center justify-between px-gutter-lg pt-gutter-md pb-gutter-xs min-h-[52px]">
        <Text
          className="font-mono text-label-sm text-on-surface-muted"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {activeIndex + 1} / {SLIDES.length}
        </Text>

        {!isLastSlide || isPreview ? (
          <Pressable
            onPress={() => {
              hapticLight();
              void finishOnboarding();
            }}
            accessibilityRole="button"
            accessibilityLabel={isPreview ? 'Fermer le tutoriel' : 'Passer le tutoriel'}
            className="min-w-[44px] h-11 px-gutter-sm items-end justify-center active:opacity-70"
          >
            <Text className="font-label text-title-sm text-on-surface-muted">
              {isPreview ? 'Fermer' : 'Passer'}
            </Text>
          </Pressable>
        ) : (
          <View className="h-11" />
        )}
      </View>

      {/* Horizontal Smooth Reanimated Carousel */}
      <Animated.FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        viewabilityConfig={viewabilityConfig}
        onViewableItemsChanged={onViewableItemsChanged}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        renderItem={({ item, index }) => (
          <SlideCard
            item={item}
            index={index}
            width={width}
            scrollX={scrollX}
          />
        )}
      />

      {/* Footer: Animated Pagination Pills + Action CTA */}
      <View
        className="px-gutter-xl pt-gutter-md gap-gutter-lg items-center"
        style={{ paddingBottom: Math.max(insets.bottom, 20) + 8 }}
      >
        <View
          accessibilityRole="tablist"
          className="flex-row items-center justify-center gap-gutter-sm"
        >
          {SLIDES.map((slide, index) => (
            <PaginationPill
              key={slide.id}
              index={index}
              width={width}
              scrollX={scrollX}
            />
          ))}
        </View>

        <Pressable
          onPress={handleNext}
          accessibilityRole="button"
          accessibilityLabel={
            isLastSlide
              ? isPreview
                ? 'Terminer le tutoriel'
                : 'Commencer avec Ardoise'
              : 'Étape suivante'
          }
          className={`w-full rounded-full py-gutter-md px-gutter-xl flex-row items-center justify-center gap-gutter-sm ${
            isLastSlide
              ? 'bg-primary'
              : 'bg-surface border border-border'
          }`}
          style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
        >
          <Text
            className={`font-label-bold text-label-lg ${
              isLastSlide ? 'text-on-primary' : 'text-on-surface'
            }`}
          >
            {isLastSlide ? (isPreview ? 'Terminer' : 'Commencer') : 'Suivant'}
          </Text>
          {!isLastSlide ? (
            <ArrowRight
              size={18}
              color={COLORS.onSurface}
              strokeWidth={ICON_STROKE_WIDTH}
            />
          ) : null}
        </Pressable>
      </View>
    </Screen>
  );
}
