import {
  calculateBalances,
  calculateEqualPayers,
  calculateEqualSplits,
  calculateExactSplits,
  calculatePercentSplits,
  calculateSettlements,
  calculateSharesSplits,
  getPrimaryPayerId,
  inferSharesFromSplits,
  validateExpensePayers,
} from '../balance';
import { formatCents, parseAmountToCents, parsePercent } from '../format';
import { ExpenseWithSplits, Member } from '../types';

const makeMember = (id: string, name: string, isMe = false): Member => ({
  id,
  groupId: 'g1',
  name,
  isMe,
});

const makeEqualExpense = (
  id: string,
  title: string,
  amountCents: number,
  paidById: string,
  memberIds: string[],
  isSettlement = false,
): ExpenseWithSplits => ({
  id,
  groupId: 'g1',
  title,
  amountCents,
  paidById,
  splitMode: 'equal',
  isSettlement,
  date: 1700000000000,
  splits: calculateEqualSplits(amountCents, memberIds).map((s, idx) => ({
    id: `${id}-s${idx}`,
    expenseId: id,
    memberId: s.memberId,
    amountOwedCents: s.amountOwedCents,
  })),
});

describe('calculateBalances', () => {
  const vous = makeMember('m1', 'Alex', true);
  const camille = makeMember('m2', 'Camille');
  const thomas = makeMember('m3', 'Thomas');
  const lea = makeMember('m4', 'Léa');
  const members = [vous, camille, thomas, lea];
  const allIds = members.map((m) => m.id);

  it('computes exact balances for the 4-person trip scenario (310,00 €)', () => {
    const expenses: ExpenseWithSplits[] = [
      makeEqualExpense('e1', 'Trattoria Da Enzo', 9600, 'm1', allIds),
      makeEqualExpense('e2', 'Billets Colisée', 9200, 'm2', allIds),
      makeEqualExpense('e3', 'Taxi Fiumicino', 5400, 'm3', allIds),
      makeEqualExpense('e4', "Café Sant'Eustachio", 2400, 'm1', allIds),
      makeEqualExpense('e5', 'Glacier Giolitti', 4400, 'm4', allIds),
    ];

    const balances = calculateBalances(members, expenses);
    const byId = Object.fromEntries(balances.map((b) => [b.memberId, b]));

    expect(byId['m1']?.totalExpensesPaidCents).toBe(12000);
    expect(byId['m1']?.balanceCents).toBe(4250);

    expect(byId['m2']?.totalExpensesPaidCents).toBe(9200);
    expect(byId['m2']?.balanceCents).toBe(1450);

    expect(byId['m3']?.totalExpensesPaidCents).toBe(5400);
    expect(byId['m3']?.balanceCents).toBe(-2350);

    expect(byId['m4']?.totalExpensesPaidCents).toBe(4400);
    expect(byId['m4']?.balanceCents).toBe(-3350);

    const sum = balances.reduce((acc, b) => acc + b.balanceCents, 0);
    expect(sum).toBe(0);
  });

  it('includes settlements in net balances without inflating totalExpensesPaidCents', () => {
    const expenses: ExpenseWithSplits[] = [
      makeEqualExpense('e1', 'Dîner', 4000, 'm1', ['m1', 'm2']),
      {
        id: 's1',
        groupId: 'g1',
        title: 'Remboursement',
        amountCents: 2000,
        paidById: 'm2',
        splitMode: 'exact',
        isSettlement: true,
        date: 1700000100000,
        splits: [
          {
            id: 's1-sp1',
            expenseId: 's1',
            memberId: 'm1',
            amountOwedCents: 2000,
          },
        ],
      },
    ];

    const balances = calculateBalances([vous, camille], expenses);
    expect(balances[0]?.totalExpensesPaidCents).toBe(4000);
    expect(balances[0]?.balanceCents).toBe(0);
    expect(balances[1]?.totalExpensesPaidCents).toBe(0);
    expect(balances[1]?.balanceCents).toBe(0);
  });
});

