import {
  collectDueOccurrences,
  computeNextFutureDueDate,
  computeOccurrenceDate,
  deterministicRecurringExpenseId,
} from '../recurrence';

describe('recurrence engine', () => {
  it('computes monthly occurrences preserving anchor day across short months', () => {
    const jan31 = Date.UTC(2026, 0, 31, 10, 0, 0);
    const feb = computeOccurrenceDate(jan31, 'monthly', 1);
    const mar = computeOccurrenceDate(jan31, 'monthly', 2);

    expect(new Date(feb).toISOString().slice(0, 10)).toBe('2026-02-28');
    expect(new Date(mar).toISOString().slice(0, 10)).toBe('2026-03-31');
  });

  it('handles leap-year yearly occurrences', () => {
    const feb29 = Date.UTC(2024, 1, 29, 9, 0, 0);
    const y2025 = computeOccurrenceDate(feb29, 'yearly', 1);
    const y2028 = computeOccurrenceDate(feb29, 'yearly', 4);

    expect(new Date(y2025).toISOString().slice(0, 10)).toBe('2025-02-28');
    expect(new Date(y2028).toISOString().slice(0, 10)).toBe('2028-02-29');
  });

  it('handles weekly and biweekly frequencies', () => {
    const start = Date.UTC(2026, 5, 1, 12, 0, 0);
    expect(new Date(computeOccurrenceDate(start, 'weekly', 2)).toISOString().slice(0, 10)).toBe(
      '2026-06-15',
    );
    expect(new Date(computeOccurrenceDate(start, 'biweekly', 1)).toISOString().slice(0, 10)).toBe(
      '2026-06-15',
    );
  });

  it('collects missed occurrences with deterministic IDs and caps catch-up at maxOccurrences', () => {
    const anchor = Date.UTC(2026, 0, 1, 12, 0, 0);
    const nextDue = computeOccurrenceDate(anchor, 'monthly', 1); // Feb 1
    const now = Date.UTC(2026, 3, 1, 8, 0, 0); // Apr 1 (morning before 12:00)

    const result = collectDueOccurrences(
      {
        ruleId: 'rule1',
        frequency: 'monthly',
        anchorDate: anchor,
        occurrenceIndex: 1,
        nextDueDate: nextDue,
      },
      now,
    );

    expect(result.occurrences).toHaveLength(3); // Feb 1, Mar 1, Apr 1
    expect(result.occurrences[0]).toEqual({
      occurrenceIndex: 1,
      dueDate: Date.UTC(2026, 1, 1, 12, 0, 0),
      deterministicExpenseId: deterministicRecurringExpenseId(
        'rule1',
        Date.UTC(2026, 1, 1, 12, 0, 0),
      ),
    });
    expect(result.nextOccurrenceIndex).toBe(4);
    expect(new Date(result.nextDueDate).toISOString().slice(0, 10)).toBe('2026-05-01');

    // Cap test at 24 occurrences
    const farFuture = Date.UTC(2030, 0, 1, 12, 0, 0);
    const capped = collectDueOccurrences(
      {
        ruleId: 'rule1',
        frequency: 'monthly',
        anchorDate: anchor,
        occurrenceIndex: 1,
        nextDueDate: nextDue,
      },
      farFuture,
      24,
    );
    expect(capped.occurrences).toHaveLength(24);
  });

  it('computes next future due date when un-pausing', () => {
    const anchor = Date.UTC(2026, 0, 15, 10, 0, 0);
    const now = Date.UTC(2026, 4, 15, 9, 0, 0); // May 15

    const resumed = computeNextFutureDueDate(anchor, 'monthly', 1, now);
    expect(new Date(resumed.nextDueDate).toISOString().slice(0, 10)).toBe('2026-06-15');
    expect(resumed.nextOccurrenceIndex).toBe(5);
  });
});
