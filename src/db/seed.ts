import { calculateEqualSplits } from '../domain/balance';
import { getDatabase } from './client';
import { generateId } from './ids';
import { getSettings } from './repositories';

const DAY_MS = 86_400_000;

/**
 * Loads realistic sample groups ONLY when explicitly requested from Settings.
 * Never invoked automatically on app launch.
 */
export async function loadSampleData(): Promise<void> {
  const db = await getDatabase();
  const settings = await getSettings();
  const meName = settings.defaultName.trim() || 'Alex';
  const now = Date.now();

  await db.withTransactionAsync(async () => {
    // 1. Week-end à Rome (4 personnes, Total 310,00 €, Vous: +42,50 €)
    const romeId = generateId();
    const romeMe = generateId();
    const romeCamille = generateId();
    const romeThomas = generateId();
    const romeLea = generateId();
    const romeAll = [romeMe, romeCamille, romeThomas, romeLea];

    await db.runAsync(
      'INSERT INTO groups (id, name, currency, created_at) VALUES (?, ?, ?, ?);',
      [romeId, 'Week-end à Rome', 'EUR', now - 4 * DAY_MS],
    );
    for (const [id, name, isMe] of [
      [romeMe, meName, 1],
      [romeCamille, 'Camille', 0],
      [romeThomas, 'Thomas', 0],
      [romeLea, 'Léa', 0],
    ] as const) {
      await db.runAsync(
        'INSERT INTO members (id, group_id, name, is_me) VALUES (?, ?, ?, ?);',
        [id, romeId, name, isMe],
      );
    }

    const romeExpenses = [
      { title: 'Trattoria Da Enzo', amount: 9600, paidBy: romeMe, category: 'food', date: now - 1 * DAY_MS },
      { title: 'Billets Colisée', amount: 9200, paidBy: romeCamille, category: 'activities', date: now - 1 * DAY_MS - 3600_000 },
      { title: 'Taxi Fiumicino', amount: 5400, paidBy: romeThomas, category: 'transport', date: now - 2 * DAY_MS },
      { title: "Café Sant'Eustachio", amount: 2400, paidBy: romeMe, category: 'food', date: now - 2 * DAY_MS - 7200_000 },
      { title: 'Glacier Giolitti', amount: 4400, paidBy: romeLea, category: 'food', date: now - 3 * DAY_MS },
    ];

    for (const exp of romeExpenses) {
      const expId = generateId();
      await db.runAsync(
        `INSERT INTO expenses (id, group_id, title, amount_cents, paid_by_id, category, split_mode, is_settlement, date)
         VALUES (?, ?, ?, ?, ?, ?, 'equal', 0, ?);`,
        [expId, romeId, exp.title, exp.amount, exp.paidBy, exp.category, exp.date],
      );
      for (const s of calculateEqualSplits(exp.amount, romeAll)) {
        await db.runAsync(
          'INSERT INTO expense_splits (id, expense_id, member_id, amount_owed_cents) VALUES (?, ?, ?, ?);',
          [generateId(), expId, s.memberId, s.amountOwedCents],
        );
      }
    }

    // 2. Coloc Rue Oberkampf (3 personnes, Vous: -18,00 €)
    const colocId = generateId();
    const colocMe = generateId();
    const colocHugo = generateId();
    const colocInes = generateId();
    const colocAll = [colocMe, colocHugo, colocInes];

    await db.runAsync(
      'INSERT INTO groups (id, name, currency, created_at) VALUES (?, ?, ?, ?);',
      [colocId, 'Coloc Rue Oberkampf', 'EUR', now - 10 * DAY_MS],
    );
    for (const [id, name, isMe] of [
      [colocMe, meName, 1],
      [colocHugo, 'Hugo', 0],
      [colocInes, 'Inès', 0],
    ] as const) {
      await db.runAsync(
        'INSERT INTO members (id, group_id, name, is_me) VALUES (?, ?, ?, ?);',
        [id, colocId, name, isMe],
      );
    }

    const colocExpId = generateId();
    await db.runAsync(
      `INSERT INTO expenses (id, group_id, title, amount_cents, paid_by_id, category, split_mode, is_settlement, date)
       VALUES (?, ?, ?, ?, ?, 'groceries', 'equal', 0, ?);`,
      [colocExpId, colocId, 'Courses mensuelles', 5400, colocHugo, now - 4 * DAY_MS],
    );
    for (const s of calculateEqualSplits(5400, colocAll)) {
      await db.runAsync(
        'INSERT INTO expense_splits (id, expense_id, member_id, amount_owed_cents) VALUES (?, ?, ?, ?);',
        [generateId(), colocExpId, s.memberId, s.amountOwedCents],
      );
    }
    await db.runAsync(
      'INSERT INTO expense_payers (id, expense_id, member_id, amount_cents) VALUES (?, ?, ?, ?);',
      [generateId(), colocExpId, colocHugo, 3400],
    );
    await db.runAsync(
      'INSERT INTO expense_payers (id, expense_id, member_id, amount_cents) VALUES (?, ?, ?, ?);',
      [generateId(), colocExpId, colocInes, 2000],
    );

    // 3. Ski Chamonix 2026 (6 personnes, équilibré 0,00 € avec règlement enregistré)
    const skiId = generateId();
    const skiMe = generateId();
    const skiNames = ['Clara', 'Mathis', 'Nina', 'Julien', 'Paul'] as const;
    const skiIds = [skiMe, ...skiNames.map(() => generateId())];

    await db.runAsync(
      'INSERT INTO groups (id, name, currency, created_at) VALUES (?, ?, ?, ?);',
      [skiId, 'Ski Chamonix 2026', 'EUR', now - 20 * DAY_MS],
    );
    await db.runAsync(
      'INSERT INTO members (id, group_id, name, is_me) VALUES (?, ?, ?, 1);',
      [skiMe, skiId, meName],
    );
    for (let i = 0; i < skiNames.length; i++) {
      const mId = skiIds[i + 1];
      const mName = skiNames[i];
      if (!mId || !mName) continue;
      await db.runAsync(
        'INSERT INTO members (id, group_id, name, is_me) VALUES (?, ?, ?, 0);',
        [mId, skiId, mName],
      );
    }

    const skiExpId = generateId();
    await db.runAsync(
      `INSERT INTO expenses (id, group_id, title, amount_cents, paid_by_id, category, split_mode, is_settlement, date)
       VALUES (?, ?, ?, ?, ?, 'lodging', 'equal', 0, ?);`,
      [skiExpId, skiId, 'Chalet et forfaits', 12000, skiMe, now - 18 * DAY_MS],
    );
    for (const s of calculateEqualSplits(12000, skiIds)) {
      await db.runAsync(
        'INSERT INTO expense_splits (id, expense_id, member_id, amount_owed_cents) VALUES (?, ?, ?, ?);',
        [generateId(), skiExpId, s.memberId, s.amountOwedCents],
      );
    }
    // Settle all 5 other members to demonstrate "Déjà réglés" & "équilibré"
    for (let i = 1; i < skiIds.length; i++) {
      const debtorId = skiIds[i];
      if (!debtorId) continue;
      const settleId = generateId();
      await db.runAsync(
        `INSERT INTO expenses (id, group_id, title, amount_cents, paid_by_id, split_mode, is_settlement, date)
         VALUES (?, ?, ?, ?, ?, 'exact', 1, ?);`,
        [settleId, skiId, 'Remboursement', 2000, debtorId, now - 16 * DAY_MS + i * 1000],
      );
      await db.runAsync(
        'INSERT INTO expense_splits (id, expense_id, member_id, amount_owed_cents) VALUES (?, ?, ?, ?);',
        [generateId(), settleId, skiMe, 2000],
      );
    }
  });
}
