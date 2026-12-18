import {
  ExpensePayer,
  ExpenseWithSplits,
  getExpensePayers,
  Member,
  MemberBalance,
  SuggestedTransfer,
} from './types';

export interface SplitAllocation {
  memberId: string;
  amountOwedCents: number;
}

export interface ExactSplitEntry {
  memberId: string;
  amountCents: number;
}

export interface ExactSplitResult {
  isValid: boolean;
  totalAssignedCents: number;
  remainingCents: number;
  splits: SplitAllocation[];
}

export interface PercentSplitEntry {
  memberId: string;
  percent: number;
}

export interface PercentSplitResult {
  isValid: boolean;
  totalPercent: number;
  remainingPercent: number;
  splits: SplitAllocation[];
}

export interface ShareSplitEntry {
  memberId: string;
  shares: number;
}

export interface ShareSplitResult {
  isValid: boolean;
  totalShares: number;
  splits: SplitAllocation[];
}

export interface SettlementOptions {
  simplify: boolean;
}

export interface PayerValidationResult {
  isValid: boolean;
  totalAssignedCents: number;
  remainingCents: number;
  payers: ExpensePayer[];
}

/**
 * Validates multi-payer contributions: positive integer amounts summing strictly to `totalAmountCents`.
 * Zero-amount entries are omitted from the normalized `payers` output.
 */
export function validateExpensePayers(
  totalAmountCents: number,
  entries: readonly ExpensePayer[],
): PayerValidationResult {
  if (!Number.isInteger(totalAmountCents) || totalAmountCents <= 0) {
    return {
      isValid: false,
      totalAssignedCents: 0,
      remainingCents: 0,
      payers: [],
    };
  }

  let hasInvalidEntry = false;
  let totalAssignedCents = 0;
  const payers: ExpensePayer[] = [];

  for (const entry of entries) {
    if (!Number.isInteger(entry.amountCents) || entry.amountCents < 0) {
      hasInvalidEntry = true;
      continue;
    }
    totalAssignedCents += entry.amountCents;
    if (entry.amountCents > 0) {
      payers.push({ memberId: entry.memberId, amountCents: entry.amountCents });
    }
  }

  const remainingCents = totalAmountCents - totalAssignedCents;
  const isValid = payers.length > 0 && !hasInvalidEntry && remainingCents === 0;

  return {
    isValid,
    totalAssignedCents,
    remainingCents,
    payers,
  };
}

/**
 * Splits `totalAmountCents` equally across `memberIds` with deterministic residual cent distribution.
 */
export function calculateEqualPayers(
  totalAmountCents: number,
  memberIds: readonly string[],
): ExpensePayer[] {
  return calculateEqualSplits(totalAmountCents, memberIds).map((s) => ({
    memberId: s.memberId,
    amountCents: s.amountOwedCents,
  }));
}

/**
 * Returns the primary payer (largest contribution) for `paidById` backwards compatibility.
 */
export function getPrimaryPayerId(
  payers: readonly ExpensePayer[],
  fallbackMemberId: string,
): string {
  let best: ExpensePayer | undefined;
  for (const p of payers) {
    if (!best || p.amountCents > best.amountCents) {
      best = p;
    }
  }
  return best?.memberId ?? fallbackMemberId;
}

/**
 * Calculates net balances for all members in a group.
 * Net balance = totalPaidCents - totalOwedCents (including settlements).
 * `totalExpensesPaidCents` excludes settlements so group/member spending totals stay accurate.
 */