describe('calculateEqualSplits', () => {
  it('distributes residual cents deterministically (1000 / 3 -> 334, 333, 333)', () => {
    const splits = calculateEqualSplits(1000, ['a', 'b', 'c']);
    expect(splits).toEqual([
      { memberId: 'a', amountOwedCents: 334 },
      { memberId: 'b', amountOwedCents: 333 },
      { memberId: 'c', amountOwedCents: 333 },
    ]);
    expect(splits.reduce((acc, s) => acc + s.amountOwedCents, 0)).toBe(1000);
  });

  it('handles 2 residual cents (101 / 3 -> 34, 34, 33)', () => {
    const splits = calculateEqualSplits(101, ['a', 'b', 'c']);
    expect(splits.map((s) => s.amountOwedCents)).toEqual([34, 34, 33]);
  });

  it('handles zero amount and empty member list', () => {
    expect(calculateEqualSplits(0, ['a', 'b']).map((s) => s.amountOwedCents)).toEqual([0, 0]);
    expect(calculateEqualSplits(500, [])).toEqual([]);
  });

  it('throws on negative or non-integer cents', () => {
    expect(() => calculateEqualSplits(-100, ['a'])).toThrow();
    expect(() => calculateEqualSplits(12.5, ['a'])).toThrow();
  });
});

describe('calculateExactSplits', () => {
  it('validates exact match with zero remaining cents', () => {
    const res = calculateExactSplits(6800, [
      { memberId: 'a', amountCents: 2500 },
      { memberId: 'b', amountCents: 4300 },
    ]);
    expect(res.isValid).toBe(true);
    expect(res.remainingCents).toBe(0);
    expect(res.splits).toEqual([
      { memberId: 'a', amountOwedCents: 2500 },
      { memberId: 'b', amountOwedCents: 4300 },
    ]);
  });

  it('reports positive or negative remaining cents when sum differs', () => {
    const under = calculateExactSplits(5000, [
      { memberId: 'a', amountCents: 2000 },
      { memberId: 'b', amountCents: 2500 },
    ]);
    expect(under.isValid).toBe(false);
    expect(under.remainingCents).toBe(500);

    const over = calculateExactSplits(5000, [
      { memberId: 'a', amountCents: 3000 },
      { memberId: 'b', amountCents: 2500 },
    ]);
    expect(over.isValid).toBe(false);
    expect(over.remainingCents).toBe(-500);
  });

  it('rejects negative shares', () => {
    const res = calculateExactSplits(1000, [
      { memberId: 'a', amountCents: 1500 },
      { memberId: 'b', amountCents: -500 },
    ]);
    expect(res.isValid).toBe(false);
  });
});

describe('calculatePercentSplits', () => {
  it('converts percentages into exact integer cents with Hamilton residual distribution', () => {
    const res = calculatePercentSplits(1000, [
      { memberId: 'a', percent: 33.33 },
      { memberId: 'b', percent: 33.33 },
      { memberId: 'c', percent: 33.34 },
    ]);
    expect(res.isValid).toBe(true);
    expect(res.remainingPercent).toBe(0);
    expect(res.splits.reduce((acc, s) => acc + s.amountOwedCents, 0)).toBe(1000);
    // 333.3, 333.3, 333.4 -> largest fraction goes to c (334)
    expect(res.splits).toEqual([
      { memberId: 'a', amountOwedCents: 333 },
      { memberId: 'b', amountOwedCents: 333 },
      { memberId: 'c', amountOwedCents: 334 },
    ]);
  });

  it('adjusts residual cent when fractional parts tie (100 cents split 25/25/50 or 33.33/33.33/33.34)', () => {
    const res = calculatePercentSplits(101, [
      { memberId: 'a', percent: 50 },
      { memberId: 'b', percent: 50 },
    ]);
    expect(res.isValid).toBe(true);
    expect(res.splits.map((s) => s.amountOwedCents)).toEqual([51, 50]);
    expect(res.splits.reduce((acc, s) => acc + s.amountOwedCents, 0)).toBe(101);
  });

  it('invalidates percentages that do not sum to 100%', () => {
    const res = calculatePercentSplits(1000, [
      { memberId: 'a', percent: 40 },
      { memberId: 'b', percent: 40 },
    ]);
    expect(res.isValid).toBe(false);
    expect(res.remainingPercent).toBe(20);
  });
});

