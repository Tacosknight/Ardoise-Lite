import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { GroupDetail } from '../db/repositories';
import { getCategoryMeta } from '../domain/categories';
import { formatCents, formatExchangeRate } from '../domain/format';
import { getExpensePayers } from '../domain/types';

function escapeCsvCell(value: string): string {
  if (/[;"\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function slugifyFilename(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'groupe';
}

export async function exportGroupToCsv(detail: GroupDetail): Promise<void> {
  const memberById = new Map(detail.members.map((m) => [m.id, m.name]));

  const headers = [
    'Date',
    'Libellé',
    'Catégorie',
    'Type',
    'Montant',
    'Devise',
    'Montant d’origine',
    'Devise d’origine',
    'Taux de change',
    'Payé par',
    'Mode',
    'Répartition',
  ];

  const rows: string[][] = [headers];

  for (const expense of detail.expenses) {
    const isoDate = new Date(expense.date).toISOString().slice(0, 10);
    const payers = getExpensePayers(expense);
    const payerName =
      payers.length <= 1
        ? (memberById.get(expense.paidById) ?? '')
        : payers
            .map((p) => {
              const name = memberById.get(p.memberId) ?? '';
              const amount = formatCents(p.amountCents, detail.group.currency);
              return `${name}: ${amount}`;
            })
            .join(' | ');
    const typeLabel = expense.isSettlement ? 'Remboursement' : 'Dépense';
    const modeLabel =
      expense.splitMode === 'equal'
        ? 'Parts égales'
        : expense.splitMode === 'exact'
          ? 'Montants'
          : 'Parts';

    const splitDetails = expense.splits
      .map((s) => {
        const name = memberById.get(s.memberId) ?? '';
        const amount = formatCents(s.amountOwedCents, detail.group.currency);
        return `${name}: ${amount}`;
      })
      .join(' | ');

    const hasForeignCurrency =
      Boolean(expense.originalCurrency) &&
      expense.originalCurrency !== detail.group.currency &&
      expense.originalAmountCents != null;

    const origAmountCell =
      hasForeignCurrency && expense.originalCurrency && expense.originalAmountCents != null
        ? formatCents(expense.originalAmountCents, expense.originalCurrency, {
            includeSymbol: false,
          })
        : '';
    const origCurrencyCell =
      hasForeignCurrency && expense.originalCurrency ? expense.originalCurrency : '';
    const rateCell =
      hasForeignCurrency && expense.exchangeRate != null
        ? formatExchangeRate(expense.exchangeRate)
        : '';

    const categoryCell = expense.isSettlement
      ? ''
      : getCategoryMeta(expense.category).labelFr;

    rows.push([
      isoDate,
      expense.title,
      categoryCell,
      typeLabel,
      formatCents(expense.amountCents, detail.group.currency, { includeSymbol: false }),
      detail.group.currency,
      origAmountCell,
      origCurrencyCell,
      rateCell,
      payerName,
      modeLabel,
      splitDetails,
    ]);
  }

  const csvBody = '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(';')).join('\n');
  const dateStamp = new Date().toISOString().slice(0, 10);
  const file = new File(
    Paths.cache,
    `ardoise-${slugifyFilename(detail.group.name)}-${dateStamp}.csv`,
  );
  file.create({ overwrite: true });
  await file.write(csvBody);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Le partage de fichiers n'est pas disponible sur cet appareil.");
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    dialogTitle: `Exporter ${detail.group.name} en CSV`,
    UTI: 'public.comma-separated-values-text',
  });
}
