jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({
  File: jest.fn(),
  Paths: { cache: '/tmp' },
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));
jest.mock('../../db/repositories', () => ({
  exportAllData: jest.fn(),
  importAllData: jest.fn(),
}));

import { validateBackupPayload } from '../backup';

function makeValidV5Payload() {
  return {
    version: 5,
    exportedAt: 1766000000000,
    settings: [
      { key: 'default_name', value: 'Noé' },
      { key: 'default_currency', value: 'EUR' },
    ],
    groups: [
      { id: 'g1', name: 'Rome', currency: 'EUR', created_at: 1765000000000 },
    ],
    members: [
      { id: 'm1', group_id: 'g1', name: 'Noé', is_me: 1 },
      { id: 'm2', group_id: 'g1', name: 'Alex', is_me: 0 },
    ],
    expenses: [
      {
        id: 'e1',
        group_id: 'g1',
        title: 'Dîner',
        amount_cents: 4000,
        paid_by_id: 'm1',
        category: 'food',
        recurring_rule_id: null,
        split_mode: 'equal',
        is_settlement: 0,
        date: 1765100000000,
        original_currency: 'USD',
        original_amount_cents: 4400,
        exchange_rate: 0.909091,
      },
    ],
    expense_splits: [
      { id: 's1', expense_id: 'e1', member_id: 'm1', amount_owed_cents: 2000 },
      { id: 's2', expense_id: 'e1', member_id: 'm2', amount_owed_cents: 2000 },
    ],
    expense_payers: [
      { id: 'p1', expense_id: 'e1', member_id: 'm1', amount_cents: 2500 },
      { id: 'p2', expense_id: 'e1', member_id: 'm2', amount_cents: 1500 },
    ],
    recurring_expenses: [
      {
        id: 'r1',
        group_id: 'g1',
        title: 'Loyer',
        amount_cents: 80000,
        paid_by_id: 'm1',
        payers_json: null,
        category: 'lodging',
        split_mode: 'equal',
        splits_json: JSON.stringify([
          { memberId: 'm1', amountOwedCents: 40000 },
          { memberId: 'm2', amountOwedCents: 40000 },
        ]),
        original_currency: null,
        original_amount_cents: null,
        exchange_rate: null,
        frequency: 'monthly',
        anchor_date: 1765000000000,
        next_due_date: 1767600000000,
        occurrence_index: 1,
        is_active: 1,
        created_at: 1765000000000,
      },
    ],
  };
}

describe('validateBackupPayload', () => {
  it('accepts a complete v5 backup payload', () => {
    const raw = makeValidV5Payload();
    const parsed = validateBackupPayload(raw);

    expect(parsed.version).toBe(5);
    expect(parsed.groups).toHaveLength(1);
    expect(parsed.members).toHaveLength(2);
    expect(parsed.expenses[0]?.category).toBe('food');
    expect(parsed.expense_payers).toHaveLength(2);
    expect(parsed.recurring_expenses).toHaveLength(1);
  });

  it('supports legacy v1 backups without optional v2-v5 fields', () => {
    const v1 = {
      version: 1,
      settings: [{ key: 'default_name', value: 'Alex' }],
      groups: [{ id: 'g1', name: 'Coloc', currency: 'EUR', created_at: 1700000000000 }],
      members: [{ id: 'm1', group_id: 'g1', name: 'Alex', is_me: 1 }],
      expenses: [
        {
          id: 'e1',
          group_id: 'g1',
          title: 'Courses',
          amount_cents: 1500,
          paid_by_id: 'm1',
          split_mode: 'equal',
          is_settlement: 0,
          date: 1700000100000,
        },
      ],
      expense_splits: [
        { id: 's1', expense_id: 'e1', member_id: 'm1', amount_owed_cents: 1500 },
      ],
    };

    const parsed = validateBackupPayload(v1);
    expect(parsed.version).toBe(1);
    expect(parsed.expenses[0]?.category).toBe('other');
    expect(parsed.expenses[0]?.original_currency).toBeNull();
    expect(parsed.expense_payers).toBeUndefined();
    expect(parsed.recurring_expenses).toBeUndefined();
  });

  it('rejects unsupported backup versions', () => {
    const bad = { ...makeValidV5Payload(), version: 99 };
    expect(() => validateBackupPayload(bad)).toThrow('Version de sauvegarde non prise en charge.');
  });

  it('rejects invalid currency codes and orphan references', () => {
    const badCurrency = makeValidV5Payload();
    badCurrency.groups[0]!.currency = 'XXX';
    expect(() => validateBackupPayload(badCurrency)).toThrow('Groupe invalide dans la sauvegarde.');

    const orphanMember = makeValidV5Payload();
    orphanMember.members[0]!.group_id = 'missing-group';
    expect(() => validateBackupPayload(orphanMember)).toThrow('Participant invalide dans la sauvegarde.');

    const orphanSplit = makeValidV5Payload();
    orphanSplit.expense_splits[0]!.expense_id = 'missing-expense';
    expect(() => validateBackupPayload(orphanSplit)).toThrow('Répartition invalide dans la sauvegarde.');
  });

  it('rejects negative or non-integer amounts', () => {
    const negativeExpense = makeValidV5Payload();
    negativeExpense.expenses[0]!.amount_cents = -100;
    expect(() => validateBackupPayload(negativeExpense)).toThrow('Dépense invalide dans la sauvegarde.');
  });
});
