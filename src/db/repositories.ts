import { calculateBalances, getPrimaryPayerId, SplitAllocation } from '../domain/balance';
import { ExpenseCategory, isExpenseCategory } from '../domain/categories';
import {
  collectDueOccurrences,
  computeNextFutureDueDate,
  computeOccurrenceDate,
  deterministicRecurringExpenseId,
  endOfUtcDay,
  isRecurrenceFrequency,
  RecurrenceFrequency,
} from '../domain/recurrence';
import {
  AppSettings,
  BackupPayload,
  CurrencyCode,
  Expense,
  ExpensePayer,
  ExpenseSplit,
  ExpenseWithSplits,
  Group,
  GroupSummary,
  isCurrencyCode,
  isSplitMode,
  Member,
  MemberBalance,
  RecurringExpense,
  SplitMode,
} from '../domain/types';
import { getDatabase } from './client';
import { generateId } from './ids';

interface SettingRow {
  key: string;
  value: string;
}

interface GroupRow {
  id: string;
  name: string;
  currency: string;
  created_at: number;
}

interface MemberRow {
  id: string;
  group_id: string;
  name: string;
  is_me: number;
}

interface ExpenseRow {
  id: string;
  group_id: string;
  title: string;
  amount_cents: number;
  paid_by_id: string;
  category: string | null;
  recurring_rule_id: string | null;
  split_mode: string;
  is_settlement: number;
  date: number;
  original_currency: string | null;
  original_amount_cents: number | null;
  exchange_rate: number | null;
}

interface ExpenseSplitRow {
  id: string;
  expense_id: string;
  member_id: string;
  amount_owed_cents: number;
}

interface ExpensePayerRow {
  id: string;
  expense_id: string;
  member_id: string;
  amount_cents: number;
}

interface RecurringExpenseRow {
  id: string;
  group_id: string;
  title: string;
  amount_cents: number;
  paid_by_id: string;
  payers_json: string | null;
  category: string | null;
  split_mode: string;
  splits_json: string;
  original_currency: string | null;
  original_amount_cents: number | null;
  exchange_rate: number | null;
  frequency: string;
  anchor_date: number;
  next_due_date: number;
  occurrence_index: number;
  is_active: number;
  created_at: number;
}

function parsePayersJson(raw: string | null): ExpensePayer[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return undefined;
    const valid = parsed.filter(
      (p): p is ExpensePayer =>
        typeof p === 'object' &&
        p !== null &&
        typeof (p as ExpensePayer).memberId === 'string' &&
        typeof (p as ExpensePayer).amountCents === 'number' &&
        (p as ExpensePayer).amountCents > 0,
    );
    return valid.length > 0 ? valid : undefined;
  } catch {
    return undefined;
  }
}

function parseSplitsJson(raw: string): { memberId: string; amountOwedCents: number }[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is { memberId: string; amountOwedCents: number } =>
        typeof s === 'object' &&
        s !== null &&
        typeof (s as { memberId: string }).memberId === 'string' &&
        typeof (s as { amountOwedCents: number }).amountOwedCents === 'number' &&
        (s as { amountOwedCents: number }).amountOwedCents > 0,
    );
  } catch {
    return [];
  }
}

