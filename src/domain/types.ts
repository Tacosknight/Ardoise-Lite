import { ExpenseCategory } from './categories';
import { RecurrenceFrequency } from './recurrence';

export type CurrencyCode =
  | 'EUR'
  | 'USD'
  | 'GBP'
  | 'CHF'
  | 'JPY'
  | 'CAD'
  | 'AUD'
  | 'MAD'
  | 'THB'
  | 'SEK'
  | 'NOK'
  | 'DKK'
  | 'PLN'
  | 'CZK'
  | 'HUF'
  | 'TRY'
  | 'MXN'
  | 'BRL'
  | 'KRW'
  | 'CNY';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  label: string;
  nameFr: string;
  decimals: 0 | 2;
  /** Embedded offline reference rate: 1 EUR = fallbackRatePerEur units of this currency. */
  fallbackRatePerEur: number;
}

export const CURRENCIES: readonly CurrencyMeta[] = [
  { code: 'EUR', symbol: '€', label: 'EUR (€)', nameFr: 'Euro', decimals: 2, fallbackRatePerEur: 1 },
  { code: 'USD', symbol: '$', label: 'USD ($)', nameFr: 'Dollar américain', decimals: 2, fallbackRatePerEur: 1.08 },
  { code: 'GBP', symbol: '£', label: 'GBP (£)', nameFr: 'Livre sterling', decimals: 2, fallbackRatePerEur: 0.855 },
  { code: 'CHF', symbol: 'CHF', label: 'CHF (CHF)', nameFr: 'Franc suisse', decimals: 2, fallbackRatePerEur: 0.945 },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥)', nameFr: 'Yen japonais', decimals: 0, fallbackRatePerEur: 162.5 },
  { code: 'CAD', symbol: 'CA$', label: 'CAD (CA$)', nameFr: 'Dollar canadien', decimals: 2, fallbackRatePerEur: 1.5 },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$)', nameFr: 'Dollar australien', decimals: 2, fallbackRatePerEur: 1.65 },
  { code: 'MAD', symbol: 'DH', label: 'MAD (DH)', nameFr: 'Dirham marocain', decimals: 2, fallbackRatePerEur: 10.85 },
  { code: 'THB', symbol: '฿', label: 'THB (฿)', nameFr: 'Baht thaïlandais', decimals: 2, fallbackRatePerEur: 37.2 },
  { code: 'SEK', symbol: 'kr', label: 'SEK (kr)', nameFr: 'Couronne suédoise', decimals: 2, fallbackRatePerEur: 11.4 },
  { code: 'NOK', symbol: 'NOK', label: 'NOK', nameFr: 'Couronne norvégienne', decimals: 2, fallbackRatePerEur: 11.7 },
  { code: 'DKK', symbol: 'DKK', label: 'DKK', nameFr: 'Couronne danoise', decimals: 2, fallbackRatePerEur: 7.46 },
  { code: 'PLN', symbol: 'zł', label: 'PLN (zł)', nameFr: 'Złoty polonais', decimals: 2, fallbackRatePerEur: 4.3 },
  { code: 'CZK', symbol: 'Kč', label: 'CZK (Kč)', nameFr: 'Couronne tchèque', decimals: 2, fallbackRatePerEur: 25.2 },
  { code: 'HUF', symbol: 'Ft', label: 'HUF (Ft)', nameFr: 'Forint hongrois', decimals: 0, fallbackRatePerEur: 408 },
  { code: 'TRY', symbol: '₺', label: 'TRY (₺)', nameFr: 'Livre turque', decimals: 2, fallbackRatePerEur: 37.5 },
  { code: 'MXN', symbol: 'MX$', label: 'MXN (MX$)', nameFr: 'Peso mexicain', decimals: 2, fallbackRatePerEur: 21.5 },
  { code: 'BRL', symbol: 'R$', label: 'BRL (R$)', nameFr: 'Réal brésilien', decimals: 2, fallbackRatePerEur: 6.2 },
  { code: 'KRW', symbol: '₩', label: 'KRW (₩)', nameFr: 'Won sud-coréen', decimals: 0, fallbackRatePerEur: 1510 },
  { code: 'CNY', symbol: 'CN¥', label: 'CNY (CN¥)', nameFr: 'Yuan chinois', decimals: 2, fallbackRatePerEur: 7.85 },
] as const;

const CURRENCY_BY_CODE = new Map<CurrencyCode, CurrencyMeta>(
  CURRENCIES.map((c) => [c.code, c]),
);

export function isCurrencyCode(value: string): value is CurrencyCode {
  return CURRENCY_BY_CODE.has(value as CurrencyCode);
}

export function getCurrencyMeta(code: CurrencyCode): CurrencyMeta {
  return CURRENCY_BY_CODE.get(code) ?? CURRENCIES[0]!;
}

export function getCurrencySymbol(code: CurrencyCode): string {
  return getCurrencyMeta(code).symbol;
}

