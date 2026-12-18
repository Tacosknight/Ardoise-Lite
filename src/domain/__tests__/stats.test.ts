import { calculateGroupStats } from '../stats';
import { ExpenseWithSplits, Member } from '../types';

const makeMember = (id: string, name: string, isMe = false): Member => ({
  id,
  groupId: 'g1',
  name,
  isMe,
});

const DAY_MS = 24 * 60 * 60 * 1000;

describe('calculateGroupStats', () => {
  const alice = makeMember('m1', 'Alice', true);
  const bob = makeMember('m2', 'Bob');
  const charlie = makeMember('m3', 'Charlie');
  const members = [alice, bob, charlie];
  const now = Date.UTC(2026, 6, 20, 12, 0, 0);

  const expenses: ExpenseWithSplits[] = [
    {
      id: 'e1',
      groupId: 'g1',
      title: 'Dîner',
      amountCents: 6000,
      paidById: 'm1',
      payers: [
        { memberId: 'm1', amountCents: 4000 },
        { memberId: 'm2', amountCents: 2000 },
      ],
      category: 'food',
      splitMode: 'equal',
      isSettlement: false,
      date: now - 2 * DAY_MS,
      splits: [
        { id: 's1', expenseId: 'e1', memberId: 'm1', amountOwedCents: 2000 },
        { id: 's2', expenseId: 'e1', memberId: 'm2', amountOwedCents: 2000 },
        { id: 's3', expenseId: 'e1', memberId: 'm3', amountOwedCents: 2000 },
      ],
    },
    {
      id: 'e2',
      groupId: 'g1',
      title: 'Train',
      amountCents: 9000,
      paidById: 'm3',
      category: 'transport',
      splitMode: 'equal',
      isSettlement: false,
      date: now - 10 * DAY_MS,
      splits: [
        { id: 's4', expenseId: 'e2', memberId: 'm1', amountOwedCents: 3000 },
        { id: 's5', expenseId: 'e2', memberId: 'm2', amountOwedCents: 3000 },
        { id: 's6', expenseId: 'e2', memberId: 'm3', amountOwedCents: 3000 },
      ],
    },
    {
      id: 'settle1',
      groupId: 'g1',
      title: 'Remboursement',
      amountCents: 5000,
      paidById: 'm2',
      category: 'other',
      splitMode: 'exact',
      isSettlement: true,
      date: now - DAY_MS,
      splits: [{ id: 's7', expenseId: 'settle1', memberId: 'm1', amountOwedCents: 5000 }],
    },
  ];

  it('excludes settlements and aggregates multi-payer stats accurately', () => {
    const stats = calculateGroupStats(members, expenses, 'all', now);

    expect(stats.totalCents).toBe(15000);
    expect(stats.expenseCount).toBe(2);
    expect(stats.myConsumedCents).toBe(5000);
    expect(stats.daySpan).toBe(9);
    expect(stats.averagePerMemberCents).toBe(5000);

    expect(stats.byCategory.map((c) => c.category)).toEqual(['transport', 'food']);
    expect(stats.byCategory[0]?.totalCents).toBe(9000);
    expect(stats.byCategory[0]?.percentage).toBe(60);
    expect(stats.byCategory[1]?.totalCents).toBe(6000);
    expect(stats.byCategory[1]?.percentage).toBe(40);

    const byId = Object.fromEntries(stats.byMember.map((m) => [m.member.id, m]));
    expect(byId['m1']?.paidCents).toBe(4000);
    expect(byId['m1']?.consumedCents).toBe(5000);
    expect(byId['m2']?.paidCents).toBe(2000);
    expect(byId['m2']?.consumedCents).toBe(5000);
    expect(byId['m3']?.paidCents).toBe(9000);
    expect(byId['m3']?.consumedCents).toBe(5000);
  });

  it('filters by period (week vs month vs all) and switches timeline granularity', () => {
    const weekStats = calculateGroupStats(members, expenses, 'week', now);
    expect(weekStats.expenseCount).toBe(1);
    expect(weekStats.totalCents).toBe(6000);
    expect(weekStats.timelineGranularity).toBe('day');
    expect(weekStats.timeline).toHaveLength(1);

    const longExpenses: ExpenseWithSplits[] = [
      ...expenses,
      {
        id: 'e3',
        groupId: 'g1',
        title: 'Loyer précédent',
        amountCents: 10000,
        paidById: 'm1',
        category: 'bills',
        splitMode: 'equal',
        isSettlement: false,
        date: now - 45 * DAY_MS,
        splits: [{ id: 's8', expenseId: 'e3', memberId: 'm1', amountOwedCents: 10000 }],
      },
    ];

    const monthStats = calculateGroupStats(members, longExpenses, 'month', now);
    expect(monthStats.expenseCount).toBe(2);

    const allStats = calculateGroupStats(members, longExpenses, 'all', now);
    expect(allStats.expenseCount).toBe(3);
    expect(allStats.timelineGranularity).toBe('month');
    expect(allStats.timeline.length).toBeGreaterThanOrEqual(2);
  });
});
