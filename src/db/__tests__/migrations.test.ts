import type { SQLiteDatabase } from 'expo-sqlite';
import { runMigrations } from '../migrations';

function createMockDatabase(initialVersion = 0) {
  let userVersion = initialVersion;
  const executedSql: string[] = [];

  const db = {
    async execAsync(sql: string) {
      executedSql.push(sql);
      const matches = [...sql.matchAll(/PRAGMA\s+user_version\s*=\s*(\d+)/gi)];
      const last = matches[matches.length - 1];
      if (last?.[1]) {
        userVersion = Number(last[1]);
      }
    },
    async getFirstAsync<T>(sql: string): Promise<T | null> {
      executedSql.push(sql);
      if (/PRAGMA\s+user_version/i.test(sql)) {
        return { user_version: userVersion } as T;
      }
      return null;
    },
    async runAsync(sql: string) {
      executedSql.push(sql);
      return { changes: 1, lastInsertRowId: 1 };
    },
    async withTransactionAsync(task: () => Promise<void>) {
      await task();
    },
  };

  return {
    db: db as unknown as SQLiteDatabase,
    getVersion: () => userVersion,
    getSql: () => executedSql.join('\n'),
    clearSql: () => {
      executedSql.length = 0;
    },
  };
}

describe('runMigrations (Ardoise Lite)', () => {
  it('creates clean local schema at v1 without sync tables or columns', async () => {
    const mock = createMockDatabase(0);
    await runMigrations(mock.db);

    expect(mock.getVersion()).toBe(1);
    const sql = mock.getSql();
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS groups');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS recurring_expenses');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS expense_payers');
    expect(sql).not.toContain('sync_queue');
    expect(sql).not.toContain('invite_code');
    expect(sql).not.toContain('is_shared');
  });

  it('is idempotent when database is already up to date', async () => {
    const mock = createMockDatabase(1);
    await runMigrations(mock.db);

    expect(mock.getVersion()).toBe(1);
    const sql = mock.getSql();
    expect(sql).not.toContain('CREATE TABLE');
  });
});
