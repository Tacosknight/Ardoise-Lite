import type { SQLiteDatabase } from 'expo-sqlite';

const LATEST_VERSION = 1;

export async function runMigrations(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync('PRAGMA journal_mode = WAL;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  const currentVersion = row?.user_version ?? 0;

  if (currentVersion < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS groups (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          currency TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS members (
          id TEXT PRIMARY KEY NOT NULL,
          group_id TEXT NOT NULL,
          name TEXT NOT NULL,
          is_me INTEGER NOT NULL DEFAULT 0,
          FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS recurring_expenses (
          id TEXT PRIMARY KEY NOT NULL,
          group_id TEXT NOT NULL,
          title TEXT NOT NULL,
          amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
          paid_by_id TEXT NOT NULL,
          payers_json TEXT,
          category TEXT NOT NULL DEFAULT 'other',
          split_mode TEXT NOT NULL CHECK (split_mode IN ('equal', 'exact', 'percent')),
          splits_json TEXT NOT NULL,
          original_currency TEXT,
          original_amount_cents INTEGER,
          exchange_rate REAL,
          frequency TEXT NOT NULL CHECK (frequency IN ('weekly', 'biweekly', 'monthly', 'yearly')),
          anchor_date INTEGER NOT NULL,
          next_due_date INTEGER NOT NULL,
          occurrence_index INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at INTEGER NOT NULL,
          FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
          FOREIGN KEY (paid_by_id) REFERENCES members(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS expenses (
          id TEXT PRIMARY KEY NOT NULL,
          group_id TEXT NOT NULL,
          title TEXT NOT NULL,
          amount_cents INTEGER NOT NULL,
          paid_by_id TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'other',
          recurring_rule_id TEXT REFERENCES recurring_expenses(id) ON DELETE SET NULL,
          split_mode TEXT NOT NULL CHECK (split_mode IN ('equal', 'exact', 'percent')),
          is_settlement INTEGER NOT NULL DEFAULT 0,
          date INTEGER NOT NULL,
          original_currency TEXT,
          original_amount_cents INTEGER,
          exchange_rate REAL,
          FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
          FOREIGN KEY (paid_by_id) REFERENCES members(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS expense_splits (
          id TEXT PRIMARY KEY NOT NULL,
          expense_id TEXT NOT NULL,
          member_id TEXT NOT NULL,
          amount_owed_cents INTEGER NOT NULL,
          FOREIGN KEY (expense_id) REFERENCES expenses(id) ON DELETE CASCADE,
          FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS expense_payers (
          id TEXT PRIMARY KEY NOT NULL,
          expense_id TEXT NOT NULL,
          member_id TEXT NOT NULL,
          amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
          FOREIGN KEY (expense_id) REFERENCES expenses(id) ON DELETE CASCADE,
          FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_members_group_id ON members(group_id);
        CREATE INDEX IF NOT EXISTS idx_expenses_group_date ON expenses(group_id, date DESC);
        CREATE INDEX IF NOT EXISTS idx_expense_splits_expense_id ON expense_splits(expense_id);
        CREATE INDEX IF NOT EXISTS idx_expense_splits_member_id ON expense_splits(member_id);
        CREATE INDEX IF NOT EXISTS idx_expense_payers_expense ON expense_payers(expense_id);
        CREATE INDEX IF NOT EXISTS idx_recurring_group ON recurring_expenses(group_id);
        CREATE INDEX IF NOT EXISTS idx_recurring_due ON recurring_expenses(is_active, next_due_date);

        INSERT OR IGNORE INTO settings (key, value) VALUES ('default_name', 'Alex');
        INSERT OR IGNORE INTO settings (key, value) VALUES ('default_currency', 'EUR');
        INSERT OR IGNORE INTO settings (key, value) VALUES ('simplify_debts', 'true');
        INSERT OR IGNORE INTO settings (key, value) VALUES ('has_seen_onboarding', 'false');
      `);

      await db.execAsync(`PRAGMA user_version = ${LATEST_VERSION};`);
    });
  }
}
