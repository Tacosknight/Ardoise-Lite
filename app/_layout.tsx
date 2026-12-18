import '../global.css';

import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
} from '@expo-google-fonts/dm-sans';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono';
import { PlayfairDisplay_600SemiBold } from '@expo-google-fonts/playfair-display';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initDatabase } from '../src/db/client';
import { processDueRecurringExpenses } from '../src/db/repositories';
import { refreshExchangeRatesIfStale } from '../src/services/exchangeRates';
import { loadInitialOnboardingState } from '../src/services/onboarding';
import { COLORS } from '../src/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlayfairDisplay_600SemiBold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    JetBrainsMono_500Medium,
  });

  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    initDatabase()
      .then(() => processDueRecurringExpenses())
      .then(() => loadInitialOnboardingState())
      .then(() => {
        if (mounted) {
          setDbReady(true);
          void refreshExchangeRatesIfStale();
        }
      })
      .catch((err) => {
        if (mounted) {
          setDbError(err instanceof Error ? err.message : 'Erreur base de données');
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const ready = (fontsLoaded || Boolean(fontError)) && dbReady;

  useEffect(() => {
    if (ready || dbError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [ready, dbError]);

  if (dbError) {
    return (
      <SafeAreaProvider>
        <View className="flex-1 bg-background items-center justify-center px-gutter-xl">
          <StatusBar style="light" />
          <Text className="text-on-background text-base text-center">{dbError}</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if (!ready) {
    return (
      <SafeAreaProvider>
        <View className="flex-1 bg-background items-center justify-center">
          <StatusBar style="light" />
          <ActivityIndicator color={COLORS.primary} />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen
          name="onboarding"
          options={{ animation: 'fade', gestureEnabled: false }}
        />
        <Stack.Screen
          name="group/new"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen
          name="group/[id]/expense/new"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen
          name="group/[id]/expense/[expenseId]"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
      </Stack>
    </SafeAreaProvider>
  );
}
