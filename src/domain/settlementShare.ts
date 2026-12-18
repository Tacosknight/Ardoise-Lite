import { formatCents } from './format';
import { CurrencyCode, Member, SuggestedTransfer } from './types';

export interface SettlementSummaryInput {
  groupName: string;
  currency: CurrencyCode;
  totalExpensesCents: number;
  transfers: readonly SuggestedTransfer[];
  membersById: ReadonlyMap<string, Pick<Member, 'name'>>;
}

/**
 * Formats a clean, shareable plain-text summary of suggested settlements for a group.
 * Uses real member names (not "Vous") so the message is unambiguous for all recipients.
 */
export function formatSettlementSummaryText(input: SettlementSummaryInput): string {
  const {
    groupName,
    currency,
    totalExpensesCents,
    transfers,
    membersById,
  } = input;

  const lines: string[] = [
    `Ardoise Lite — ${groupName}`,
    `Total des dépenses : ${formatCents(totalExpensesCents, currency)}`,
  ];

  if (transfers.length === 0) {
    lines.push('', 'Tous les comptes sont équilibrés.');
  } else {
    lines.push('', 'Remboursements suggérés :');
    for (const transfer of transfers) {
      const fromName = membersById.get(transfer.fromMemberId)?.name ?? 'Inconnu';
      const toName = membersById.get(transfer.toMemberId)?.name ?? 'Inconnu';
      const amountText = formatCents(transfer.amountCents, currency);
      lines.push(`• ${fromName} → ${toName} : ${amountText}`);
    }
  }

  return lines.join('\n');
}
