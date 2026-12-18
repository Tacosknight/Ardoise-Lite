import { formatSettlementSummaryText } from '../settlementShare';

describe('formatSettlementSummaryText', () => {
  const membersById = new Map([
    ['m1', { name: 'Noé' }],
    ['m2', { name: 'Thomas' }],
    ['m3', { name: 'Marie' }],
  ]);

  it('formats suggested settlements with real member names', () => {
    const text = formatSettlementSummaryText({
      groupName: 'Week-end à Rome',
      currency: 'EUR',
      totalExpensesCents: 24500,
      transfers: [
        {
          fromMemberId: 'm2',
          toMemberId: 'm1',
          amountCents: 4250,
          settlesDebtor: true,
          settlesCreditor: false,
        },
        {
          fromMemberId: 'm3',
          toMemberId: 'm1',
          amountCents: 1800,
          settlesDebtor: true,
          settlesCreditor: true,
        },
      ],
      membersById,
    });

    expect(text).toContain('Ardoise Lite — Week-end à Rome');
    expect(text).toContain('Total des dépenses : 245,00 €');
    expect(text).toContain('• Thomas → Noé : 42,50 €');
    expect(text).toContain('• Marie → Noé : 18,00 €');
  });

  it('formats balanced groups cleanly', () => {
    const text = formatSettlementSummaryText({
      groupName: 'Tokyo',
      currency: 'JPY',
      totalExpensesCents: 15000,
      transfers: [],
      membersById,
    });

    expect(text).toBe(
      'Ardoise Lite — Tokyo\nTotal des dépenses : 15\u00A0000 ¥\n\nTous les comptes sont équilibrés.',
    );
  });
});
