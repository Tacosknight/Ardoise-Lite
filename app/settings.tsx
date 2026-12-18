import Constants from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ArrowLeft,
  ChevronRight,
  Download,
  Upload,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CurrencyPickerModal } from '../src/components/CurrencyPickerModal';
import { HairlineDivider } from '../src/components/HairlineDivider';
import { IconButton } from '../src/components/IconButton';
import { ModalSheet } from '../src/components/ModalSheet';
import { Screen } from '../src/components/Screen';
import { Section } from '../src/components/Section';
import { ToggleSwitch } from '../src/components/ToggleSwitch';
import {
  getSettings,
  resetAllData,
  updateSetting,
} from '../src/db/repositories';
import { loadSampleData } from '../src/db/seed';
import {
  AppSettings,
  CurrencyCode,
  getCurrencyLabel,
} from '../src/domain/types';
import {
  exportBackupToJson,
  pickAndValidateBackup,
  restoreBackupPayload,
} from '../src/services/backup';
import { COLORS, ICON_STROKE_WIDTH } from '../src/theme/tokens';
import { hapticLight } from '../src/utils/haptics';

export default function SettingsScreen() {
  const router = useRouter();

  const [settings, setSettings] = useState<AppSettings>({
    defaultName: 'Alex',
    defaultCurrency: 'EUR',
    simplifyDebts: true,
    hasSeenOnboarding: true,
  });

  const [nameModalOpen, setNameModalOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const appVersion = Constants.expoConfig?.version ?? '1.5.0';

  const loadSettings = useCallback(async () => {
    const data = await getSettings();
    setSettings(data);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSettings();
    }, [loadSettings]),
  );

  const handleOpenNameModal = () => {
    setDraftName(settings.defaultName);
    setNameModalOpen(true);
  };

  const handleSaveName = async () => {
    const trimmed = draftName.trim();
    if (!trimmed) {
      Alert.alert('Prénom requis', 'Veuillez saisir un prénom valide.');
      return;
    }
    await updateSetting('default_name', trimmed);
    setSettings((prev) => ({ ...prev, defaultName: trimmed }));
    setNameModalOpen(false);
  };

  const handleSelectCurrency = async (code: CurrencyCode) => {
    await updateSetting('default_currency', code);
    setSettings((prev) => ({ ...prev, defaultCurrency: code }));
    setCurrencyModalOpen(false);
  };

  const handleToggleSimplify = async (next: boolean) => {
    hapticLight();
    setSettings((prev) => ({ ...prev, simplifyDebts: next }));
    await updateSetting('simplify_debts', next ? 'true' : 'false');
  };

  const handleExport = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await exportBackupToJson();
    } catch (error) {
      Alert.alert(
        'Export impossible',
        error instanceof Error ? error.message : 'Erreur lors de l’export JSON.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const payload = await pickAndValidateBackup();
      if (!payload) return;

      const groupCount = payload.groups.length;
      const expenseCount = payload.expenses.length;

      Alert.alert(
        'Restaurer cette sauvegarde ?',
        `Cette action remplacera vos données locales par ${groupCount} ${
          groupCount > 1 ? 'groupes' : 'groupe'
        } et ${expenseCount} ${expenseCount > 1 ? 'opérations' : 'opération'}.`,
        [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Restaurer',
            style: 'destructive',
            onPress: async () => {
              await restoreBackupPayload(payload);
              await loadSettings();
              Alert.alert('Sauvegarde restaurée', 'Vos données ont été importées.');
            },
          },
        ],
      );
    } catch (error) {
      Alert.alert(
        'Import impossible',
        error instanceof Error ? error.message : 'Fichier de sauvegarde invalide.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSamples = () => {
    Alert.alert(
      'Charger des données d’exemple ?',
      'Ajoute 3 groupes fictifs (Week-end à Rome, Coloc Rue Oberkampf, Ski Chamonix 2026) à votre base locale.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Charger',
          onPress: async () => {
            await loadSampleData();
            Alert.alert(
              'Données ajoutées',
              'Les groupes d’exemple sont disponibles sur l’accueil.',
            );
          },
        },
      ],
    );
  };

  const handleResetAll = () => {
    Alert.alert(
      'Effacer toutes les données ?',
      'Tous vos groupes, participants, dépenses et préférences locaux seront définitivement supprimés.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Effacer tout',
          style: 'destructive',
          onPress: async () => {
            await resetAllData();
            await loadSettings();
            Alert.alert('Données effacées', 'Toutes les données locales ont été supprimées.');
          },
        },
      ],
    );
  };

  return (
    <Screen>
      {/* Contextual Top Header */}
      <View className="flex-row items-center gap-gutter-xs px-gutter-md pt-gutter-md pb-gutter-md">
        <IconButton
          onPress={() => router.back()}
          accessibilityLabel="Retour à l'accueil"
        >
          <ArrowLeft
            size={22}
            color={COLORS.onSurfaceMuted}
            strokeWidth={ICON_STROKE_WIDTH}
          />
        </IconButton>

        <Text className="font-headline text-headline-md text-on-background">
          Paramètres
        </Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-grow gap-section pt-gutter-sm pb-gutter-xl"
      >
        {/* Section 1: Préférences */}
        <Section title="Préférences">
          <Pressable
            onPress={handleOpenNameModal}
            className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
          >
            <View className="flex-1 min-w-0 gap-gutter-xs">
              <Text className="font-title text-title-md text-on-surface">
                Prénom par défaut
              </Text>
              <Text className="font-body text-body-sm text-on-surface-muted">
                Utilisé comme « Moi » dans vos nouveaux groupes
              </Text>
            </View>
            <View className="flex-row items-center gap-gutter-xs shrink-0 max-w-[40%]">
              <Text
                numberOfLines={1}
                className="font-title text-title-md text-on-surface"
              >
                {settings.defaultName}
              </Text>
              <ChevronRight
                size={20}
                color={COLORS.onSurfaceMuted}
                strokeWidth={ICON_STROKE_WIDTH}
              />
            </View>
          </Pressable>

          <HairlineDivider />

          <Pressable
            onPress={() => setCurrencyModalOpen(true)}
            className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
          >
            <Text className="font-title text-title-md text-on-surface">
              Devise par défaut
            </Text>
            <View className="flex-row items-center gap-gutter-xs shrink-0">
              <Text className="font-mono text-title-sm text-on-surface">
                {getCurrencyLabel(settings.defaultCurrency)}
              </Text>
              <ChevronRight
                size={20}
                color={COLORS.onSurfaceMuted}
                strokeWidth={ICON_STROKE_WIDTH}
              />
            </View>
          </Pressable>

          <HairlineDivider />

          <View className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md">
            <View className="flex-1 min-w-0 gap-gutter-xs">
              <Text className="font-title text-title-md text-on-surface">
                Simplifier les dettes
              </Text>
              <Text className="font-body text-body-sm text-on-surface-muted">
                Réduire le nombre de virements entre participants
              </Text>
            </View>
            <ToggleSwitch
              value={settings.simplifyDebts}
              onValueChange={handleToggleSimplify}
              accessibilityLabel="Simplifier les dettes"
            />
          </View>
        </Section>

        {/* Section 2: Données et sauvegarde */}
        <Section title="Données et sauvegarde">
          <Pressable
            onPress={handleExport}
            disabled={busy}
            className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
          >
            <View className="flex-1 min-w-0 gap-gutter-xs">
              <Text className="font-title text-title-md text-on-surface">
                Exporter toutes les données
              </Text>
              <Text className="font-body text-body-sm text-on-surface-muted">
                Fichier de sauvegarde complet (.json)
              </Text>
            </View>
            <Upload
              size={20}
              color={COLORS.onSurfaceMuted}
              strokeWidth={ICON_STROKE_WIDTH}
            />
          </Pressable>

          <HairlineDivider />

          <Pressable
            onPress={handleImport}
            disabled={busy}
            className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
          >
            <View className="flex-1 min-w-0 gap-gutter-xs">
              <Text className="font-title text-title-md text-on-surface">
                Importer une sauvegarde
              </Text>
              <Text className="font-body text-body-sm text-on-surface-muted">
                Restaurer depuis un fichier .json
              </Text>
            </View>
            <Download
              size={20}
              color={COLORS.onSurfaceMuted}
              strokeWidth={ICON_STROKE_WIDTH}
            />
          </Pressable>

          <HairlineDivider />

          <Pressable
            onPress={handleLoadSamples}
            className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
          >
            <View className="flex-1 min-w-0 gap-gutter-xs">
              <Text className="font-title text-title-md text-on-surface">
                Charger des données d’exemple
              </Text>
              <Text className="font-body text-body-sm text-on-surface-muted">
                Ajouter des groupes fictifs pour tester
              </Text>
            </View>
            <ChevronRight
              size={20}
              color={COLORS.onSurfaceMuted}
              strokeWidth={ICON_STROKE_WIDTH}
            />
          </Pressable>

          <HairlineDivider />

          <Pressable
            onPress={() => router.push('/onboarding?preview=1')}
            className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
          >
            <View className="flex-1 min-w-0 gap-gutter-xs">
              <Text className="font-title text-title-md text-on-surface">
                Revoir le tutoriel
              </Text>
              <Text className="font-body text-body-sm text-on-surface-muted">
                Présentation rapide des fonctionnalités
              </Text>
            </View>
            <ChevronRight
              size={20}
              color={COLORS.onSurfaceMuted}
              strokeWidth={ICON_STROKE_WIDTH}
            />
          </Pressable>
        </Section>

        {/* Section 3: Zone critique */}
        <Section title="Réinitialisation">
          <Pressable
            onPress={handleResetAll}
            className="px-gutter-lg py-gutter-md active:opacity-75"
          >
            <Text className="font-title text-title-md text-negative">
              Effacer toutes les données
            </Text>
            <Text className="font-body text-body-sm text-on-surface-muted mt-gutter-xs">
              Supprime définitivement vos groupes locaux
            </Text>
          </Pressable>
        </Section>

        {/* Minimal Footer */}
        <View className="mt-auto px-gutter-lg py-gutter-xl items-center gap-gutter-xs">
          <Text className="font-label text-label-sm text-on-surface-muted">
            Ardoise Lite · 100 % local
          </Text>
          <Text
            className="font-mono text-label-sm text-on-surface-muted"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            v{appVersion}
          </Text>
        </View>
      </ScrollView>

      {/* Default Name Edit Modal */}
      <ModalSheet
        visible={nameModalOpen}
        title="Prénom par défaut"
        onClose={() => setNameModalOpen(false)}
      >
        <View className="px-gutter-lg py-gutter-lg gap-gutter-lg">
          <TextInput
            value={draftName}
            onChangeText={setDraftName}
            placeholder="Votre prénom"
            placeholderTextColor={COLORS.onSurfaceMuted}
            autoFocus
            selectTextOnFocus
            returnKeyType="done"
            onSubmitEditing={handleSaveName}
            className="bg-background border border-border rounded-DEFAULT px-gutter-md py-gutter-md font-title text-title-md text-on-surface"
          />

          <Pressable
            onPress={handleSaveName}
            className="bg-primary rounded-full py-gutter-md items-center justify-center active:opacity-80"
          >
            <Text className="font-label-bold text-label-lg text-on-primary">
              Enregistrer
            </Text>
          </Pressable>
        </View>
      </ModalSheet>

      {/* Default Currency Picker Modal */}
      <CurrencyPickerModal
        visible={currencyModalOpen}
        title="Devise par défaut"
        selectedCurrency={settings.defaultCurrency}
        onSelect={handleSelectCurrency}
        onClose={() => setCurrencyModalOpen(false)}
      />
    </Screen>
  );
}