export function calculateBalances(
  members: readonly Member[],
  expenses: readonly ExpenseWithSplits[],
): MemberBalance[] {
  const stats = new Map<
    string,
    { totalExpensesPaidCents: number; totalPaidCents: number; totalOwedCents: number }
  >();

  for (const member of members) {
    stats.set(member.id, {
      totalExpensesPaidCents: 0,
      totalPaidCents: 0,
      totalOwedCents: 0,
    });
  }

  for (const expense of expenses) {
    for (const payerEntry of getExpensePayers(expense)) {
      const payer = stats.get(payerEntry.memberId);
      if (payer) {
        payer.totalPaidCents += payerEntry.amountCents;
        if (!expense.isSettlement) {
          payer.totalExpensesPaidCents += payerEntry.amountCents;
        }
      }
    }

    for (const split of expense.splits) {
      const owed = stats.get(split.memberId);
      if (owed) {
        owed.totalOwedCents += split.amountOwedCents;
      }
    }
  }

  return members.map((member) => {
    const s = stats.get(member.id) ?? {
      totalExpensesPaidCents: 0,
      totalPaidCents: 0,
      totalOwedCents: 0,
    };
    return {
      memberId: member.id,
      member,
      totalExpensesPaidCents: s.totalExpensesPaidCents,
      totalPaidCents: s.totalPaidCents,
      totalOwedCents: s.totalOwedCents,
      balanceCents: s.totalPaidCents - s.totalOwedCents,
    };
  });
}

/**
 * Equal split with deterministic residual cent distribution.
 * Example: 1000 cents across 3 members -> [334, 333, 333].
 */
export function calculateEqualSplits(
  amountCents: number,
  memberIds: readonly string[],
): SplitAllocation[] {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new Error('amountCents must be a non-negative integer');
  }
  if (memberIds.length === 0) {
    return [];
  }

  const count = memberIds.length;
  const baseShare = Math.floor(amountCents / count);
  const remainder = amountCents % count;

  return memberIds.map((memberId, index) => ({
    memberId,
    amountOwedCents: baseShare + (index < remainder ? 1 : 0),
  }));
}

/**
 * Exact split validation: verifies all shares are non-negative integers
 * and their sum strictly equals `amountCents`.
 */
export function calculateExactSplits(
  amountCents: number,
  entries: readonly ExactSplitEntry[],
): ExactSplitResult {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    return {
      isValid: false,
      totalAssignedCents: 0,
      remainingCents: 0,
      splits: [],
    };
  }

  let hasInvalidEntry = false;
  let totalAssignedCents = 0;

  const splits: SplitAllocation[] = entries.map((entry) => {
    if (!Number.isInteger(entry.amountCents) || entry.amountCents < 0) {
      hasInvalidEntry = true;
    }
    const safeCents =
      Number.isInteger(entry.amountCents) && entry.amountCents >= 0 ? entry.amountCents : 0;
    totalAssignedCents += safeCents;
    return {
      memberId: entry.memberId,
      amountOwedCents: safeCents,
    };
  });

  const remainingCents = amountCents - totalAssignedCents;
  const isValid =
    entries.length > 0 && !hasInvalidEntry && remainingCents === 0 && amountCents >= 0;

  return {
    isValid,
    totalAssignedCents,
    remainingCents,
    splits,
  };
}

function distributeByLargestRemainder(
  amountCents: number,
  weights: readonly { memberId: string; exactCents: number }[],
): SplitAllocation[] {
  const prelim = weights.map((w, index) => {
    const floored = Math.floor(w.exactCents);
    return {
      index,
      memberId: w.memberId,
      floored,
      fraction: w.exactCents - floored,
    };
  });

  const sumFloored = prelim.reduce((acc, item) => acc + item.floored, 0);
  let residualCents = amountCents - sumFloored;

  const ranked = [...prelim].sort((a, b) => {
    if (Math.abs(b.fraction - a.fraction) > 1e-9) {
      return b.fraction - a.fraction;
    }
    return a.index - b.index;
  });

  const bonusByIndex = new Map<number, number>();
  for (const item of ranked) {
    if (residualCents <= 0) {
      break;
    }
    bonusByIndex.set(item.index, (bonusByIndex.get(item.index) ?? 0) + 1);
    residualCents -= 1;
  }

  return prelim.map((item) => ({
    memberId: item.memberId,
    amountOwedCents: item.floored + (bonusByIndex.get(item.index) ?? 0),
  }));
}