describe('calculateSharesSplits', () => {
  it('splits weighted shares cleanly (2, 1, 1 on 1000 -> 500, 250, 250)', () => {
    const res = calculateSharesSplits(1000, [
      { memberId: 'a', shares: 2 },
      { memberId: 'b', shares: 1 },
      { memberId: 'c', shares: 1 },
    ]);
    expect(res.isValid).toBe(true);
    expect(res.totalShares).toBe(4);
    expect(res.splits).toEqual([
      { memberId: 'a', amountOwedCents: 500 },
      { memberId: 'b', amountOwedCents: 250 },
      { memberId: 'c', amountOwedCents: 250 },
    ]);
  });

  it('handles residual cents with Hamilton largest remainder (2, 1 on 1000 -> 667, 333)', () => {
    const res = calculateSharesSplits(1000, [
      { memberId: 'a', shares: 2 },
      { memberId: 'b', shares: 1 },
    ]);
    expect(res.isValid).toBe(true);
    expect(res.totalShares).toBe(3);
    expect(res.splits).toEqual([
      { memberId: 'a', amountOwedCents: 667 },
      { memberId: 'b', amountOwedCents: 333 },
    ]);
    expect(res.splits.reduce((acc, s) => acc + s.amountOwedCents, 0)).toBe(1000);
  });

  it('rejects zero total shares or negative share counts', () => {
    expect(
      calculateSharesSplits(1000, [
        { memberId: 'a', shares: 0 },
        { memberId: 'b', shares: 0 },
      ]).isValid,
    ).toBe(false);
    expect(
      calculateSharesSplits(1000, [
        { memberId: 'a', shares: 2 },
        { memberId: 'b', shares: -1 },
      ]).isValid,
    ).toBe(false);
  });

  it('infers exact integer share ratios when editing a stored expense', () => {
    const inferred = inferSharesFromSplits(
      ['a', 'b', 'c'],
      [
        { memberId: 'a', amountOwedCents: 667 },
        { memberId: 'b', amountOwedCents: 333 },
      ],
    );
    expect(inferred).toEqual({ a: 2, b: 1, c: 0 });
  });
});

describe('calculateSettlements', () => {
  const vous = makeMember('m1', 'Alex', true);
  const camille = makeMember('m2', 'Camille');
  const thomas = makeMember('m3', 'Thomas');
  const lea = makeMember('m4', 'Léa');
  const members = [vous, camille, thomas, lea];
  const allIds = members.map((m) => m.id);

  it('simplified (Greedy) produces the exact 3 minimal transfers for the Rome scenario', () => {
    const expenses: ExpenseWithSplits[] = [
      makeEqualExpense('e1', 'Trattoria Da Enzo', 9600, 'm1', allIds),
      makeEqualExpense('e2', 'Billets Colisée', 9200, 'm2', allIds),
      makeEqualExpense('e3', 'Taxi Fiumicino', 5400, 'm3', allIds),
      makeEqualExpense('e4', "Café Sant'Eustachio", 2400, 'm1', allIds),
      makeEqualExpense('e5', 'Glacier Giolitti', 4400, 'm4', allIds),
    ];

    const transfers = calculateSettlements(members, expenses, { simplify: true });
    expect(transfers).toEqual([
      {
        fromMemberId: 'm4',
        toMemberId: 'm1',
        amountCents: 3350,
        settlesDebtor: true,
        settlesCreditor: false,
      },
      {
        fromMemberId: 'm3',
        toMemberId: 'm2',
        amountCents: 1450,
        settlesDebtor: false,
        settlesCreditor: true,
      },
      {
        fromMemberId: 'm3',
        toMemberId: 'm1',
        amountCents: 900,
        settlesDebtor: true,
        settlesCreditor: true,
      },
    ]);
  });

  it('simplified (Greedy) collapses transitive chain A -> B -> C into single A -> C transfer', () => {
    const a = makeMember('a', 'Alice');
    const b = makeMember('b', 'Bob');
    const c = makeMember('c', 'Chloé');

    // B paid 20€ for A alone (A owes B 20€), C paid 20€ for B alone (B owes C 20€)
    const expenses: ExpenseWithSplits[] = [
      {
        id: 'e1',
        groupId: 'g1',
        title: 'Billets',
        amountCents: 2000,
        paidById: 'b',
        splitMode: 'exact',
        isSettlement: false,
        date: 1700000000000,
        splits: [{ id: 'sp1', expenseId: 'e1', memberId: 'a', amountOwedCents: 2000 }],
      },
      {
        id: 'e2',
        groupId: 'g1',
        title: 'Hôtel',
        amountCents: 2000,
        paidById: 'c',
        splitMode: 'exact',
        isSettlement: false,
        date: 1700000000001,
        splits: [{ id: 'sp2', expenseId: 'e2', memberId: 'b', amountOwedCents: 2000 }],
      },
    ];

    const simplified = calculateSettlements([a, b, c], expenses, { simplify: true });
    expect(simplified).toEqual([
      {
        fromMemberId: 'a',
        toMemberId: 'c',
        amountCents: 2000,
        settlesDebtor: true,
        settlesCreditor: true,
      },
    ]);

    const direct = calculateSettlements([a, b, c], expenses, { simplify: false });
    expect(direct).toHaveLength(2);
    expect(direct).toEqual([
      {
        fromMemberId: 'a',
        toMemberId: 'b',
        amountCents: 2000,
        settlesDebtor: true,
        settlesCreditor: true,
      },
      {
        fromMemberId: 'b',
        toMemberId: 'c',
        amountCents: 2000,
        settlesDebtor: true,
        settlesCreditor: true,
      },
    ]);
  });

  it('non-simplified nets mutual debts between the same pair and clears them after settlement', () => {
    const a = makeMember('a', 'Alice');
    const b = makeMember('b', 'Bob');

    const expenses: ExpenseWithSplits[] = [
      {
        id: 'e1',
        groupId: 'g1',
        title: 'Repas 1',
        amountCents: 3000,
        paidById: 'b',
        splitMode: 'exact',
        isSettlement: false,
        date: 1700000000000,
        splits: [{ id: 'sp1', expenseId: 'e1', memberId: 'a', amountOwedCents: 3000 }],
      },
      {
        id: 'e2',
        groupId: 'g1',
        title: 'Café',
        amountCents: 1000,
        paidById: 'a',
        splitMode: 'exact',
        isSettlement: false,
        date: 1700000000001,
        splits: [{ id: 'sp2', expenseId: 'e2', memberId: 'b', amountOwedCents: 1000 }],
      },
    ];

    const beforeSettle = calculateSettlements([a, b], expenses, { simplify: false });
    expect(beforeSettle).toEqual([
      {
        fromMemberId: 'a',
        toMemberId: 'b',
        amountCents: 2000,
        settlesDebtor: true,
        settlesCreditor: true,
      },
    ]);

    const withSettlement: ExpenseWithSplits[] = [
      ...expenses,
      {
        id: 'settle1',
        groupId: 'g1',
        title: 'Remboursement',
        amountCents: 2000,
        paidById: 'a',
        splitMode: 'exact',
        isSettlement: true,
        date: 1700000000002,
        splits: [{ id: 'sp3', expenseId: 'settle1', memberId: 'b', amountOwedCents: 2000 }],
      },
    ];

    expect(calculateSettlements([a, b], withSettlement, { simplify: false })).toEqual([]);
    expect(calculateSettlements([a, b], withSettlement, { simplify: true })).toEqual([]);
  });
});