function mapRecurringExpense(row: RecurringExpenseRow): RecurringExpense {
  const originalCurrency =
    row.original_currency && isCurrencyCode(row.original_currency)
      ? row.original_currency
      : null;

  return {
    id: row.id,
    groupId: row.group_id,
    title: row.title,
    amountCents: row.amount_cents,
    paidById: row.paid_by_id,
    payers: parsePayersJson(row.payers_json),
    category: isExpenseCategory(row.category) ? row.category : 'other',
    splitMode: isSplitMode(row.split_mode) ? row.split_mode : 'equal',
    splits: parseSplitsJson(row.splits_json),
    originalCurrency,
    originalAmountCents: row.original_amount_cents ?? null,
    exchangeRate: row.exchange_rate ?? null,
    frequency: isRecurrenceFrequency(row.frequency) ? row.frequency : 'monthly',
    anchorDate: row.anchor_date,
    nextDueDate: row.next_due_date,
    occurrenceIndex: row.occurrence_index,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

function groupPayersByExpense(rows: ExpensePayerRow[]): Map<string, ExpensePayer[]> {
  const byExpense = new Map<string, ExpensePayer[]>();
  for (const row of rows) {
    const list = byExpense.get(row.expense_id) ?? [];
    list.push({ memberId: row.member_id, amountCents: row.amount_cents });
    byExpense.set(row.expense_id, list);
  }
  return byExpense;
}

async function replaceExpensePayers(
  db: Awaited<ReturnType<typeof getDatabase>>,
  expenseId: string,
  payers: readonly ExpensePayer[] | undefined,
): Promise<void> {
  await db.runAsync('DELETE FROM expense_payers WHERE expense_id = ?;', [expenseId]);
  if (!payers || payers.length <= 1) {
    return;
  }
  for (const p of payers) {
    if (p.amountCents <= 0) continue;
    await db.runAsync(
      'INSERT INTO expense_payers (id, expense_id, member_id, amount_cents) VALUES (?, ?, ?, ?);',
      [generateId(), expenseId, p.memberId, p.amountCents],
    );
  }
}

function mapGroup(row: GroupRow): Group {
  return {
    id: row.id,
    name: row.name,
    currency: isCurrencyCode(row.currency) ? row.currency : 'EUR',
    createdAt: row.created_at,
  };
}

function mapMember(row: MemberRow): Member {
  return {
    id: row.id,
    groupId: row.group_id,
    name: row.name,
    isMe: row.is_me === 1,
  };
}

function mapExpense(row: ExpenseRow): Expense {
  const originalCurrency =
    row.original_currency && isCurrencyCode(row.original_currency)
      ? row.original_currency
      : null;

  return {
    id: row.id,
    groupId: row.group_id,
    title: row.title,
    amountCents: row.amount_cents,
    paidById: row.paid_by_id,
    category: isExpenseCategory(row.category) ? row.category : 'other',
    recurringRuleId: row.recurring_rule_id ?? null,
    splitMode: isSplitMode(row.split_mode) ? row.split_mode : 'equal',
    isSettlement: row.is_settlement === 1,
    date: row.date,
    originalCurrency,
    originalAmountCents: row.original_amount_cents ?? null,
    exchangeRate: row.exchange_rate ?? null,
  };
}

function mapSplit(row: ExpenseSplitRow): ExpenseSplit {
  return {
    id: row.id,
    expenseId: row.expense_id,
    memberId: row.member_id,
    amountOwedCents: row.amount_owed_cents,
  };
}

// ---------- Settings ----------

export type SettingKey =
  | 'default_name'
  | 'default_currency'
  | 'simplify_debts'
  | 'has_seen_onboarding';

export async function getSettings(): Promise<AppSettings> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<SettingRow>('SELECT key, value FROM settings;');
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const rawCurrency = map.get('default_currency') ?? 'EUR';
  return {
    defaultName: map.get('default_name') ?? 'Alex',
    defaultCurrency: isCurrencyCode(rawCurrency) ? rawCurrency : 'EUR',
    simplifyDebts: (map.get('simplify_debts') ?? 'true') === 'true',
    hasSeenOnboarding: map.get('has_seen_onboarding') === 'true',
  };
}

export async function updateSetting(key: SettingKey, value: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;',
    [key, value],
  );
}

// ---------- Groups & Details ----------

export interface GroupDetail {
  group: Group;
  members: Member[];
  expenses: ExpenseWithSplits[];
  regularExpenses: ExpenseWithSplits[];
  settlements: ExpenseWithSplits[];
  balances: MemberBalance[];
  totalExpensesCents: number;
}

export async function listGroupsWithSummaries(): Promise<GroupSummary[]> {
  const db = await getDatabase();
  const groupRows = await db.getAllAsync<GroupRow>(
    'SELECT id, name, currency, created_at FROM groups ORDER BY created_at DESC;',
  );
  if (groupRows.length === 0) {
    return [];
  }

  const memberRows = await db.getAllAsync<MemberRow>(
    'SELECT id, group_id, name, is_me FROM members ORDER BY is_me DESC, rowid ASC;',
  );
  const expenseRows = await db.getAllAsync<ExpenseRow>(
    `SELECT id, group_id, title, amount_cents, paid_by_id, category, recurring_rule_id, split_mode, is_settlement, date,
            original_currency, original_amount_cents, exchange_rate
     FROM expenses ORDER BY date DESC;`,
  );
  const splitRows = await db.getAllAsync<ExpenseSplitRow>(
    'SELECT id, expense_id, member_id, amount_owed_cents FROM expense_splits;',
  );
  const payerRows = await db.getAllAsync<ExpensePayerRow>(
    'SELECT id, expense_id, member_id, amount_cents FROM expense_payers;',
  );

  const splitsByExpense = new Map<string, ExpenseSplit[]>();
  for (const row of splitRows) {
    const list = splitsByExpense.get(row.expense_id) ?? [];
    list.push(mapSplit(row));
    splitsByExpense.set(row.expense_id, list);
  }
  const payersByExpense = groupPayersByExpense(payerRows);

  const membersByGroup = new Map<string, Member[]>();
  for (const row of memberRows) {
    const list = membersByGroup.get(row.group_id) ?? [];
    list.push(mapMember(row));
    membersByGroup.set(row.group_id, list);
  }

  const expensesByGroup = new Map<string, ExpenseWithSplits[]>();
  for (const row of expenseRows) {
    const list = expensesByGroup.get(row.group_id) ?? [];
    const payers = payersByExpense.get(row.id);
    list.push({
      ...mapExpense(row),
      ...(payers && payers.length > 0 ? { payers } : {}),
      splits: splitsByExpense.get(row.id) ?? [],
    });
    expensesByGroup.set(row.group_id, list);
  }

  const summaries: GroupSummary[] = groupRows.map((row) => {
    const group = mapGroup(row);
    const members = membersByGroup.get(group.id) ?? [];
    const expenses = expensesByGroup.get(group.id) ?? [];
    const balances = calculateBalances(members, expenses);

    const meMember = members.find((m) => m.isMe);
    const myBalance = meMember
      ? (balances.find((b) => b.memberId === meMember.id)?.balanceCents ?? 0)
      : null;

    let totalExpensesCents = 0;
    let lastActivityAt = group.createdAt;
    for (const exp of expenses) {
      if (!exp.isSettlement) {
        totalExpensesCents += exp.amountCents;
      }
      if (exp.date > lastActivityAt) {
        lastActivityAt = exp.date;
      }
    }

    return {
      group,
      memberCount: members.length,
      totalExpensesCents,
      lastActivityAt,
      myBalanceCents: myBalance,
    };
  });

  summaries.sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  return summaries;
}