/**
 * Percentage split using the Largest Remainder (Hamilton) method so integer cent shares
 * always sum strictly to `amountCents` when percentages total 100%.
 */
export function calculatePercentSplits(
  amountCents: number,
  entries: readonly PercentSplitEntry[],
): PercentSplitResult {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    return {
      isValid: false,
      totalPercent: 0,
      remainingPercent: 100,
      splits: [],
    };
  }

  let hasInvalidEntry = false;
  let rawTotalPercent = 0;

  for (const entry of entries) {
    if (!Number.isFinite(entry.percent) || entry.percent < 0 || entry.percent > 100) {
      hasInvalidEntry = true;
    } else {
      rawTotalPercent += entry.percent;
    }
  }

  const totalPercent = Math.round(rawTotalPercent * 10000) / 10000;
  const remainingPercent = Math.round((100 - totalPercent) * 100) / 100;
  const sumsTo100 = Math.abs(totalPercent - 100) < 1e-6;

  if (entries.length === 0 || hasInvalidEntry) {
    return {
      isValid: false,
      totalPercent,
      remainingPercent,
      splits: entries.map((entry) => ({
        memberId: entry.memberId,
        amountOwedCents: 0,
      })),
    };
  }

  if (!sumsTo100) {
    return {
      isValid: false,
      totalPercent,
      remainingPercent,
      splits: entries.map((entry) => ({
        memberId: entry.memberId,
        amountOwedCents: Math.round((amountCents * entry.percent) / 100),
      })),
    };
  }

  const splits = distributeByLargestRemainder(
    amountCents,
    entries.map((entry) => ({
      memberId: entry.memberId,
      exactCents: (amountCents * entry.percent) / 100,
    })),
  );

  return {
    isValid: true,
    totalPercent: 100,
    remainingPercent: 0,
    splits,
  };
}

/**
 * Share-based split using the Largest Remainder (Hamilton) method.
 * Converts non-negative integer shares into exact integer cents summing strictly to `amountCents`.
 */
export function calculateSharesSplits(
  amountCents: number,
  entries: readonly ShareSplitEntry[],
): ShareSplitResult {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    return {
      isValid: false,
      totalShares: 0,
      splits: [],
    };
  }

  let hasInvalidEntry = false;
  let totalShares = 0;
  for (const entry of entries) {
    if (!Number.isInteger(entry.shares) || entry.shares < 0) {
      hasInvalidEntry = true;
    } else {
      totalShares += entry.shares;
    }
  }

  if (entries.length === 0 || hasInvalidEntry || totalShares <= 0) {
    return {
      isValid: false,
      totalShares,
      splits: entries.map((entry) => ({
        memberId: entry.memberId,
        amountOwedCents: 0,
      })),
    };
  }

  const splits = distributeByLargestRemainder(
    amountCents,
    entries.map((entry) => ({
      memberId: entry.memberId,
      exactCents: (amountCents * entry.shares) / totalShares,
    })),
  );

  return {
    isValid: true,
    totalShares,
    splits,
  };
}

/**
 * Infers simple integer share counts from persisted split amounts (e.g., when editing
 * an existing expense stored with splitMode = 'percent').
 */
export function inferSharesFromSplits(
  memberIds: readonly string[],
  splits: readonly { memberId: string; amountOwedCents: number }[],
): Record<string, number> {
  const owedByMember = new Map(splits.map((s) => [s.memberId, s.amountOwedCents]));
  const positives = memberIds
    .map((id) => owedByMember.get(id) ?? 0)
    .filter((v) => v > 0);

  const result: Record<string, number> = {};
  if (positives.length === 0) {
    for (const id of memberIds) {
      result[id] = 1;
    }
    return result;
  }

  const totalAmount = positives.reduce((acc, v) => acc + v, 0);
  const minPositive = Math.min(...positives);

  // Try small total share counts (1..24) to find an exact Hamilton match
  let bestCandidate: Record<string, number> | null = null;
  for (let multiplier = 1; multiplier <= 6; multiplier++) {
    const unit = minPositive / multiplier;
    if (unit <= 0) continue;

    const candidateEntries = memberIds.map((id) => {
      const owed = owedByMember.get(id) ?? 0;
      return {
        memberId: id,
        shares: owed > 0 ? Math.max(1, Math.round(owed / unit)) : 0,
      };
    });

    const check = calculateSharesSplits(totalAmount, candidateEntries);
    if (!check.isValid) continue;

    const matchesAll = check.splits.every(
      (s) => s.amountOwedCents === (owedByMember.get(s.memberId) ?? 0),
    );
    if (matchesAll) {
      bestCandidate = Object.fromEntries(candidateEntries.map((c) => [c.memberId, c.shares]));
      break;
    }
  }

  if (bestCandidate) {
    return bestCandidate;
  }

  for (const id of memberIds) {
    result[id] = (owedByMember.get(id) ?? 0) > 0 ? 1 : 0;
  }
  return result;
}

