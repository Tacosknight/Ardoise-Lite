import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  createGroup,
  deleteGroup,
  getGroupDetail,
  getLockedMemberIds,
  getSettings,
  updateGroup,
} from '../db/repositories';
import { CurrencyCode, getCurrencyLabel } from '../domain/types';
import { COLORS, ICON_STROKE_WIDTH } from '../theme/tokens';
import { hapticSuccess } from '../utils/haptics';
import { CurrencyPickerModal } from './CurrencyPickerModal';
import { FloatingActionButton } from './FloatingActionButton';
import { HairlineDivider } from './HairlineDivider';
import { IconButton } from './IconButton';
import { Screen } from './Screen';
import { Section } from './Section';

interface DraftMember {
  localKey: string;
  id?: string;
  name: string;
  isMe: boolean;
}

interface GroupFormScreenProps {
  groupId?: string;
}

export function GroupFormScreen({ groupId }: GroupFormScreenProps) {
  const isEditing = Boolean(groupId);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('EUR');
  const [members, setMembers] = useState<DraftMember[]>([]);
  const [newMemberName, setNewMemberName] = useState('');
  const [lockedIds, setLockedIds] = useState<Set<string>>(new Set());
  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const nameInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const newMemberInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        if (groupId) {
          const [detail, locked] = await Promise.all([
            getGroupDetail(groupId),
            getLockedMemberIds(groupId),
          ]);
          if (!active) return;
          if (!detail) {
            Alert.alert('Groupe introuvable', "Ce groupe n'existe plus.");
            router.back();
            return;
          }
          setName(detail.group.name);
          setCurrency(detail.group.currency);
          setMembers(
            detail.members.map((m) => ({
              localKey: m.id,
              id: m.id,
              name: m.name,
              isMe: m.isMe,
            })),
          );
          setLockedIds(locked);
        } else {
          const settings = await getSettings();
          if (!active) return;
          setCurrency(settings.defaultCurrency);
          setMembers([
            {
              localKey: `draft-${Date.now()}`,
              name: settings.defaultName || 'Alex',
              isMe: true,
            },
          ]);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [groupId, router]);

  const handleAddMember = () => {
    const trimmed = newMemberName.trim();
    if (!trimmed) return;
    setMembers((prev) => [
      ...prev,
      {
        localKey: `draft-${Date.now()}-${Math.random()}`,
        name: trimmed,
        isMe: false,
      },
    ]);
    setNewMemberName('');
    requestAnimationFrame(() => {
      newMemberInputRef.current?.focus();
      scrollViewRef.current?.scrollToEnd({ animated: true });
    });
  };

  const handleUpdateMemberName = (localKey: string, value: string) => {
    setMembers((prev) =>
      prev.map((m) => (m.localKey === localKey ? { ...m, name: value } : m)),
    );
  };

  const handleToggleMe = (localKey: string) => {
    setMembers((prev) =>
      prev.map((m) => {
        if (m.localKey === localKey) {
          return { ...m, isMe: !m.isMe };
        }
        return { ...m, isMe: false };
      }),
    );
  };

  const handleRemoveMember = (member: DraftMember) => {
    if (member.id && lockedIds.has(member.id)) {
      Alert.alert(
        'Suppression impossible',
        'Ce participant est déjà lié à une dépense ou un remboursement dans ce groupe.',
      );
      return;
    }
    setMembers((prev) => prev.filter((m) => m.localKey !== member.localKey));
  };

  const namedMembers = members.filter((m) => m.name.trim().length > 0);
  const canSubmit = !saving && name.trim().length > 0 && namedMembers.length > 0;

  const handleSave = async () => {
    const trimmedGroupName = name.trim();
    if (!trimmedGroupName) {
      Alert.alert('Nom requis', 'Veuillez saisir un nom pour ce groupe.');
      nameInputRef.current?.focus();
      return;
    }

    const pendingNew = newMemberName.trim();
    const finalMembers = pendingNew
      ? [
          ...namedMembers,
          { localKey: 'pending', name: pendingNew, isMe: false },
        ]
      : namedMembers;

    if (finalMembers.length === 0) {
      Alert.alert('Participants requis', 'Ajoutez au moins un participant.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmedGroupName,
        currency,
        members: finalMembers.map((m) => ({
          id: m.id,
          name: m.name.trim(),
          isMe: m.isMe,
        })),
      };

      if (groupId) {
        await updateGroup(groupId, payload);
        hapticSuccess();
        router.back();
      } else {
        const createdId = await createGroup(payload);
        hapticSuccess();
        router.replace(`/group/${createdId}`);
      }
    } catch (error) {
      Alert.alert(
        'Erreur',
        error instanceof Error ? error.message : 'Impossible d’enregistrer le groupe.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGroup = () => {
    if (!groupId) return;
    const label = name.trim() || 'ce groupe';

    Alert.alert(
      'Supprimer le groupe',
      `Supprimer définitivement « ${label} » ainsi que toutes ses dépenses ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            await deleteGroup(groupId);
            router.replace('/');
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator color={COLORS.primary} />
      </Screen>
    );
  }

  return (
    <Screen>
      {/* Contextual Top Header */}
      <View className="flex-row items-center gap-gutter-xs px-gutter-md pt-gutter-md pb-gutter-md">
        <IconButton
          onPress={() => router.back()}
          accessibilityLabel={isEditing ? 'Retour au groupe' : 'Fermer'}
        >
          {isEditing ? (
            <ArrowLeft size={22} color={COLORS.onSurfaceMuted} strokeWidth={ICON_STROKE_WIDTH} />
          ) : (
            <X size={22} color={COLORS.onSurfaceMuted} strokeWidth={ICON_STROKE_WIDTH} />
          )}
        </IconButton>

        <Text
          numberOfLines={1}
          className="font-headline text-headline-md text-on-background flex-1 min-w-0"
        >
          {isEditing ? 'Modifier le groupe' : 'Nouveau groupe'}
        </Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          ref={scrollViewRef}
          className="flex-1"
          contentContainerClassName="gap-section pt-gutter-sm pb-dock-clearance"
          keyboardShouldPersistTaps="handled"
        >
          {/* Section 1: Informations */}
          <Section title="Informations">
            <View className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md">
              <Text className="font-body text-body-md text-on-surface-muted shrink-0">
                Nom
              </Text>
              <TextInput
                ref={nameInputRef}
                value={name}
                onChangeText={setName}
                placeholder="Ex. Week-end, Coloc..."
                placeholderTextColor={COLORS.onSurfaceMuted}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => newMemberInputRef.current?.focus()}
                className="flex-1 text-right font-title text-title-md text-on-surface py-0"
              />
            </View>

            <HairlineDivider />

            <Pressable
              onPress={() => setCurrencyModalOpen(true)}
              className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
            >
              <Text className="font-body text-body-md text-on-surface-muted shrink-0">
                Devise
              </Text>
              <View className="flex-row items-center gap-gutter-xs shrink-0">
                <Text className="font-mono text-title-sm text-on-surface">
                  {getCurrencyLabel(currency)}
                </Text>
                <ChevronRight
                  size={18}
                  color={COLORS.onSurfaceMuted}
                  strokeWidth={ICON_STROKE_WIDTH}
                />
              </View>
            </Pressable>
          </Section>

          {/* Section 2: Participants */}
          <Section
            title="Participants"
            rightAccessory={
              <Text
                className="font-label text-label-sm text-on-surface-muted"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {namedMembers.length}{' '}
                {namedMembers.length > 1 ? 'personnes' : 'personne'}
              </Text>
            }
          >
            {members.map((member, index) => {
              const isLocked = Boolean(member.id && lockedIds.has(member.id));
              return (
                <React.Fragment key={member.localKey}>
                  {index > 0 ? <HairlineDivider /> : null}
                  <View className="flex-row items-center justify-between gap-gutter-sm pl-gutter-lg pr-gutter-sm py-gutter-xs min-h-[56px]">
                    <TextInput
                      value={member.name}
                      onChangeText={(text) => handleUpdateMemberName(member.localKey, text)}
                      placeholder="Prénom"
                      placeholderTextColor={COLORS.onSurfaceMuted}
                      className="flex-1 min-w-0 font-title text-title-md text-on-surface py-gutter-sm"
                    />

                    <Pressable
                      onPress={() => handleToggleMe(member.localKey)}
                      accessibilityRole="button"
                      accessibilityLabel={
                        member.isMe
                          ? `${member.name} est défini comme Moi`
                          : `Définir ${member.name} comme Moi`
                      }
                      className={`rounded-full border px-gutter-md py-gutter-xs shrink-0 ${
                        member.isMe ? 'border-primary bg-background' : 'border-border'
                      }`}
                    >
                      <Text
                        className={`font-label text-label-sm ${
                          member.isMe ? 'text-primary' : 'text-on-surface-muted'
                        }`}
                      >
                        Moi
                      </Text>
                    </Pressable>

                    <IconButton
                      onPress={() => handleRemoveMember(member)}
                      accessibilityLabel={`Retirer ${member.name || 'le participant'}`}
                      disabled={members.length <= 1}
                    >
                      <Trash2
                        size={18}
                        color={isLocked ? COLORS.border : COLORS.onSurfaceMuted}
                        strokeWidth={ICON_STROKE_WIDTH}
                      />
                    </IconButton>
                  </View>
                </React.Fragment>
              );
            })}

            {members.length > 0 ? <HairlineDivider /> : null}

            {/* Inline add participant row */}
            <View className="flex-row items-center justify-between gap-gutter-sm pl-gutter-lg pr-gutter-sm py-gutter-xs min-h-[56px]">
              <TextInput
                ref={newMemberInputRef}
                value={newMemberName}
                onChangeText={setNewMemberName}
                onSubmitEditing={handleAddMember}
                submitBehavior="submit"
                placeholder="Ajouter un participant..."
                placeholderTextColor={COLORS.onSurfaceMuted}
                returnKeyType="next"
                className="flex-1 min-w-0 font-body text-body-md text-on-surface py-gutter-sm"
              />
              <IconButton
                onPress={handleAddMember}
                accessibilityLabel="Ajouter ce participant"
                disabled={newMemberName.trim().length === 0}
              >
                <Plus
                  size={20}
                  color={
                    newMemberName.trim().length > 0
                      ? COLORS.primary
                      : COLORS.onSurfaceMuted
                  }
                  strokeWidth={ICON_STROKE_WIDTH}
                />
              </IconButton>
            </View>
          </Section>

          {/* Section 3: Suppression (mode édition uniquement) */}
          {isEditing ? (
            <Section title="Zone critique">
              <Pressable
                onPress={handleDeleteGroup}
                className="px-gutter-lg py-gutter-md active:opacity-75"
              >
                <Text className="font-title text-title-md text-negative">
                  Supprimer le groupe
                </Text>
                <Text className="font-body text-body-sm text-on-surface-muted mt-gutter-xs">
                  Supprime définitivement ce groupe et ses dépenses locales
                </Text>
              </Pressable>
            </Section>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <FloatingActionButton
        label={isEditing ? 'Enregistrer' : 'Créer le groupe'}
        onPress={handleSave}
        disabled={saving}
        muted={!canSubmit}
      />

      {/* Currency Picker Modal */}
      <CurrencyPickerModal
        visible={currencyModalOpen}
        title="Devise du groupe"
        selectedCurrency={currency}
        onSelect={setCurrency}
        onClose={() => setCurrencyModalOpen(false)}
      />
    </Screen>
  );
}
