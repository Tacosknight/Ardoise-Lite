import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { exportAllData, importAllData } from '../db/repositories';
import { isExpenseCategory } from '../domain/categories';
import { isRecurrenceFrequency } from '../domain/recurrence';
import { BackupPayload, isCurrencyCode, isSplitMode } from '../domain/types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!isRecord(raw)) {
    throw new Error('Le fichier ne contient pas un objet JSON valide.');
  }
  if (
    raw.version !== 1 &&
    raw.version !== 2 &&
    raw.version !== 3 &&
    raw.version !== 4 &&
    raw.version !== 5
  ) {
    throw new Error('Version de sauvegarde non prise en charge.');
  }
  if (
    !Array.isArray(raw.settings) ||
    !Array.isArray(raw.groups) ||
    !Array.isArray(raw.members) ||
    !Array.isArray(raw.expenses) ||
    !Array.isArray(raw.expense_splits)
  ) {
    throw new Error('Structure de sauvegarde incomplète.');
  }

  const settings = raw.settings.map((item) => {
    if (!isRecord(item) || typeof item.key !== 'string' || typeof item.value !== 'string') {
      throw new Error('Paramètre invalide dans la sauvegarde.');
    }
    return { key: item.key, value: item.value };
  });

  const groupIds = new Set<string>();
  const groups = raw.groups.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.name !== 'string' ||
      typeof item.currency !== 'string' ||
      !isCurrencyCode(item.currency) ||
      typeof item.created_at !== 'number' ||
      !Number.isInteger(item.created_at)
    ) {
      throw new Error('Groupe invalide dans la sauvegarde.');
    }
    groupIds.add(item.id);
    return {
      id: item.id,
      name: item.name,
      currency: item.currency,
      created_at: item.created_at,
    };
  });

  const memberIds = new Set<string>();
  const members = raw.members.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.group_id !== 'string' ||
      !groupIds.has(item.group_id) ||
      typeof item.name !== 'string' ||
      (item.is_me !== 0 && item.is_me !== 1)
    ) {
      throw new Error('Participant invalide dans la sauvegarde.');
    }
    memberIds.add(item.id);
    return {
      id: item.id,
      group_id: item.group_id,
      name: item.name,
      is_me: item.is_me,
    };
  });

  const expenseIds = new Set<string>();
  const expenses = raw.expenses.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.group_id !== 'string' ||
      !groupIds.has(item.group_id) ||
      typeof item.title !== 'string' ||
      typeof item.amount_cents !== 'number' ||
      !Number.isInteger(item.amount_cents) ||
      item.amount_cents < 0 ||
      typeof item.paid_by_id !== 'string' ||
      !memberIds.has(item.paid_by_id) ||
      typeof item.split_mode !== 'string' ||
      !isSplitMode(item.split_mode) ||
      (item.is_settlement !== 0 && item.is_settlement !== 1) ||
      typeof item.date !== 'number' ||
      !Number.isInteger(item.date)
    ) {
      throw new Error('Dépense invalide dans la sauvegarde.');
    }
    const origCurrency =
      item.original_currency === undefined || item.original_currency === null
        ? null
        : typeof item.original_currency === 'string' && isCurrencyCode(item.original_currency)
          ? item.original_currency
          : (() => {
              throw new Error('Devise d’origine invalide dans la sauvegarde.');
            })();

    const origAmount =
      item.original_amount_cents === undefined || item.original_amount_cents === null
        ? null
        : typeof item.original_amount_cents === 'number' &&
            Number.isInteger(item.original_amount_cents) &&
            item.original_amount_cents >= 0
          ? item.original_amount_cents
          : (() => {
              throw new Error('Montant d’origine invalide dans la sauvegarde.');
            })();

    const exRate =
      item.exchange_rate === undefined || item.exchange_rate === null
        ? null
        : typeof item.exchange_rate === 'number' &&
            Number.isFinite(item.exchange_rate) &&
            item.exchange_rate > 0
          ? item.exchange_rate
          : (() => {
              throw new Error('Taux de change invalide dans la sauvegarde.');
            })();

    const category =
      item.category === undefined || item.category === null
        ? 'other'
        : isExpenseCategory(item.category)
          ? item.category
          : 'other';

    const recurringRuleId =
      typeof item.recurring_rule_id === 'string' ? item.recurring_rule_id : null;

    expenseIds.add(item.id);
    return {
      id: item.id,
      group_id: item.group_id,
      title: item.title,
      amount_cents: item.amount_cents,
      paid_by_id: item.paid_by_id,
      category,
      recurring_rule_id: recurringRuleId,
      split_mode: item.split_mode,
      is_settlement: item.is_settlement,
      date: item.date,
      original_currency: origCurrency,
      original_amount_cents: origAmount,
      exchange_rate: exRate,
    };
  });

  const expense_splits = raw.expense_splits.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.expense_id !== 'string' ||
      !expenseIds.has(item.expense_id) ||
      typeof item.member_id !== 'string' ||
      !memberIds.has(item.member_id) ||
      typeof item.amount_owed_cents !== 'number' ||
      !Number.isInteger(item.amount_owed_cents) ||
      item.amount_owed_cents < 0
    ) {
      throw new Error('Répartition invalide dans la sauvegarde.');
    }
    return {
      id: item.id,
      expense_id: item.expense_id,
      member_id: item.member_id,
      amount_owed_cents: item.amount_owed_cents,
    };
  });

  let expense_payers: BackupPayload['expense_payers'];
  if (raw.expense_payers !== undefined) {
    if (!Array.isArray(raw.expense_payers)) {
      throw new Error('Payeurs invalides dans la sauvegarde.');
    }
    expense_payers = raw.expense_payers.map((item) => {
      if (
        !isRecord(item) ||
        typeof item.id !== 'string' ||
        typeof item.expense_id !== 'string' ||
        !expenseIds.has(item.expense_id) ||
        typeof item.member_id !== 'string' ||
        !memberIds.has(item.member_id) ||
        typeof item.amount_cents !== 'number' ||
        !Number.isInteger(item.amount_cents) ||
        item.amount_cents <= 0
      ) {
        throw new Error('Payeur invalide dans la sauvegarde.');
      }
      return {
        id: item.id,
        expense_id: item.expense_id,
        member_id: item.member_id,
        amount_cents: item.amount_cents,
      };
    });
  }

  let recurring_expenses: BackupPayload['recurring_expenses'];
  if (raw.recurring_expenses !== undefined) {
    if (!Array.isArray(raw.recurring_expenses)) {
      throw new Error('Dépenses récurrentes invalides dans la sauvegarde.');
    }
    recurring_expenses = raw.recurring_expenses.map((item) => {
      if (
        !isRecord(item) ||
        typeof item.id !== 'string' ||
        typeof item.group_id !== 'string' ||
        !groupIds.has(item.group_id) ||
        typeof item.title !== 'string' ||
        typeof item.amount_cents !== 'number' ||
        !Number.isInteger(item.amount_cents) ||
        item.amount_cents <= 0 ||
        typeof item.paid_by_id !== 'string' ||
        !memberIds.has(item.paid_by_id) ||
        typeof item.split_mode !== 'string' ||
        !isSplitMode(item.split_mode) ||
        typeof item.splits_json !== 'string' ||
        typeof item.frequency !== 'string' ||
        !isRecurrenceFrequency(item.frequency) ||
        typeof item.anchor_date !== 'number' ||
        typeof item.next_due_date !== 'number' ||
        typeof item.occurrence_index !== 'number' ||
        (item.is_active !== 0 && item.is_active !== 1) ||
        typeof item.created_at !== 'number'
      ) {
        throw new Error('Règle récurrente invalide dans la sauvegarde.');
      }
      return {
        id: item.id,
        group_id: item.group_id,
        title: item.title,
        amount_cents: item.amount_cents,
        paid_by_id: item.paid_by_id,
        payers_json: typeof item.payers_json === 'string' ? item.payers_json : null,
        category: isExpenseCategory(item.category) ? item.category : 'other',
        split_mode: item.split_mode,
        splits_json: item.splits_json,
        original_currency:
          typeof item.original_currency === 'string' && isCurrencyCode(item.original_currency)
            ? item.original_currency
            : null,
        original_amount_cents:
          typeof item.original_amount_cents === 'number' ? item.original_amount_cents : null,
        exchange_rate: typeof item.exchange_rate === 'number' ? item.exchange_rate : null,
        frequency: item.frequency,
        anchor_date: item.anchor_date,
        next_due_date: item.next_due_date,
        occurrence_index: item.occurrence_index,
        is_active: item.is_active,
        created_at: item.created_at,
      };
    });
  }

  return {
    version: raw.version,
    exportedAt: typeof raw.exportedAt === 'number' ? raw.exportedAt : Date.now(),
    settings,
    groups,
    members,
    expenses,
    expense_splits,
    ...(expense_payers ? { expense_payers } : {}),
    ...(recurring_expenses ? { recurring_expenses } : {}),
  };
}

export async function exportBackupToJson(): Promise<void> {
  const payload = await exportAllData();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `ardoise-sauvegarde-${dateStamp}.json`);
  file.create({ overwrite: true });
  await file.write(JSON.stringify(payload, null, 2));

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Le partage de fichiers n'est pas disponible sur cet appareil.");
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Exporter les données Ardoise',
    UTI: 'public.json',
  });
}

export async function pickAndValidateBackup(): Promise<BackupPayload | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  if (!asset) {
    return null;
  }

  const file = new File(asset.uri);
  const content = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("Le fichier sélectionné n'est pas un JSON valide.");
  }

  return validateBackupPayload(parsed);
}

export async function restoreBackupPayload(payload: BackupPayload): Promise<void> {
  await importAllData(payload);
}