export async function getGroupDetail(groupId: string): Promise<GroupDetail | null> {
  const db = await getDatabase();
  const groupRow = await db.getFirstAsync<GroupRow>(
    'SELECT id, name, currency, created_at FROM groups WHERE id = ?;',
    [groupId],
  );
  if (!groupRow) {
    return null;
  }

  const memberRows = await db.getAllAsync<MemberRow>(
    'SELECT id, group_id, name, is_me FROM members WHERE group_id = ? ORDER BY is_me DESC, rowid ASC;',
    [groupId],
  );
  const expenseRows = await db.getAllAsync<ExpenseRow>(
    `SELECT id, group_id, title, amount_cents, paid_by_id, category, recurring_rule_id, split_mode, is_settlement, date,
            original_currency, original_amount_cents, exchange_rate
     FROM expenses WHERE group_id = ? ORDER BY date DESC, rowid DESC;`,
    [groupId],
  );
  const splitRows = await db.getAllAsync<ExpenseSplitRow>(
    `SELECT es.id, es.expense_id, es.member_id, es.amount_owed_cents
     FROM expense_splits es
     INNER JOIN expenses e ON e.id = es.expense_id
     WHERE e.group_id = ?;`,
    [groupId],
  );
  const payerRows = await db.getAllAsync<ExpensePayerRow>(
    `SELECT ep.id, ep.expense_id, ep.member_id, ep.amount_cents
     FROM expense_payers ep
     INNER JOIN expenses e ON e.id = ep.expense_id
     WHERE e.group_id = ?;`,
    [groupId],
  );

  const splitsByExpense = new Map<string, ExpenseSplit[]>();
  for (const row of splitRows) {
    const list = splitsByExpense.get(row.expense_id) ?? [];
    list.push(mapSplit(row));
    splitsByExpense.set(row.expense_id, list);
  }
  const payersByExpense = groupPayersByExpense(payerRows);

  const group = mapGroup(groupRow);
  const members = memberRows.map(mapMember);
  const expenses: ExpenseWithSplits[] = expenseRows.map((row) => {
    const payers = payersByExpense.get(row.id);
    return {
      ...mapExpense(row),
      ...(payers && payers.length > 0 ? { payers } : {}),
      splits: splitsByExpense.get(row.id) ?? [],
    };
  });

  const regularExpenses = expenses.filter((e) => !e.isSettlement);
  const settlements = expenses.filter((e) => e.isSettlement);
  const balances = calculateBalances(members, expenses);
  const totalExpensesCents = regularExpenses.reduce((acc, e) => acc + e.amountCents, 0);

  return {
    group,
    members,
    expenses,
    regularExpenses,
    settlements,
    balances,
    totalExpensesCents,
  };
}

export async function getLockedMemberIds(groupId: string): Promise<Set<string>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ member_id: string }>(
    `SELECT DISTINCT paid_by_id AS member_id FROM expenses WHERE group_id = ?
     UNION
     SELECT DISTINCT ep.member_id AS member_id
     FROM expense_payers ep
     INNER JOIN expenses e ON e.id = ep.expense_id
     WHERE e.group_id = ?
     UNION
     SELECT DISTINCT es.member_id AS member_id
     FROM expense_splits es
     INNER JOIN expenses e ON e.id = es.expense_id
     WHERE e.group_id = ?
     UNION
     SELECT DISTINCT paid_by_id AS member_id FROM recurring_expenses WHERE group_id = ?;`,
    [groupId, groupId, groupId, groupId],
  );
  return new Set(rows.map((r) => r.member_id));
}

export interface GroupMemberInput {
  id?: string;
  name: string;
  isMe: boolean;
}

export async function createGroup(input: {
  name: string;
  currency: CurrencyCode;
  members: GroupMemberInput[];
}): Promise<string> {
  const db = await getDatabase();
  const groupId = generateId();
  const createdAt = Date.now();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO groups (id, name, currency, created_at) VALUES (?, ?, ?, ?);',
      [groupId, input.name.trim(), input.currency, createdAt],
    );

    for (const member of input.members) {
      const trimmed = member.name.trim();
      if (!trimmed) continue;
      await db.runAsync(
        'INSERT INTO members (id, group_id, name, is_me) VALUES (?, ?, ?, ?);',
        [member.id ?? generateId(), groupId, trimmed, member.isMe ? 1 : 0],
      );
    }
  });

  return groupId;
}