/**
 * Calculates suggested settlement transfers.
 * - `simplify: true`: Greedy algorithm pairing largest debtors with largest creditors
 *   to minimize the number of transfers.
 * - `simplify: false`: Direct net pairwise debts between every pair of members.
 */
export function calculateSettlements(
  members: readonly Member[],
  expenses: readonly ExpenseWithSplits[],
  options: SettlementOptions,
): SuggestedTransfer[] {
  const memberOrder = new Map<string, number>();
  members.forEach((m, index) => memberOrder.set(m.id, index));

  if (options.simplify) {
    return calculateSimplifiedSettlements(members, expenses, memberOrder);
  }
  return calculateDirectPairwiseSettlements(members, expenses, memberOrder);
}

function calculateSimplifiedSettlements(
  members: readonly Member[],
  expenses: readonly ExpenseWithSplits[],
  memberOrder: Map<string, number>,
): SuggestedTransfer[] {
  const balances = calculateBalances(members, expenses);

  const debtors: { memberId: string; remaining: number; order: number }[] = [];
  const creditors: { memberId: string; remaining: number; order: number }[] = [];

  for (const b of balances) {
    const order = memberOrder.get(b.memberId) ?? 0;
    if (b.balanceCents < 0) {
      debtors.push({ memberId: b.memberId, remaining: -b.balanceCents, order });
    } else if (b.balanceCents > 0) {
      creditors.push({ memberId: b.memberId, remaining: b.balanceCents, order });
    }
  }

  const transfers: SuggestedTransfer[] = [];

  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort((a, b) => b.remaining - a.remaining || a.order - b.order);
    creditors.sort((a, b) => b.remaining - a.remaining || a.order - b.order);

    const debtor = debtors[0];
    const creditor = creditors[0];
    if (!debtor || !creditor) {
      break;
    }

    const amountCents = Math.min(debtor.remaining, creditor.remaining);
    debtor.remaining -= amountCents;
    creditor.remaining -= amountCents;

    const settlesDebtor = debtor.remaining === 0;
    const settlesCreditor = creditor.remaining === 0;

    transfers.push({
      fromMemberId: debtor.memberId,
      toMemberId: creditor.memberId,
      amountCents,
      settlesDebtor,
      settlesCreditor,
    });

    if (settlesDebtor) {
      debtors.shift();
    }
    if (settlesCreditor) {
      creditors.shift();
    }
  }

  return transfers;
}

