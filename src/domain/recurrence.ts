export type RecurrenceFrequency = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

export interface RecurrenceFrequencyMeta {
  id: RecurrenceFrequency;
  labelFr: string;
  shortLabelFr: string;
}

export const RECURRENCE_FREQUENCIES: readonly RecurrenceFrequencyMeta[] = [
  { id: 'weekly', labelFr: 'Chaque semaine', shortLabelFr: 'Hebdo' },
  { id: 'biweekly', labelFr: 'Toutes les 2 semaines', shortLabelFr: '2 sem.' },
  { id: 'monthly', labelFr: 'Chaque mois', shortLabelFr: 'Mensuel' },
  { id: 'yearly', labelFr: 'Chaque année', shortLabelFr: 'Annuel' },
] as const;

const FREQUENCY_BY_ID = new Map<RecurrenceFrequency, RecurrenceFrequencyMeta>(
  RECURRENCE_FREQUENCIES.map((f) => [f.id, f]),
);

export function isRecurrenceFrequency(value: unknown): value is RecurrenceFrequency {
  return typeof value === 'string' && FREQUENCY_BY_ID.has(value as RecurrenceFrequency);
}

export function getRecurrenceFrequencyMeta(
  frequency: RecurrenceFrequency,
): RecurrenceFrequencyMeta {
  return FREQUENCY_BY_ID.get(frequency) ?? RECURRENCE_FREQUENCIES[2]!;
}

/**
 * Computes the timestamp of the `stepIndex`-th occurrence from `anchorMs`,
 * preserving the original day-of-month across shorter months (e.g. Jan 31 -> Feb 28 -> Mar 31).
 */
export function computeOccurrenceDate(
  anchorMs: number,
  frequency: RecurrenceFrequency,
  stepIndex: number,
): number {
  if (stepIndex <= 0) {
    return anchorMs;
  }

  const d = new Date(anchorMs);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const day = d.getUTCDate();
  const hh = d.getUTCHours();
  const mm = d.getUTCMinutes();
  const ss = d.getUTCSeconds();
  const ms = d.getUTCMilliseconds();

  if (frequency === 'weekly') {
    return Date.UTC(y, m, day + stepIndex * 7, hh, mm, ss, ms);
  }
  if (frequency === 'biweekly') {
    return Date.UTC(y, m, day + stepIndex * 14, hh, mm, ss, ms);
  }
  if (frequency === 'monthly') {
    const totalMonths = y * 12 + m + stepIndex;
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth = totalMonths % 12;
    const daysInMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    return Date.UTC(targetYear, targetMonth, Math.min(day, daysInMonth), hh, mm, ss, ms);
  }

  // yearly
  const targetYear = y + stepIndex;
  const daysInMonth = new Date(Date.UTC(targetYear, m + 1, 0)).getUTCDate();
  return Date.UTC(targetYear, m, Math.min(day, daysInMonth), hh, mm, ss, ms);
}

export function endOfUtcDay(timestampMs: number): number {
  const d = new Date(timestampMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999);
}

/**
 * Deterministic expense ID per rule & due date so concurrent generation on multiple synced devices
 * converges on the exact same expenseId without duplicates.
 */
export function deterministicRecurringExpenseId(ruleId: string, dueDate: number): string {
  return `rec_${ruleId}_${dueDate}`;
}

export interface DueOccurrence {
  occurrenceIndex: number;
  dueDate: number;
  deterministicExpenseId: string;
}

export interface DueOccurrencesResult {
  occurrences: DueOccurrence[];
  nextOccurrenceIndex: number;
  nextDueDate: number;
}

export function collectDueOccurrences(
  input: {
    ruleId: string;
    frequency: RecurrenceFrequency;
    anchorDate: number;
    occurrenceIndex: number;
    nextDueDate: number;
  },
  nowMs: number = Date.now(),
  maxOccurrences: number = 24,
): DueOccurrencesResult {
  const cutoffMs = endOfUtcDay(nowMs);
  const occurrences: DueOccurrence[] = [];

  let currentIndex = Math.max(0, input.occurrenceIndex);
  let currentDue = input.nextDueDate;

  while (currentDue <= cutoffMs && occurrences.length < maxOccurrences) {
    occurrences.push({
      occurrenceIndex: currentIndex,
      dueDate: currentDue,
      deterministicExpenseId: deterministicRecurringExpenseId(input.ruleId, currentDue),
    });
    currentIndex += 1;
    currentDue = computeOccurrenceDate(input.anchorDate, input.frequency, currentIndex);
  }

  return {
    occurrences,
    nextOccurrenceIndex: currentIndex,
    nextDueDate: currentDue,
  };
}

/**
 * Finds the next occurrence strictly after today's UTC day, used when un-pausing a rule
 * so paused periods are not retroactively generated.
 */
export function computeNextFutureDueDate(
  anchorDate: number,
  frequency: RecurrenceFrequency,
  fromIndex: number,
  nowMs: number = Date.now(),
): { nextOccurrenceIndex: number; nextDueDate: number } {
  const cutoffMs = endOfUtcDay(nowMs);
  let idx = Math.max(0, fromIndex);
  let candidate = computeOccurrenceDate(anchorDate, frequency, idx);

  let guard = 0;
  while (candidate <= cutoffMs && guard < 2000) {
    idx += 1;
    guard += 1;
    candidate = computeOccurrenceDate(anchorDate, frequency, idx);
  }

  return { nextOccurrenceIndex: idx, nextDueDate: candidate };
}