export async function updateGroup(
  groupId: string,
  input: {
    name: string;
    currency: CurrencyCode;
    members: GroupMemberInput[];
  },
): Promise<void> {
  const db = await getDatabase();
  const existingRows = await db.getAllAsync<MemberRow>(
    'SELECT id, group_id, name, is_me FROM members WHERE group_id = ?;',
    [groupId],
  );
  const existingIds = new Set(existingRows.map((r) => r.id));
  const incomingIds = new Set(
    input.members.map((m) => m.id).filter((id): id is string => Boolean(id)),
  );
  const lockedIds = await getLockedMemberIds(groupId);

  for (const oldId of existingIds) {
    if (!incomingIds.has(oldId) && lockedIds.has(oldId)) {
      throw new Error(
        'Impossible de supprimer un participant déjà lié à une dépense existante.',
      );
    }
  }

  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE groups SET name = ?, currency = ? WHERE id = ?;', [
      input.name.trim(),
      input.currency,
      groupId,
    ]);

    for (const oldId of existingIds) {
      if (!incomingIds.has(oldId)) {
        await db.runAsync('DELETE FROM members WHERE id = ? AND group_id = ?;', [oldId, groupId]);
      }
    }

    for (const member of input.members) {
      const trimmed = member.name.trim();
      if (!trimmed) continue;
      if (member.id && existingIds.has(member.id)) {
        await db.runAsync(
          'UPDATE members SET name = ?, is_me = ? WHERE id = ? AND group_id = ?;',
          [trimmed, member.isMe ? 1 : 0, member.id, groupId],
        );
      } else {
        await db.runAsync(
          'INSERT INTO members (id, group_id, name, is_me) VALUES (?, ?, ?, ?);',
          [member.id ?? generateId(), groupId, trimmed, member.isMe ? 1 : 0],
        );
      }
    }
  });
}

export async function deleteGroup(groupId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM groups WHERE id = ?;', [groupId]);
}

// ---------- Expenses & Settlements ----------

export async function getExpenseById(expenseId: string): Promise<ExpenseWithSplits | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<ExpenseRow>(
    `SELECT id, group_id, title, amount_cents, paid_by_id, category, recurring_rule_id, split_mode, is_settlement, date,
            original_currency, original_amount_cents, exchange_rate
     FROM expenses WHERE id = ?;`,
    [expenseId],
  );
  if (!row) {
    return null;
  }
  const splitRows = await db.getAllAsync<ExpenseSplitRow>(
    'SELECT id, expense_id, member_id, amount_owed_cents FROM expense_splits WHERE expense_id = ?;',
    [expenseId],
  );
  const payerRows = await db.getAllAsync<ExpensePayerRow>(
    'SELECT id, expense_id, member_id, amount_cents FROM expense_payers WHERE expense_id = ?;',
    [expenseId],
  );
  const payers = payerRows.map((r) => ({ memberId: r.member_id, amountCents: r.amount_cents }));
  return {
    ...mapExpense(row),
    ...(payers.length > 0 ? { payers } : {}),
    splits: splitRows.map(mapSplit),
  };
}

export async function createExpense(input: {
  id?: string;
  groupId: string;
  title: string;
  amountCents: number;
  paidById: string;
  payers?: ExpensePayer[];
  category?: ExpenseCategory;
  recurringRuleId?: string | null;
  splitMode: SplitMode;
  date: number;
  splits: SplitAllocation[];
  originalCurrency?: CurrencyCode | null;
  originalAmountCents?: number | null;
  exchangeRate?: number | null;
}): Promise<string> {
  const db = await getDatabase();
  const expenseId = input.id ?? generateId();
  const effectivePaidById =
    input.payers && input.payers.length > 0
      ? getPrimaryPayerId(input.payers, input.paidById)
      : input.paidById;
  const effectiveCategory: ExpenseCategory = input.category ?? 'other';

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO expenses (
         id, group_id, title, amount_cents, paid_by_id, category, recurring_rule_id, split_mode, is_settlement, date,
         original_currency, original_amount_cents, exchange_rate
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?);`,
      [
        expenseId,
        input.groupId,
        input.title.trim(),
        input.amountCents,
        effectivePaidById,
        effectiveCategory,
        input.recurringRuleId ?? null,
        input.splitMode,
        input.date,
        input.originalCurrency ?? null,
        input.originalAmountCents ?? null,
        input.exchangeRate ?? null,
      ],
    );

    for (const split of input.splits) {
      if (split.amountOwedCents <= 0) continue;
      await db.runAsync(
        'INSERT INTO expense_splits (id, expense_id, member_id, amount_owed_cents) VALUES (?, ?, ?, ?);',
        [generateId(), expenseId, split.memberId, split.amountOwedCents],
      );
    }

    await replaceExpensePayers(db, expenseId, input.payers);
  });

  return expenseId;
}

export async function updateExpense(
  expenseId: string,
  input: {
    title: string;
    amountCents: number;
    paidById: string;
    payers?: ExpensePayer[];
    category?: ExpenseCategory;
    splitMode: SplitMode;
    date: number;
    splits: SplitAllocation[];
    originalCurrency?: CurrencyCode | null;
    originalAmountCents?: number | null;
    exchangeRate?: number | null;
  },
): Promise<void> {
  const db = await getDatabase();
  const effectivePaidById =
    input.payers && input.payers.length > 0
      ? getPrimaryPayerId(input.payers, input.paidById)
      : input.paidById;
  const effectiveCategory: ExpenseCategory = input.category ?? 'other';

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE expenses
       SET title = ?, amount_cents = ?, paid_by_id = ?, category = ?, split_mode = ?, date = ?,
           original_currency = ?, original_amount_cents = ?, exchange_rate = ?
       WHERE id = ?;`,
      [
        input.title.trim(),
        input.amountCents,
        effectivePaidById,
        effectiveCategory,
        input.splitMode,
        input.date,
        input.originalCurrency ?? null,
        input.originalAmountCents ?? null,
        input.exchangeRate ?? null,
        expenseId,
      ],
    );

    await db.runAsync('DELETE FROM expense_splits WHERE expense_id = ?;', [expenseId]);

    for (const split of input.splits) {
      if (split.amountOwedCents <= 0) continue;
      await db.runAsync(
        'INSERT INTO expense_splits (id, expense_id, member_id, amount_owed_cents) VALUES (?, ?, ?, ?);',
        [generateId(), expenseId, split.memberId, split.amountOwedCents],
      );
    }

    await replaceExpensePayers(db, expenseId, input.payers);
  });
}