export function getCurrencyLabel(code: CurrencyCode): string {
  return getCurrencyMeta(code).label;
}

export function getCurrencyDecimals(code: CurrencyCode): 0 | 2 {
  return getCurrencyMeta(code).decimals;
}

export type SplitMode = 'equal' | 'exact' | 'percent';

export function isSplitMode(value: string): value is SplitMode {
  return value === 'equal' || value === 'exact' || value === 'percent';
}

export interface AppSettings {
  defaultName: string;
  defaultCurrency: CurrencyCode;
  simplifyDebts: boolean;
  hasSeenOnboarding: boolean;
}

export interface Group {
  id: string;
  name: string;
  currency: CurrencyCode;
  createdAt: number;
}

export interface Member {
  id: string;
  groupId: string;
  name: string;
  isMe: boolean;
}

export interface ExpensePayer {
  memberId: string;
  amountCents: number;
}

export interface Expense {
  id: string;
  groupId: string;
  title: string;
  amountCents: number;
  paidById: string;
  payers?: ExpensePayer[];
  category?: ExpenseCategory;
  recurringRuleId?: string | null;
  splitMode: SplitMode;
  isSettlement: boolean;
  date: number;
  originalCurrency?: CurrencyCode | null;
  originalAmountCents?: number | null;
  exchangeRate?: number | null;
}

export function getExpensePayers(
  expense: Pick<Expense, 'paidById' | 'amountCents' | 'payers'>,
): ExpensePayer[] {
  if (expense.payers && expense.payers.length > 0) {
    return expense.payers;
  }
  return [{ memberId: expense.paidById, amountCents: expense.amountCents }];
}

export interface ExpenseSplit {
  id: string;
  expenseId: string;
  memberId: string;
  amountOwedCents: number;
}

export interface ExpenseWithSplits extends Expense {
  splits: ExpenseSplit[];
}

export interface MemberBalance {
  memberId: string;
  member: Member;
  /** Sum of non-settlement expenses paid by this member (for display "Payé X €"). */
  totalExpensesPaidCents: number;
  /** Sum of all payments including settlements. */
  totalPaidCents: number;
  /** Sum of all owed shares including settlements. */
  totalOwedCents: number;
  /** Net balance = totalPaidCents - totalOwedCents. Positive means others owe this member. */
  balanceCents: number;
}

export interface SuggestedTransfer {
  fromMemberId: string;
  toMemberId: string;
  amountCents: number;
  settlesDebtor: boolean;
  settlesCreditor: boolean;
}

export interface GroupSummary {
  group: Group;
  memberCount: number;
  totalExpensesCents: number;
  lastActivityAt: number;
  /** Net balance for the `isMe` member, or null if no member is marked as `isMe`. */
  myBalanceCents: number | null;
}

export interface RecurringExpense {
  id: string;
  groupId: string;
  title: string;
  amountCents: number;
  paidById: string;
  payers?: ExpensePayer[];
  category: ExpenseCategory;
  splitMode: SplitMode;
  splits: { memberId: string; amountOwedCents: number }[];
  originalCurrency?: CurrencyCode | null;
  originalAmountCents?: number | null;
  exchangeRate?: number | null;
  frequency: RecurrenceFrequency;
  anchorDate: number;
  nextDueDate: number;
  occurrenceIndex: number;
  isActive: boolean;
  createdAt: number;
}

export interface BackupExpenseRow {
  id: string;
  group_id: string;
  title: string;
  amount_cents: number;
  paid_by_id: string;
  category?: string | null;
  recurring_rule_id?: string | null;
  split_mode: string;
  is_settlement: number;
  date: number;
  original_currency?: string | null;
  original_amount_cents?: number | null;
  exchange_rate?: number | null;
}

export interface BackupRecurringExpenseRow {
  id: string;
  group_id: string;
  title: string;
  amount_cents: number;
  paid_by_id: string;
  payers_json?: string | null;
  category: string;
  split_mode: string;
  splits_json: string;
  original_currency?: string | null;
  original_amount_cents?: number | null;
  exchange_rate?: number | null;
  frequency: string;
  anchor_date: number;
  next_due_date: number;
  occurrence_index: number;
  is_active: number;
  created_at: number;
}

export interface BackupPayload {
  version: 1 | 2 | 3 | 4 | 5;
  exportedAt: number;
  settings: { key: string; value: string }[];
  groups: { id: string; name: string; currency: string; created_at: number }[];
  members: { id: string; group_id: string; name: string; is_me: number }[];
  expenses: BackupExpenseRow[];
  expense_splits: {
    id: string;
    expense_id: string;
    member_id: string;
    amount_owed_cents: number;
  }[];
  expense_payers?: {
    id: string;
    expense_id: string;
    member_id: string;
    amount_cents: number;
  }[];
  recurring_expenses?: BackupRecurringExpenseRow[];
}