describe('format & parse utilities', () => {
  it('formats cents in French style with optional sign', () => {
    expect(formatCents(4250, 'EUR', { signed: true })).toBe('+42,50 €');
    expect(formatCents(-1800, 'EUR', { signed: true })).toBe('-18,00 €');
    expect(formatCents(0, 'EUR', { signed: true })).toBe('0,00 €');
    expect(formatCents(31000, 'EUR')).toBe('310,00 €');
    expect(formatCents(125005, 'CHF')).toBe('1\u00A0250,05 CHF');
  });

  it('parses decimal amounts with both comma and dot', () => {
    expect(parseAmountToCents('68,00')).toBe(6800);
    expect(parseAmountToCents('68.5')).toBe(6850);
    expect(parseAmountToCents('42')).toBe(4200);
    expect(parseAmountToCents('0,05')).toBe(5);
    expect(parseAmountToCents(',50')).toBe(50);
    expect(parseAmountToCents('.5')).toBe(50);
    expect(parseAmountToCents('.')).toBeNull();
    expect(parseAmountToCents('12,345')).toBeNull();
    expect(parseAmountToCents('-10')).toBeNull();
    expect(parseAmountToCents('')).toBeNull();
  });

  it('parses percentages cleanly', () => {
    expect(parsePercent('33,33')).toBe(33.33);
    expect(parsePercent(',5')).toBe(0.5);
    expect(parsePercent('100')).toBe(100);
    expect(parsePercent('101')).toBeNull();
    expect(parsePercent('')).toBeNull();
  });
});