export async function deleteExpense(expenseId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM expenses WHERE id = ?;', [expenseId]);
}

export async function recordSettlement(input: {
  groupId: string;
  fromMemberId: string;
  toMemberId: string;
  amountCents: number;
  date?: number;
}): Promise<string> {
  const db = await getDatabase();
  const expenseId = generateId();
  const timestamp = input.date ?? Date.now();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO expenses (id, group_id, title, amount_cents, paid_by_id, split_mode, is_settlement, date)
       VALUES (?, ?, ?, ?, ?, 'exact', 1, ?);`,
      [expenseId, input.groupId, 'Remboursement', input.amountCents, input.fromMemberId, timestamp],
    );

    await db.runAsync(
      'INSERT INTO expense_splits (id, expense_id, member_id, amount_owed_cents) VALUES (?, ?, ?, ?);',
      [generateId(), expenseId, input.toMemberId, input.amountCents],
    );
  });

  return expenseId;
}

export async function deleteSettlement(expenseId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM expenses WHERE id = ? AND is_settlement = 1;', [expenseId]);
}

// ---------- Backup / Restore / Reset ----------

export async function exportAllData(): Promise<BackupPayload> {
  const db = await getDatabase();
  const settings = await db.getAllAsync<SettingRow>('SELECT key, value FROM settings;');
  const groups = await db.getAllAsync<GroupRow>(
    'SELECT id, name, currency, created_at FROM groups;',
  );
  const members = await db.getAllAsync<MemberRow>(
    'SELECT id, group_id, name, is_me FROM members;',
  );
  const expenses = await db.getAllAsync<ExpenseRow>(
    `SELECT id, group_id, title, amount_cents, paid_by_id, category, recurring_rule_id, split_mode, is_settlement, date,
            original_currency, original_amount_cents, exchange_rate
     FROM expenses;`,
  );
  const expense_splits = await db.getAllAsync<ExpenseSplitRow>(
    'SELECT id, expense_id, member_id, amount_owed_cents FROM expense_splits;',
  );
  const expense_payers = await db.getAllAsync<ExpensePayerRow>(
    'SELECT id, expense_id, member_id, amount_cents FROM expense_payers;',
  );
  const recurring_expenses = await db.getAllAsync<RecurringExpenseRow>(
    `SELECT id, group_id, title, amount_cents, paid_by_id, payers_json, category, split_mode, splits_json,
            original_currency, original_amount_cents, exchange_rate, frequency, anchor_date, next_due_date,
            occurrence_index, is_active, created_at
     FROM recurring_expenses;`,
  );

  return {
    version: 5,
    exportedAt: Date.now(),
    settings,
    groups,
    members,
    expenses,
    expense_splits,
    expense_payers,
    recurring_expenses: recurring_expenses.map((r) => ({
      ...r,
      category: isExpenseCategory(r.category) ? r.category : 'other',
    })),
  };
}

export async function importAllData(payload: BackupPayload): Promise<void> {
  const db = await getDatabase();

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM expense_payers;
      DELETE FROM expense_splits;
      DELETE FROM expenses;
      DELETE FROM recurring_expenses;
      DELETE FROM members;
      DELETE FROM groups;
      DELETE FROM settings;
    `);

    for (const s of payload.settings) {
      await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?);', [s.key, s.value]);
    }
    await db.execAsync(`
      INSERT OR IGNORE INTO settings (key, value) VALUES ('default_name', 'Alex');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('default_currency', 'EUR');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('simplify_debts', 'true');
    `);

    for (const g of payload.groups) {
      await db.runAsync(
        'INSERT INTO groups (id, name, currency, created_at) VALUES (?, ?, ?, ?);',
        [g.id, g.name, g.currency, g.created_at],
      );
    }

    for (const m of payload.members) {
      await db.runAsync(
        'INSERT INTO members (id, group_id, name, is_me) VALUES (?, ?, ?, ?);',
        [m.id, m.group_id, m.name, m.is_me],
      );
    }

    for (const r of payload.recurring_expenses ?? []) {
      const cat = isExpenseCategory(r.category) ? r.category : 'other';
      await db.runAsync(
        `INSERT INTO recurring_expenses (
           id, group_id, title, amount_cents, paid_by_id, payers_json, category, split_mode, splits_json,
           original_currency, original_amount_cents, exchange_rate, frequency, anchor_date, next_due_date,
           occurrence_index, is_active, created_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          r.id,
          r.group_id,
          r.title,
          r.amount_cents,
          r.paid_by_id,
          r.payers_json ?? null,
          cat,
          r.split_mode,
          r.splits_json,
          r.original_currency ?? null,
          r.original_amount_cents ?? null,
          r.exchange_rate ?? null,
          r.frequency,
          r.anchor_date,
          r.next_due_date,
          r.occurrence_index,
          r.is_active,
          r.created_at,
        ],
      );
    }

    const importedRuleIds = new Set((payload.recurring_expenses ?? []).map((r) => r.id));

    for (const e of payload.expenses) {
      const cat = isExpenseCategory(e.category) ? e.category : 'other';
      const ruleId =
        e.recurring_rule_id && importedRuleIds.has(e.recurring_rule_id)
          ? e.recurring_rule_id
          : null;
      await db.runAsync(
        `INSERT INTO expenses (
           id, group_id, title, amount_cents, paid_by_id, category, recurring_rule_id, split_mode, is_settlement, date,
           original_currency, original_amount_cents, exchange_rate
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          e.id,
          e.group_id,
          e.title,
          e.amount_cents,
          e.paid_by_id,
          cat,
          ruleId,
          e.split_mode,
          e.is_settlement,
          e.date,
          e.original_currency ?? null,
          e.original_amount_cents ?? null,
          e.exchange_rate ?? null,
        ],
      );
    }

    for (const sp of payload.expense_splits) {
      await db.runAsync(
        'INSERT INTO expense_splits (id, expense_id, member_id, amount_owed_cents) VALUES (?, ?, ?, ?);',
        [sp.id, sp.expense_id, sp.member_id, sp.amount_owed_cents],
      );
    }

    for (const ep of payload.expense_payers ?? []) {
      if (ep.amount_cents <= 0) continue;
      await db.runAsync(
        'INSERT INTO expense_payers (id, expense_id, member_id, amount_cents) VALUES (?, ?, ?, ?);',
        [ep.id, ep.expense_id, ep.member_id, ep.amount_cents],
      );
    }
  });
}

