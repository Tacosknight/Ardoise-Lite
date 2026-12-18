import { ExpenseCategory, getCategoryMeta, isExpenseCategory } from './categories';
import { ExpenseWithSplits, getExpensePayers, Member } from './types';

export type StatsPeriod = 'all' | 'month' | 'week';

export interface CategoryStat {
  category: ExpenseCategory;
  labelFr: string;
  color: string;
  totalCents: number;
  percentage: number;
  count: number;
}

export interface MemberStat {
  member: Member;
  paidCents: number;
  consumedCents: number;
  netCents: number;
}

export interface TimelineBucket {
  key: string;
  label: string;
  totalCents: number;
}

export interface GroupStats {
  period: StatsPeriod;
  totalCents: number;
  expenseCount: number;
  daySpan: number;
  averagePerDayCents: number;
  averagePerMemberCents: number;
  myConsumedCents: number | null;
  byCategory: CategoryStat[];
  byMember: MemberStat[];
  timelineGranularity: 'day' | 'month';
  timeline: TimelineBucket[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS_SHORT_FR = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
] as const;

export function filterExpensesByPeriod(
  expenses: readonly ExpenseWithSplits[],
  period: StatsPeriod,
  nowMs: number = Date.now(),
): ExpenseWithSplits[] {
  const regular = expenses.filter((e) => !e.isSettlement);
  if (period === 'all') {
    return regular;
  }
  const windowDays = period === 'week' ? 7 : 30;
  const cutoff = nowMs - windowDays * DAY_MS;
  return regular.filter((e) => e.date >= cutoff);
}

function utcDayKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function utcMonthKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatDayBucketLabel(key: string): string {
  const [, mStr = '01', dStr = '01'] = key.split('-');
  const monthIdx = Math.max(0, Math.min(11, parseInt(mStr, 10) - 1));
  const day = parseInt(dStr, 10);
  return `${day} ${MONTHS_SHORT_FR[monthIdx] ?? ''}`;
}

function formatMonthBucketLabel(key: string): string {
  const [yStr = '', mStr = '01'] = key.split('-');
  const monthIdx = Math.max(0, Math.min(11, parseInt(mStr, 10) - 1));
  return `${MONTHS_SHORT_FR[monthIdx] ?? ''} ${yStr.slice(2)}`;
}

/**
 * Computes comprehensive group spending statistics, excluding settlements (`isSettlement = true`).
 * All monetary amounts are aggregated in the group's base currency (`amountCents`).
 */
export function calculateGroupStats(
  members: readonly Member[],
  expenses: readonly ExpenseWithSplits[],
  period: StatsPeriod = 'all',
  nowMs: number = Date.now(),
): GroupStats {
  const filtered = filterExpensesByPeriod(expenses, period, nowMs);

  let totalCents = 0;
  let minDate = Infinity;
  let maxDate = -Infinity;

  const catTotals = new Map<ExpenseCategory, { totalCents: number; count: number }>();
  const memberTotals = new Map<string, { paidCents: number; consumedCents: number }>();

  for (const m of members) {
    memberTotals.set(m.id, { paidCents: 0, consumedCents: 0 });
  }

  for (const exp of filtered) {
    totalCents += exp.amountCents;
    if (exp.date < minDate) minDate = exp.date;
    if (exp.date > maxDate) maxDate = exp.date;

    const category: ExpenseCategory = isExpenseCategory(exp.category) ? exp.category : 'other';
    const catEntry = catTotals.get(category) ?? { totalCents: 0, count: 0 };
    catEntry.totalCents += exp.amountCents;
    catEntry.count += 1;
    catTotals.set(category, catEntry);

    for (const payer of getExpensePayers(exp)) {
      const mStat = memberTotals.get(payer.memberId);
      if (mStat) {
        mStat.paidCents += payer.amountCents;
      }
    }

    for (const split of exp.splits) {
      const mStat = memberTotals.get(split.memberId);
      if (mStat) {
        mStat.consumedCents += split.amountOwedCents;
      }
    }
  }

  const daySpan =
    filtered.length === 0
      ? 0
      : Math.max(1, Math.floor((maxDate - minDate) / DAY_MS) + 1);

  const averagePerDayCents =
    daySpan > 0 ? Math.round(totalCents / daySpan) : 0;
  const averagePerMemberCents =
    members.length > 0 ? Math.round(totalCents / members.length) : 0;

  const byCategoryRaw = Array.from(catTotals.entries())
    .filter(([, v]) => v.totalCents > 0)
    .sort((a, b) => b[1].totalCents - a[1].totalCents);

  // Compute integer or 1-decimal percentages cleanly
  const byCategory: CategoryStat[] = byCategoryRaw.map(([cat, v]) => {
    const meta = getCategoryMeta(cat);
    const percentage =
      totalCents > 0 ? Math.round((v.totalCents / totalCents) * 1000) / 10 : 0;
    return {
      category: cat,
      labelFr: meta.labelFr,
      color: meta.color,
      totalCents: v.totalCents,
      percentage,
      count: v.count,
    };
  });

  const byMember: MemberStat[] = members.map((member) => {
    const s = memberTotals.get(member.id) ?? { paidCents: 0, consumedCents: 0 };
    return {
      member,
      paidCents: s.paidCents,
      consumedCents: s.consumedCents,
      netCents: s.paidCents - s.consumedCents,
    };
  });

  const meMember = members.find((m) => m.isMe);
  const myConsumedCents = meMember
    ? (memberTotals.get(meMember.id)?.consumedCents ?? 0)
    : null;

  const timelineGranularity: 'day' | 'month' = daySpan <= 31 ? 'day' : 'month';
  const bucketMap = new Map<string, number>();

  for (const exp of filtered) {
    const key =
      timelineGranularity === 'day' ? utcDayKey(exp.date) : utcMonthKey(exp.date);
    bucketMap.set(key, (bucketMap.get(key) ?? 0) + exp.amountCents);
  }

  const timeline: TimelineBucket[] = Array.from(bucketMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, bucketTotal]) => ({
      key,
      label:
        timelineGranularity === 'day'
          ? formatDayBucketLabel(key)
          : formatMonthBucketLabel(key),
      totalCents: bucketTotal,
    }));

  return {
    period,
    totalCents,
    expenseCount: filtered.length,
    daySpan,
    averagePerDayCents,
    averagePerMemberCents,
    myConsumedCents,
    byCategory,
    byMember,
    timelineGranularity,
    timeline,
  };
}