describe('multi-payer expenses', () => {
  const alice = makeMember('m1', 'Alice', true);
  const bob = makeMember('m2', 'Bob');
  const charlie = makeMember('m3', 'Charlie');
  const members = [alice, bob, charlie];

  it('computes exact balances for a 2-payer expense (30€ + 20€ = 50€ across 3)', () => {
    const expense: ExpenseWithSplits = {
      id: 'mp1',
      groupId: 'g1',
      title: 'Dîner',
      amountCents: 5000,
      paidById: 'm1',
      payers: [
        { memberId: 'm1', amountCents: 3000 },
        { memberId: 'm2', amountCents: 2000 },
      ],
      splitMode: 'equal',
      isSettlement: false,
      date: 1700000000000,
      splits: calculateEqualSplits(5000, ['m1', 'm2', 'm3']).map((s, idx) => ({
        id: `mp1-s${idx}`,
        expenseId: 'mp1',
        memberId: s.memberId,
        amountOwedCents: s.amountOwedCents,
      })),
    };

    const balances = calculateBalances(members, [expense]);
    const byId = Object.fromEntries(balances.map((b) => [b.memberId, b]));

    // 5000 / 3 = 1667, 1667, 1666
    expect(byId['m1']?.totalExpensesPaidCents).toBe(3000);
    expect(byId['m1']?.balanceCents).toBe(3000 - 1667);
    expect(byId['m2']?.totalExpensesPaidCents).toBe(2000);
    expect(byId['m2']?.balanceCents).toBe(2000 - 1667);
    expect(byId['m3']?.totalExpensesPaidCents).toBe(0);
    expect(byId['m3']?.balanceCents).toBe(-1666);

    const sum = balances.reduce((acc, b) => acc + b.balanceCents, 0);
    expect(sum).toBe(0);
  });

  it('handles 3 payers with rounding (100,00€ = 33,34 + 33,33 + 33,33)', () => {
    const payers = calculateEqualPayers(10000, ['m1', 'm2', 'm3']);
    expect(payers).toEqual([
      { memberId: 'm1', amountCents: 3334 },
      { memberId: 'm2', amountCents: 3333 },
      { memberId: 'm3', amountCents: 3333 },
    ]);
    expect(getPrimaryPayerId(payers, 'm2')).toBe('m1');
  });

  it('produces consistent settlements in both simplified and direct modes', () => {
    const expense: ExpenseWithSplits = {
      id: 'mp2',
      groupId: 'g1',
      title: 'Courses',
      amountCents: 6000,
      paidById: 'm1',
      payers: [
        { memberId: 'm1', amountCents: 4000 },
        { memberId: 'm2', amountCents: 2000 },
      ],
      splitMode: 'equal',
      isSettlement: false,
      date: 1700000000000,
      splits: calculateEqualSplits(6000, ['m1', 'm2', 'm3']).map((s, idx) => ({
        id: `mp2-s${idx}`,
        expenseId: 'mp2',
        memberId: s.memberId,
        amountOwedCents: s.amountOwedCents,
      })),
    };

    // Each owes 2000. m1 paid 4000 (+2000), m2 paid 2000 (0), m3 paid 0 (-2000)
    const simplified = calculateSettlements(members, [expense], { simplify: true });
    expect(simplified).toEqual([
      {
        fromMemberId: 'm3',
        toMemberId: 'm1',
        amountCents: 2000,
        settlesDebtor: true,
        settlesCreditor: true,
      },
    ]);

    const direct = calculateSettlements(members, [expense], { simplify: false });
    const netToM1 =
      direct.filter((t) => t.toMemberId === 'm1').reduce((a, t) => a + t.amountCents, 0) -
      direct.filter((t) => t.fromMemberId === 'm1').reduce((a, t) => a + t.amountCents, 0);
    const netFromM3 =
      direct.filter((t) => t.fromMemberId === 'm3').reduce((a, t) => a + t.amountCents, 0) -
      direct.filter((t) => t.toMemberId === 'm3').reduce((a, t) => a + t.amountCents, 0);
    expect(netToM1).toBe(2000);
    expect(netFromM3).toBe(2000);
  });

  it('validates multi-payer totals and filters zero-cent entries', () => {
    const valid = validateExpensePayers(5000, [
      { memberId: 'm1', amountCents: 3000 },
      { memberId: 'm2', amountCents: 2000 },
      { memberId: 'm3', amountCents: 0 },
    ]);
    expect(valid.isValid).toBe(true);
    expect(valid.remainingCents).toBe(0);
    expect(valid.payers).toEqual([
      { memberId: 'm1', amountCents: 3000 },
      { memberId: 'm2', amountCents: 2000 },
    ]);

    const invalid = validateExpensePayers(5000, [
      { memberId: 'm1', amountCents: 3000 },
      { memberId: 'm2', amountCents: 1500 },
    ]);
    expect(invalid.isValid).toBe(false);
    expect(invalid.remainingCents).toBe(500);
  });
});