export async function resetAllData(): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM expense_payers;
      DELETE FROM expense_splits;
      DELETE FROM expenses;
      DELETE FROM recurring_expenses;
      DELETE FROM members;
      DELETE FROM groups;
      DELETE FROM settings;
      INSERT INTO settings (key, value) VALUES ('default_name', 'Alex');
      INSERT INTO settings (key, value) VALUES ('default_currency', 'EUR');
      INSERT INTO settings (key, value) VALUES ('simplify_debts', 'true');
      INSERT INTO settings (key, value) VALUES ('has_seen_onboarding', 'true');
    `);
  });
}

// ---------- Recurring Expenses ----------

export async function listRecurringExpenses(groupId: string): Promise<RecurringExpense[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<RecurringExpenseRow>(
    `SELECT id, group_id, title, amount_cents, paid_by_id, payers_json, category, split_mode, splits_json,
            original_currency, original_amount_cents, exchange_rate, frequency, anchor_date, next_due_date,
            occurrence_index, is_active, created_at
     FROM recurring_expenses
     WHERE group_id = ?
     ORDER BY is_active DESC, next_due_date ASC, created_at DESC;`,
    [groupId],
  );
  return rows.map(mapRecurringExpense);
}

export async function getRecurringExpenseById(ruleId: string): Promise<RecurringExpense | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<RecurringExpenseRow>(
    `SELECT id, group_id, title, amount_cents, paid_by_id, payers_json, category, split_mode, splits_json,
            original_currency, original_amount_cents, exchange_rate, frequency, anchor_date, next_due_date,
            occurrence_index, is_active, created_at
     FROM recurring_expenses WHERE id = ?;`,
    [ruleId],
  );
  return row ? mapRecurringExpense(row) : null;
}

export async function createRecurringExpense(input: {
  groupId: string;
  title: string;
  amountCents: number;
  paidById: string;
  payers?: ExpensePayer[];
  category?: ExpenseCategory;
  splitMode: SplitMode;
  splits: SplitAllocation[];
  originalCurrency?: CurrencyCode | null;
  originalAmountCents?: number | null;
  exchangeRate?: number | null;
  frequency: RecurrenceFrequency;
  anchorDate: number;
  createInitialOccurrence?: boolean;
}): Promise<{ ruleId: string; initialExpenseId: string | null }> {
  const db = await getDatabase();
  const ruleId = generateId();
  const now = Date.now();
  const effectivePaidById =
    input.payers && input.payers.length > 0
      ? getPrimaryPayerId(input.payers, input.paidById)
      : input.paidById;
  const effectiveCategory: ExpenseCategory = input.category ?? 'other';
  const createInitial = input.createInitialOccurrence ?? true;
  const initialIndex = createInitial ? 1 : 0;
  const nextDueDate = computeOccurrenceDate(input.anchorDate, input.frequency, initialIndex);
  const initialExpenseId = createInitial
    ? deterministicRecurringExpenseId(ruleId, input.anchorDate)
    : null;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO recurring_expenses (
         id, group_id, title, amount_cents, paid_by_id, payers_json, category, split_mode, splits_json,
         original_currency, original_amount_cents, exchange_rate, frequency, anchor_date, next_due_date,
         occurrence_index, is_active, created_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?);`,
      [
        ruleId,
        input.groupId,
        input.title.trim(),
        input.amountCents,
        effectivePaidById,
        input.payers && input.payers.length > 0 ? JSON.stringify(input.payers) : null,
        effectiveCategory,
        input.splitMode,
        JSON.stringify(
          input.splits.map((s) => ({ memberId: s.memberId, amountOwedCents: s.amountOwedCents })),
        ),
        input.originalCurrency ?? null,
        input.originalAmountCents ?? null,
        input.exchangeRate ?? null,
        input.frequency,
        input.anchorDate,
        nextDueDate,
        initialIndex,
        now,
      ],
    );

    if (initialExpenseId) {
      await db.runAsync(
        `INSERT INTO expenses (
           id, group_id, title, amount_cents, paid_by_id, category, recurring_rule_id, split_mode, is_settlement, date,
           original_currency, original_amount_cents, exchange_rate
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?);`,
        [
          initialExpenseId,
          input.groupId,
          input.title.trim(),
          input.amountCents,
          effectivePaidById,
          effectiveCategory,
          ruleId,
          input.splitMode,
          input.anchorDate,
          input.originalCurrency ?? null,
          input.originalAmountCents ?? null,
          input.exchangeRate ?? null,
        ],
      );

      for (const split of input.splits) {
        if (split.amountOwedCents <= 0) continue;
        await db.runAsync(
          'INSERT INTO expense_splits (id, expense_id, member_id, amount_owed_cents) VALUES (?, ?, ?, ?);',
          [generateId(), initialExpenseId, split.memberId, split.amountOwedCents],
        );
      }

      await replaceExpensePayers(db, initialExpenseId, input.payers);
    }
  });

  return { ruleId, initialExpenseId };
}