function calculateDirectPairwiseSettlements(
  members: readonly Member[],
  expenses: readonly ExpenseWithSplits[],
  memberOrder: Map<string, number>,
): SuggestedTransfer[] {
  // owed.get(fromId)?.get(toId) = total cents `fromId` owes `toId`
  const owed = new Map<string, Map<string, number>>();

  const addOwed = (fromId: string, toId: string, cents: number) => {
    if (fromId === toId || cents <= 0) {
      return;
    }
    let inner = owed.get(fromId);
    if (!inner) {
      inner = new Map<string, number>();
      owed.set(fromId, inner);
    }
    inner.set(toId, (inner.get(toId) ?? 0) + cents);
  };

  for (const expense of expenses) {
    const payers = getExpensePayers(expense);
    if (payers.length === 1 && payers[0]) {
      const payerId = payers[0].memberId;
      for (const split of expense.splits) {
        if (split.memberId !== payerId && split.amountOwedCents > 0) {
          addOwed(split.memberId, payerId, split.amountOwedCents);
        }
      }
      continue;
    }

    // Compute per-member net contribution within this expense so zero-net payers
    // don't generate spurious pairwise transfers or rounding drift.
    const netByMember = new Map<string, number>();
    for (const p of payers) {
      netByMember.set(p.memberId, (netByMember.get(p.memberId) ?? 0) + p.amountCents);
    }
    for (const s of expense.splits) {
      netByMember.set(s.memberId, (netByMember.get(s.memberId) ?? 0) - s.amountOwedCents);
    }

    const expCreditors: { memberId: string; amountCents: number }[] = [];
    const expDebtors: { memberId: string; amountCents: number }[] = [];
    let totalCredited = 0;

    for (const [memberId, net] of netByMember.entries()) {
      if (net > 0) {
        expCreditors.push({ memberId, amountCents: net });
        totalCredited += net;
      } else if (net < 0) {
        expDebtors.push({ memberId, amountCents: -net });
      }
    }

    if (totalCredited <= 0 || expCreditors.length === 0 || expDebtors.length === 0) {
      continue;
    }

    for (const debtor of expDebtors) {
      if (expCreditors.length === 1 && expCreditors[0]) {
        addOwed(debtor.memberId, expCreditors[0].memberId, debtor.amountCents);
        continue;
      }
      const allocations = distributeByLargestRemainder(
        debtor.amountCents,
        expCreditors.map((c) => ({
          memberId: c.memberId,
          exactCents: (debtor.amountCents * c.amountCents) / totalCredited,
        })),
      );
      for (const alloc of allocations) {
        if (alloc.amountOwedCents > 0) {
          addOwed(debtor.memberId, alloc.memberId, alloc.amountOwedCents);
        }
      }
    }
  }

  const rawTransfers: { fromMemberId: string; toMemberId: string; amountCents: number }[] = [];

  for (let i = 0; i < members.length; i++) {
    const mA = members[i];
    if (!mA) continue;
    for (let j = i + 1; j < members.length; j++) {
      const mB = members[j];
      if (!mB) continue;

      const aOwesB = owed.get(mA.id)?.get(mB.id) ?? 0;
      const bOwesA = owed.get(mB.id)?.get(mA.id) ?? 0;
      const net = aOwesB - bOwesA;

      if (net > 0) {
        rawTransfers.push({ fromMemberId: mA.id, toMemberId: mB.id, amountCents: net });
      } else if (net < 0) {
        rawTransfers.push({ fromMemberId: mB.id, toMemberId: mA.id, amountCents: -net });
      }
    }
  }

  rawTransfers.sort((a, b) => {
    if (b.amountCents !== a.amountCents) {
      return b.amountCents - a.amountCents;
    }
    const fromDiff = (memberOrder.get(a.fromMemberId) ?? 0) - (memberOrder.get(b.fromMemberId) ?? 0);
    if (fromDiff !== 0) {
      return fromDiff;
    }
    return (memberOrder.get(a.toMemberId) ?? 0) - (memberOrder.get(b.toMemberId) ?? 0);
  });

  const outgoingCount = new Map<string, number>();
  const incomingCount = new Map<string, number>();
  for (const t of rawTransfers) {
    outgoingCount.set(t.fromMemberId, (outgoingCount.get(t.fromMemberId) ?? 0) + 1);
    incomingCount.set(t.toMemberId, (incomingCount.get(t.toMemberId) ?? 0) + 1);
  }

  return rawTransfers.map((t) => ({
    ...t,
    settlesDebtor: (outgoingCount.get(t.fromMemberId) ?? 0) === 1,
    settlesCreditor: (incomingCount.get(t.toMemberId) ?? 0) === 1,
  }));
}