export async function updateRecurringExpense(
  ruleId: string,
  input: {
    title: string;
    amountCents: number;
    paidById: string;
    payers?: ExpensePayer[];
    category?: ExpenseCategory;
    splitMode: SplitMode;
    splits: SplitAllocation[];
    originalCurrency?: CurrencyCode | null;
    originalAmountCents?: number | null;
    exchangeRate?: number | null;
    frequency: RecurrenceFrequency;
    anchorDate: number;
  },
): Promise<void> {
  const db = await getDatabase();
  const existing = await getRecurringExpenseById(ruleId);
  if (!existing) return;

  const effectivePaidById =
    input.payers && input.payers.length > 0
      ? getPrimaryPayerId(input.payers, input.paidById)
      : input.paidById;
  const effectiveCategory: ExpenseCategory = input.category ?? 'other';
  const nextFuture = computeNextFutureDueDate(
    input.anchorDate,
    input.frequency,
    existing.occurrenceIndex,
  );

  await db.runAsync(
    `UPDATE recurring_expenses
     SET title = ?, amount_cents = ?, paid_by_id = ?, payers_json = ?, category = ?, split_mode = ?, splits_json = ?,
         original_currency = ?, original_amount_cents = ?, exchange_rate = ?,
         frequency = ?, anchor_date = ?, next_due_date = ?, occurrence_index = ?
     WHERE id = ?;`,
    [
      input.title.trim(),
      input.amountCents,
      effectivePaidById,
      input.payers && input.payers.length > 0 ? JSON.stringify(input.payers) : null,
      effectiveCategory,
      input.splitMode,
      JSON.stringify(
        input.splits.map((s) => ({ memberId: s.memberId, amountOwedCents: s.amountOwedCents })),
      ),
      input.originalCurrency ?? null,
      input.originalAmountCents ?? null,
      input.exchangeRate ?? null,
      input.frequency,
      input.anchorDate,
      nextFuture.nextDueDate,
      nextFuture.nextOccurrenceIndex,
      ruleId,
    ],
  );
}

export async function toggleRecurringExpense(
  ruleId: string,
  isActive: boolean,
  nowMs: number = Date.now(),
): Promise<void> {
  const db = await getDatabase();
  const existing = await getRecurringExpenseById(ruleId);
  if (!existing) return;

  if (isActive && existing.nextDueDate <= endOfUtcDay(nowMs)) {
    const resumed = computeNextFutureDueDate(
      existing.anchorDate,
      existing.frequency,
      existing.occurrenceIndex,
      nowMs,
    );
    await db.runAsync(
      'UPDATE recurring_expenses SET is_active = 1, next_due_date = ?, occurrence_index = ? WHERE id = ?;',
      [resumed.nextDueDate, resumed.nextOccurrenceIndex, ruleId],
    );
  } else {
    await db.runAsync('UPDATE recurring_expenses SET is_active = ? WHERE id = ?;', [
      isActive ? 1 : 0,
      ruleId,
    ]);
  }
}

export async function deleteRecurringExpense(ruleId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM recurring_expenses WHERE id = ?;', [ruleId]);
}

export async function processDueRecurringExpenses(
  groupId?: string,
  nowMs: number = Date.now(),
): Promise<{
  createdExpenses: { id: string; groupId: string }[];
  updatedRules: { id: string; groupId: string }[];
}> {
  const db = await getDatabase();
  const cutoff = endOfUtcDay(nowMs);

  const dueRows = groupId
    ? await db.getAllAsync<RecurringExpenseRow>(
        `SELECT id, group_id, title, amount_cents, paid_by_id, payers_json, category, split_mode, splits_json,
                original_currency, original_amount_cents, exchange_rate, frequency, anchor_date, next_due_date,
                occurrence_index, is_active, created_at
         FROM recurring_expenses
         WHERE group_id = ? AND is_active = 1 AND next_due_date <= ?;`,
        [groupId, cutoff],
      )
    : await db.getAllAsync<RecurringExpenseRow>(
        `SELECT id, group_id, title, amount_cents, paid_by_id, payers_json, category, split_mode, splits_json,
                original_currency, original_amount_cents, exchange_rate, frequency, anchor_date, next_due_date,
                occurrence_index, is_active, created_at
         FROM recurring_expenses
         WHERE is_active = 1 AND next_due_date <= ?;`,
        [cutoff],
      );

  if (dueRows.length === 0) {
    return { createdExpenses: [], updatedRules: [] };
  }

  const createdExpenses: { id: string; groupId: string }[] = [];
  const updatedRules: { id: string; groupId: string }[] = [];

  await db.withTransactionAsync(async () => {
    for (const row of dueRows) {
      const rule = mapRecurringExpense(row);
      const due = collectDueOccurrences(
        {
          ruleId: rule.id,
          frequency: rule.frequency,
          anchorDate: rule.anchorDate,
          occurrenceIndex: rule.occurrenceIndex,
          nextDueDate: rule.nextDueDate,
        },
        nowMs,
        24,
      );

      if (due.occurrences.length === 0) {
        continue;
      }

      const memberRows = await db.getAllAsync<{ id: string }>(
        'SELECT id FROM members WHERE group_id = ?;',
        [rule.groupId],
      );
      const validMembers = new Set(memberRows.map((m) => m.id));
      if (!validMembers.has(rule.paidById)) {
        continue;
      }

      for (const occ of due.occurrences) {
        const alreadyExists = await db.getFirstAsync<{ id: string }>(
          'SELECT id FROM expenses WHERE id = ?;',
          [occ.deterministicExpenseId],
        );
        if (!alreadyExists) {
          await db.runAsync(
            `INSERT INTO expenses (
               id, group_id, title, amount_cents, paid_by_id, category, recurring_rule_id, split_mode, is_settlement, date,
               original_currency, original_amount_cents, exchange_rate
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?);`,
            [
              occ.deterministicExpenseId,
              rule.groupId,
              rule.title,
              rule.amountCents,
              rule.paidById,
              rule.category,
              rule.id,
              rule.splitMode,
              occ.dueDate,
              rule.originalCurrency ?? null,
              rule.originalAmountCents ?? null,
              rule.exchangeRate ?? null,
            ],
          );

          for (const sp of rule.splits) {
            if (sp.amountOwedCents <= 0 || !validMembers.has(sp.memberId)) continue;
            await db.runAsync(
              'INSERT INTO expense_splits (id, expense_id, member_id, amount_owed_cents) VALUES (?, ?, ?, ?);',
              [generateId(), occ.deterministicExpenseId, sp.memberId, sp.amountOwedCents],
            );
          }

          if (rule.payers && rule.payers.length > 1) {
            const validPayers = rule.payers.filter(
              (p) => p.amountCents > 0 && validMembers.has(p.memberId),
            );
            await replaceExpensePayers(db, occ.deterministicExpenseId, validPayers);
          }

          createdExpenses.push({ id: occ.deterministicExpenseId, groupId: rule.groupId });
        }
      }

      await db.runAsync(
        'UPDATE recurring_expenses SET next_due_date = ?, occurrence_index = ? WHERE id = ?;',
        [due.nextDueDate, due.nextOccurrenceIndex, rule.id],
      );
      updatedRules.push({ id: rule.id, groupId: rule.groupId });
    }
  });

  return { createdExpenses, updatedRules };
}
