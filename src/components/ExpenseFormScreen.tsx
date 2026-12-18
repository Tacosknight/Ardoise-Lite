import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { Check, ChevronDown, ChevronRight, Minus, Plus, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  createExpense,
  createRecurringExpense,
  deleteExpense,
  deleteRecurringExpense,
  getExpenseById,
  getGroupDetail,
  getRecurringExpenseById,
  processDueRecurringExpenses,
  updateExpense,
  updateRecurringExpense,
} from '../db/repositories';
import {
  calculateEqualPayers,
  calculateEqualSplits,
  calculateExactSplits,
  calculateSharesSplits,
  getPrimaryPayerId,
  inferSharesFromSplits,
  SplitAllocation,
  validateExpensePayers,
} from '../domain/balance';
import {
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  suggestCategoryFromTitle,
} from '../domain/categories';
import { RECURRENCE_FREQUENCIES, RecurrenceFrequency } from '../domain/recurrence';
import { CategoryIcon } from './CategoryIcon';
import {
  appendCalculatorOperator,
  CalculatorOperator,
  evaluateAmountExpression,
  hasArithmeticOperator,
  sanitizeCalculatorInput,
} from '../domain/calculator';
import {
  computeExchangeRate,
  convertExactSplitsToGroupCurrency,
  convertMinorUnits,
  formatRateText,
  getDefaultRatesPerEur,
  parseExchangeRateInput,
  RatesPerEurMap,
} from '../domain/currency';
import {
  formatCents,
  formatCentsForInput,
  formatDateRowFr,
  formatExchangeRate,
  formatMemberDisplayName,
} from '../domain/format';
import {
  CurrencyCode,
  getCurrencyDecimals,
  getCurrencySymbol,
  Member,
  SplitMode,
} from '../domain/types';
import {
  getExchangeRatesSnapshot,
  refreshExchangeRatesIfStale,
} from '../services/exchangeRates';
import { COLORS, ICON_STROKE_WIDTH } from '../theme/tokens';
import { hapticLight, hapticSuccess } from '../utils/haptics';
import { CalculatorOperatorBar } from './CalculatorOperatorBar';
import { CurrencyPickerModal } from './CurrencyPickerModal';
import { FloatingActionButton } from './FloatingActionButton';
import { HairlineDivider } from './HairlineDivider';
import { IconButton } from './IconButton';
import { ModalSheet } from './ModalSheet';
import { MonoAmount } from './MonoAmount';
import { Screen } from './Screen';
import { Section } from './Section';
import { getShareSegmentStyle, SharesBar } from './SharesBar';

interface ExpenseFormScreenProps {
  groupId: string;
  expenseId?: string;
  recurringRuleId?: string;
  defaultFrequency?: RecurrenceFrequency;
}

const SPLIT_TABS: readonly { mode: SplitMode; label: string }[] = [
  { mode: 'equal', label: 'Parts égales' },
  { mode: 'exact', label: 'Montants' },
  { mode: 'percent', label: 'Parts' },
] as const;

function convertInputBetweenDecimals(
  raw: string,
  fromDecimals: 0 | 2,
  toDecimals: 0 | 2,
  targetCurrency: CurrencyCode,
): string {
  if (!raw.trim() || fromDecimals === toDecimals) {
    return raw;
  }
  const evaluated = evaluateAmountExpression(raw, fromDecimals);
  if (!evaluated) {
    return sanitizeCalculatorInput(raw, toDecimals);
  }
  const convertedMinor =
    toDecimals === 0
      ? Math.round(evaluated.minorUnits / 100)
      : evaluated.minorUnits * 100;
  return convertedMinor > 0 ? formatCentsForInput(convertedMinor, targetCurrency) : '';
}

export function ExpenseFormScreen({
  groupId,
  expenseId,
  recurringRuleId,
  defaultFrequency,
}: ExpenseFormScreenProps) {
  const isEditingRule = Boolean(recurringRuleId);
  const isEditing = Boolean(expenseId || recurringRuleId);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [groupName, setGroupName] = useState('');
  const [groupCurrency, setGroupCurrency] = useState<CurrencyCode>('EUR');
  const [expenseCurrency, setExpenseCurrency] = useState<CurrencyCode>('EUR');
  const [ratesPerEur, setRatesPerEur] = useState<RatesPerEurMap>(() =>
    getDefaultRatesPerEur(),
  );
  const [customRate, setCustomRate] = useState<number | null>(null);
  const [members, setMembers] = useState<Member[]>([]);

  const [amountInput, setAmountInput] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('other');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [frequency, setFrequency] = useState<RecurrenceFrequency | null>(
    defaultFrequency ?? null,
  );
  const [linkedRuleId, setLinkedRuleId] = useState<string | null>(null);
  const [paidById, setPaidById] = useState('');
  const [multiPayer, setMultiPayer] = useState(false);
  const [payerInputs, setPayerInputs] = useState<Record<string, string>>({});
  const [dateMs, setDateMs] = useState(() => Date.now());
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [exactInputs, setExactInputs] = useState<Record<string, string>>({});
  const [shareCounts, setShareCounts] = useState<Record<string, number>>({});
  const [highlightedMemberId, setHighlightedMemberId] = useState<string | null>(null);
  const [activeCalcTarget, setActiveCalcTarget] = useState<'amount' | string | null>(null);

  const [payerModalOpen, setPayerModalOpen] = useState(false);
  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [draftRateInput, setDraftRateInput] = useState('');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const amountInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const titleInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [detail, rateSnapshot] = await Promise.all([
          getGroupDetail(groupId),
          getExchangeRatesSnapshot(),
        ]);
        if (!active) return;

        setRatesPerEur(rateSnapshot.rates);
        void refreshExchangeRatesIfStale().then((fresh) => {
          if (active) {
            setRatesPerEur(fresh.rates);
          }
        });

        if (!detail) {
          Alert.alert('Groupe introuvable', "Ce groupe n'existe plus.");
          hapticSuccess();
          router.back();
          return;
        }

        setGroupName(detail.group.name);
        setGroupCurrency(detail.group.currency);
        setMembers(detail.members);

        const defaultPayer =
          detail.members.find((m) => m.isMe)?.id ?? detail.members[0]?.id ?? '';

        if (expenseId || recurringRuleId) {
          const existingExpense = expenseId ? await getExpenseById(expenseId) : null;
          const existingRule = recurringRuleId
            ? await getRecurringExpenseById(recurringRuleId)
            : null;
          const existing = existingExpense ?? (existingRule ? {
            ...existingRule,
            date: existingRule.anchorDate,
            recurringRuleId: existingRule.id,
          } : null);
          if (!active) return;
          if (!existing) {
            Alert.alert(
              isEditingRule ? 'Règle introuvable' : 'Dépense introuvable',
              isEditingRule ? "Cette règle n'existe plus." : "Cette dépense n'existe plus.",
            );
            hapticSuccess();
            router.back();
            return;
          }

          if (existingRule) {
            setFrequency(existingRule.frequency);
          } else if (existingExpense?.recurringRuleId) {
            setLinkedRuleId(existingExpense.recurringRuleId);
          }

          const hasForeignOrigin =
            Boolean(existing.originalCurrency) &&
            existing.originalCurrency !== detail.group.currency &&
            existing.originalAmountCents != null;

          const activeExpenseCurrency =
            hasForeignOrigin && existing.originalCurrency
              ? existing.originalCurrency
              : detail.group.currency;

          const activeOriginalMinor =
            hasForeignOrigin && existing.originalAmountCents != null
              ? existing.originalAmountCents
              : existing.amountCents;

          setExpenseCurrency(activeExpenseCurrency);
          setCustomRate(
            hasForeignOrigin && existing.exchangeRate && existing.exchangeRate > 0
              ? existing.exchangeRate
              : null,
          );
          setAmountInput(formatCentsForInput(activeOriginalMinor, activeExpenseCurrency));
          setTitle(existing.title);
          setCategory(existing.category ?? 'other');
          setCategoryTouched(true);
          setPaidById(existing.paidById);
          setDateMs(existing.date);
          setSplitMode(existing.splitMode);

          if (existing.payers && existing.payers.length > 1) {
            setMultiPayer(true);
            const nextPayerInputs: Record<string, string> = {};
            if (hasForeignOrigin && existing.amountCents > 0 && activeOriginalMinor > 0) {
              const projectedPayers = convertExactSplitsToGroupCurrency(
                activeOriginalMinor,
                existing.payers.map((p) => ({
                  memberId: p.memberId,
                  originalMinor: p.amountCents,
                })),
                existing.amountCents,
              );
              for (const p of projectedPayers) {
                nextPayerInputs[p.memberId] = formatCentsForInput(
                  p.amountOwedCents,
                  activeExpenseCurrency,
                );
              }
            } else {
              for (const p of existing.payers) {
                nextPayerInputs[p.memberId] = formatCentsForInput(
                  p.amountCents,
                  activeExpenseCurrency,
                );
              }
            }
            setPayerInputs(nextPayerInputs);
          } else {
            setMultiPayer(false);
            setPayerInputs({});
          }

          const splitMap = new Map(existing.splits.map((s) => [s.memberId, s.amountOwedCents]));
          const exactForeignMap = new Map<string, number>();

          if (
            hasForeignOrigin &&
            existing.splitMode === 'exact' &&
            existing.amountCents > 0 &&
            activeOriginalMinor > 0
          ) {
            const projected = convertExactSplitsToGroupCurrency(
              activeOriginalMinor,
              existing.splits.map((s) => ({
                memberId: s.memberId,
                originalMinor: s.amountOwedCents,
              })),
              existing.amountCents,
            );
            for (const p of projected) {
              exactForeignMap.set(p.memberId, p.amountOwedCents);
            }
          }

          const nextSelected: Record<string, boolean> = {};
          const nextExact: Record<string, string> = {};
          const memberIds = detail.members.map((m) => m.id);
          const inferredShares =
            existing.splitMode === 'percent'
              ? inferSharesFromSplits(memberIds, existing.splits)
              : null;
          const nextShares: Record<string, number> = {};

          for (const m of detail.members) {
            const owedGroup = splitMap.get(m.id) ?? 0;
            const owedDisplay = hasForeignOrigin
              ? (exactForeignMap.get(m.id) ?? 0)
              : owedGroup;
            nextSelected[m.id] = owedGroup > 0;
            nextExact[m.id] =
              owedDisplay > 0 ? formatCentsForInput(owedDisplay, activeExpenseCurrency) : '';
            nextShares[m.id] = inferredShares
              ? (inferredShares[m.id] ?? 0)
              : owedGroup > 0
                ? 1
                : 0;
          }

          setSelectedIds(nextSelected);
          setExactInputs(nextExact);
          setShareCounts(nextShares);
        } else {
          setExpenseCurrency(detail.group.currency);
          setCustomRate(null);
          setPaidById(defaultPayer);
          const allSelected: Record<string, boolean> = {};
          const initialShares: Record<string, number> = {};
          for (const m of detail.members) {
            allSelected[m.id] = true;
            initialShares[m.id] = 1;
          }
          setSelectedIds(allSelected);
          setShareCounts(initialShares);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [groupId, expenseId, recurringRuleId, isEditingRule, router]);

  const expenseDecimals = getCurrencyDecimals(expenseCurrency);
  const isForeignCurrency = expenseCurrency !== groupCurrency;

  const suggestedRate = useMemo(
    () => computeExchangeRate(expenseCurrency, groupCurrency, ratesPerEur),
    [expenseCurrency, groupCurrency, ratesPerEur],
  );

  const effectiveRate = isForeignCurrency ? (customRate ?? suggestedRate) : 1;

  const amountEvaluation = useMemo(
    () => evaluateAmountExpression(amountInput, expenseDecimals),
    [amountInput, expenseDecimals],
  );

  const parsedOriginalMinor = amountEvaluation?.minorUnits ?? 0;

  const convertedGroupCents = useMemo(() => {
    if (!isForeignCurrency) {
      return parsedOriginalMinor;
    }
    return convertMinorUnits(
      parsedOriginalMinor,
      expenseCurrency,
      groupCurrency,
      effectiveRate,
    );
  }, [isForeignCurrency, parsedOriginalMinor, expenseCurrency, groupCurrency, effectiveRate]);

  const activeMemberIds = useMemo(
    () => members.filter((m) => selectedIds[m.id]).map((m) => m.id),
    [members, selectedIds],
  );

  const equalSplits = useMemo(
    () => calculateEqualSplits(convertedGroupCents, activeMemberIds),
    [convertedGroupCents, activeMemberIds],
  );

  const equalSplitMap = useMemo(
    () => new Map(equalSplits.map((s) => [s.memberId, s.amountOwedCents])),
    [equalSplits],
  );

  const exactResult = useMemo(() => {
    const entries = activeMemberIds.map((id) => {
      const evaluated = evaluateAmountExpression(exactInputs[id] ?? '', expenseDecimals);
      return {
        memberId: id,
        amountCents: evaluated?.minorUnits ?? 0,
      };
    });
    return calculateExactSplits(parsedOriginalMinor, entries);
  }, [activeMemberIds, exactInputs, parsedOriginalMinor, expenseDecimals]);

  const sharesResult = useMemo(() => {
    const entries = members.map((m) => ({
      memberId: m.id,
      shares: selectedIds[m.id] ? (shareCounts[m.id] ?? 1) : 0,
    }));
    return calculateSharesSplits(convertedGroupCents, entries);
  }, [members, selectedIds, shareCounts, convertedGroupCents]);

  const sharesSplitMap = useMemo(
    () => new Map(sharesResult.splits.map((s) => [s.memberId, s.amountOwedCents])),
    [sharesResult.splits],
  );

  const handleSelectExpenseCurrency = (nextCurrency: CurrencyCode) => {
    if (nextCurrency === expenseCurrency) return;
    hapticLight();
    const prevDecimals = getCurrencyDecimals(expenseCurrency);
    const nextDecimals = getCurrencyDecimals(nextCurrency);

    if (prevDecimals !== nextDecimals) {
      setAmountInput((prev) =>
        convertInputBetweenDecimals(prev, prevDecimals, nextDecimals, nextCurrency),
      );
      setExactInputs((prev) => {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(prev)) {
          next[k] = convertInputBetweenDecimals(v, prevDecimals, nextDecimals, nextCurrency);
        }
        return next;
      });
      setPayerInputs((prev) => {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(prev)) {
          next[k] = convertInputBetweenDecimals(v, prevDecimals, nextDecimals, nextCurrency);
        }
        return next;
      });
    }

    setCustomRate(null);
    setExpenseCurrency(nextCurrency);
  };

  const handleSwitchMode = (nextMode: SplitMode) => {
    if (nextMode === splitMode) return;
    hapticLight();
    setHighlightedMemberId(null);

    if (nextMode === 'exact') {
      const hasAnyValue = activeMemberIds.some(
        (id) => (exactInputs[id] ?? '').trim().length > 0,
      );
      if (!hasAnyValue && parsedOriginalMinor > 0 && activeMemberIds.length > 0) {
        const seededSplits = calculateEqualSplits(parsedOriginalMinor, activeMemberIds);
        const seeded: Record<string, string> = {};
        for (const s of seededSplits) {
          seeded[s.memberId] = formatCentsForInput(s.amountOwedCents, expenseCurrency);
        }
        setExactInputs(seeded);
      }
    } else if (nextMode === 'percent') {
      const hasAnyShares = members.some(
        (m) => selectedIds[m.id] && (shareCounts[m.id] ?? 0) > 0,
      );
      if (!hasAnyShares) {
        const seeded: Record<string, number> = {};
        for (const m of members) {
          seeded[m.id] = selectedIds[m.id] ? 1 : 0;
        }
        setShareCounts(seeded);
      }
    }

    setSplitMode(nextMode);
  };

  const handleToggleMember = (memberId: string) => {
    hapticLight();
    setSelectedIds((prev) => {
      const nextChecked = !prev[memberId];
      if (!nextChecked) {
        setExactInputs((ex) => ({ ...ex, [memberId]: '' }));
        setShareCounts((sc) => ({ ...sc, [memberId]: 0 }));
      } else {
        setShareCounts((sc) => ({
          ...sc,
          [memberId]: Math.max(1, sc[memberId] ?? 1),
        }));
      }
      return { ...prev, [memberId]: nextChecked };
    });
  };

  const handleAmountChange = (raw: string) => {
    setAmountInput(sanitizeCalculatorInput(raw, expenseDecimals));
  };

  const handleAmountOperator = (op: CalculatorOperator) => {
    setAmountInput((prev) => appendCalculatorOperator(prev, op));
  };

  const handleEvaluateAmount = () => {
    if (!amountEvaluation) return;
    setAmountInput(
      amountEvaluation.minorUnits > 0
        ? formatCentsForInput(amountEvaluation.minorUnits, expenseCurrency)
        : '',
    );
  };

  const handleExactChange = (memberId: string, raw: string) => {
    const clean = sanitizeCalculatorInput(raw, expenseDecimals);
    setExactInputs((prev) => ({ ...prev, [memberId]: clean }));
    if (clean.length > 0 && !selectedIds[memberId]) {
      setSelectedIds((prev) => ({ ...prev, [memberId]: true }));
    }
  };

  const handleEvaluateExact = (memberId: string) => {
    const raw = exactInputs[memberId] ?? '';
    if (!hasArithmeticOperator(raw)) return;
    const evaluated = evaluateAmountExpression(raw, expenseDecimals);
    if (!evaluated) return;
    setExactInputs((prev) => ({
      ...prev,
      [memberId]:
        evaluated.minorUnits > 0
          ? formatCentsForInput(evaluated.minorUnits, expenseCurrency)
          : '',
    }));
  };

  const handleStepShares = (memberId: string, delta: -1 | 1) => {
    hapticLight();
    setHighlightedMemberId(memberId);
    const current = selectedIds[memberId] ? (shareCounts[memberId] ?? 1) : 0;
    const next = Math.max(0, Math.min(99, current + delta));
    setShareCounts((prev) => ({ ...prev, [memberId]: next }));
    setSelectedIds((prev) => ({ ...prev, [memberId]: next > 0 }));
  };

  const handleOpenRateModal = () => {
    setDraftRateInput(formatExchangeRate(effectiveRate));
    setRateModalOpen(true);
  };

  const handleApplyCustomRate = () => {
    const parsed = parseExchangeRateInput(draftRateInput);
    if (!parsed) {
      Alert.alert('Taux invalide', 'Veuillez saisir un taux de change positif.');
      return;
    }
    hapticLight();
    setCustomRate(parsed);
    setRateModalOpen(false);
  };

  const handleDateChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      setDatePickerOpen(false);
    }
    if (event.type === 'set' && selected) {
      setDateMs(selected.getTime());
    }
  };

  const splitValid =
    activeMemberIds.length > 0 &&
    (splitMode === 'equal'
      ? equalSplits.length > 0
      : splitMode === 'exact'
        ? exactResult.isValid
        : sharesResult.isValid);

  const payersResult = useMemo(() => {
    const entries = members.map((m) => ({
      memberId: m.id,
      amountCents: evaluateAmountExpression(payerInputs[m.id] ?? '', expenseDecimals)?.minorUnits ?? 0,
    }));
    return validateExpensePayers(parsedOriginalMinor, entries);
  }, [members, payerInputs, parsedOriginalMinor, expenseDecimals]);

  const payersValid = multiPayer ? payersResult.isValid : Boolean(paidById);

  const canSave =
    !saving &&
    parsedOriginalMinor > 0 &&
    convertedGroupCents > 0 &&
    title.trim().length > 0 &&
    payersValid &&
    splitValid;

  const handleSave = async () => {
    if (saving) return;

    if (hasArithmeticOperator(amountInput) && amountEvaluation) {
      setAmountInput(formatCentsForInput(amountEvaluation.minorUnits, expenseCurrency));
    }

    if (parsedOriginalMinor <= 0) {
      Alert.alert('Montant requis', 'Veuillez saisir un montant supérieur à 0.');
      amountInputRef.current?.focus();
      return;
    }
    if (isForeignCurrency && convertedGroupCents <= 0) {
      Alert.alert(
        'Montant trop faible',
        `Le montant converti en ${groupCurrency} est inférieur à la plus petite unité.`,
      );
      amountInputRef.current?.focus();
      return;
    }
    if (title.trim().length === 0) {
      Alert.alert('Libellé requis', 'Veuillez indiquer un libellé pour cette dépense.');
      titleInputRef.current?.focus();
      return;
    }
    if (activeMemberIds.length === 0) {
      Alert.alert('Participants requis', 'Sélectionnez au moins un participant.');
      return;
    }
    if (multiPayer && !payersResult.isValid) {
      const rem = payersResult.remainingCents;
      const msg =
        rem > 0
          ? `Il reste ${formatCents(rem, expenseCurrency)} à attribuer aux payeurs.`
          : `La somme des payeurs dépasse le montant de ${formatCents(Math.abs(rem), expenseCurrency)}.`;
      Alert.alert('Payeurs incomplets', msg);
      return;
    }
    if (splitMode === 'exact' && !exactResult.isValid) {
      const rem = exactResult.remainingCents;
      const msg =
        rem > 0
          ? `Il reste ${formatCents(rem, expenseCurrency)} à répartir entre les participants.`
          : `La somme des parts dépasse le montant de ${formatCents(Math.abs(rem), expenseCurrency)}.`;
      Alert.alert('Répartition incomplète', msg);
      return;
    }
    if (splitMode === 'percent' && !sharesResult.isValid) {
      Alert.alert(
        'Parts requises',
        'Attribuez au moins 1 part à un participant pour répartir la dépense.',
      );
      return;
    }

    let finalSplits: SplitAllocation[];
    if (splitMode === 'equal') {
      finalSplits = equalSplits;
    } else if (splitMode === 'exact') {
      finalSplits = isForeignCurrency
        ? convertExactSplitsToGroupCurrency(
            convertedGroupCents,
            exactResult.splits.map((s) => ({
              memberId: s.memberId,
              originalMinor: s.amountOwedCents,
            })),
            parsedOriginalMinor,
          )
        : exactResult.splits;
    } else {
      finalSplits = sharesResult.splits;
    }

    const currencyMetaPayload = isForeignCurrency
      ? {
          originalCurrency: expenseCurrency,
          originalAmountCents: parsedOriginalMinor,
          exchangeRate: effectiveRate,
        }
      : {
          originalCurrency: null,
          originalAmountCents: null,
          exchangeRate: null,
        };

    const finalPayers = multiPayer
      ? (isForeignCurrency
          ? convertExactSplitsToGroupCurrency(
              convertedGroupCents,
              payersResult.payers.map((p) => ({
                memberId: p.memberId,
                originalMinor: p.amountCents,
              })),
              parsedOriginalMinor,
            ).map((s) => ({ memberId: s.memberId, amountCents: s.amountOwedCents }))
          : payersResult.payers
        ).filter((p) => p.amountCents > 0)
      : undefined;

    const finalPaidById =
      finalPayers && finalPayers.length > 0
        ? getPrimaryPayerId(finalPayers, paidById)
        : paidById;

    setSaving(true);
    try {
      if (recurringRuleId) {
        await updateRecurringExpense(recurringRuleId, {
          title: title.trim(),
          amountCents: convertedGroupCents,
          paidById: finalPaidById,
          payers: finalPayers,
          category,
          splitMode,
          splits: finalSplits,
          ...currencyMetaPayload,
          frequency: frequency ?? 'monthly',
          anchorDate: dateMs,
        });
      } else if (expenseId) {
        await updateExpense(expenseId, {
          title: title.trim(),
          amountCents: convertedGroupCents,
          paidById: finalPaidById,
          payers: finalPayers,
          category,
          splitMode,
          date: dateMs,
          splits: finalSplits,
          ...currencyMetaPayload,
        });
      } else if (frequency !== null) {
        await createRecurringExpense({
          groupId,
          title: title.trim(),
          amountCents: convertedGroupCents,
          paidById: finalPaidById,
          payers: finalPayers,
          category,
          splitMode,
          splits: finalSplits,
          ...currencyMetaPayload,
          frequency,
          anchorDate: dateMs,
          createInitialOccurrence: true,
        });
        await processDueRecurringExpenses(groupId);
      } else {
        await createExpense({
          groupId,
          title: title.trim(),
          amountCents: convertedGroupCents,
          paidById: finalPaidById,
          payers: finalPayers,
          category,
          splitMode,
          date: dateMs,
          splits: finalSplits,
          ...currencyMetaPayload,
        });
      }
      hapticSuccess();
      router.back();
    } catch (error) {
      Alert.alert(
        'Erreur',
        error instanceof Error ? error.message : 'Impossible d’enregistrer la dépense.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!expenseId && !recurringRuleId) return;
    Alert.alert(
      recurringRuleId ? 'Supprimer la récurrence' : 'Supprimer la dépense',
      `Supprimer définitivement « ${title.trim() || 'cet élément'} » ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            if (recurringRuleId) {
              await deleteRecurringExpense(recurringRuleId);
            } else if (expenseId) {
              await deleteExpense(expenseId);
            }
            hapticSuccess();
            router.back();
          },
        },
      ],
    );
  };

  const payer = members.find((m) => m.id === paidById);
  const expenseCurrencySymbol = getCurrencySymbol(expenseCurrency);

  const amountHasExpr = hasArithmeticOperator(amountInput);
  const showMainCalcBar = activeCalcTarget === 'amount' || amountHasExpr;
  const mainCalcPreview = amountHasExpr
    ? amountEvaluation
      ? `= ${formatCents(amountEvaluation.minorUnits, expenseCurrency)}`
      : 'Expression incomplète'
    : null;

  const activeExactMemberId = useMemo(() => {
    if (activeCalcTarget && activeCalcTarget.startsWith('exact:')) {
      return activeCalcTarget.slice(6);
    }
    const exprMember = activeMemberIds.find((id) =>
      hasArithmeticOperator(exactInputs[id] ?? ''),
    );
    return exprMember ?? null;
  }, [activeCalcTarget, activeMemberIds, exactInputs]);

  const activeExactRaw = activeExactMemberId
    ? (exactInputs[activeExactMemberId] ?? '')
    : '';
  const activeExactHasExpr = hasArithmeticOperator(activeExactRaw);
  const activeExactEval = activeExactMemberId
    ? evaluateAmountExpression(activeExactRaw, expenseDecimals)
    : null;
  const exactCalcPreview = activeExactHasExpr
    ? activeExactEval
      ? `= ${formatCents(activeExactEval.minorUnits, expenseCurrency)}`
      : 'Expression incomplète'
    : null;

  const splitSummaryAccessory = useMemo(() => {
    if (splitMode === 'equal') {
      const count = activeMemberIds.length;
      return (
        <Text
          className="font-label text-label-sm text-on-surface-muted"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {count} {count > 1 ? 'participants' : 'participant'}
        </Text>
      );
    }

    if (splitMode === 'exact') {
      const rem = exactResult.remainingCents;
      const isOk = parsedOriginalMinor > 0 && rem === 0;
      const label =
        rem >= 0
          ? `${formatCents(rem, expenseCurrency)} restant`
          : `${formatCents(Math.abs(rem), expenseCurrency)} en trop`;
      return (
        <Text
          className={`font-mono text-label-sm ${
            isOk
              ? 'text-positive'
              : parsedOriginalMinor === 0
                ? 'text-on-surface-muted'
                : 'text-negative'
          }`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {label}
        </Text>
      );
    }

    const totalShares = sharesResult.totalShares;
    return (
      <Text
        className={`font-mono text-label-sm ${
          totalShares > 0 ? 'text-on-surface-muted' : 'text-negative'
        }`}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {totalShares} {totalShares > 1 ? 'parts au total' : 'part au total'}
      </Text>
    );
  }, [
    splitMode,
    activeMemberIds.length,
    exactResult.remainingCents,
    sharesResult.totalShares,
    parsedOriginalMinor,
    expenseCurrency,
  ]);

  const draftRateParsed = parseExchangeRateInput(draftRateInput);
  const draftConvertedPreview = draftRateParsed
    ? convertMinorUnits(parsedOriginalMinor, expenseCurrency, groupCurrency, draftRateParsed)
    : null;

  if (loading) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator color={COLORS.primary} />
      </Screen>
    );
  }

  return (
    <Screen>
      {/* Contextual Top Header */}
      <View className="flex-row items-center gap-gutter-xs px-gutter-md pt-gutter-md pb-gutter-md">
        <IconButton onPress={() => router.back()} accessibilityLabel="Fermer">
          <X size={22} color={COLORS.onSurfaceMuted} strokeWidth={ICON_STROKE_WIDTH} />
        </IconButton>

        <View className="flex-1 min-w-0">
          <Text
            numberOfLines={1}
            className="font-headline text-headline-md text-on-background"
          >
            {isEditingRule
              ? 'Modifier la récurrence'
              : isEditing
                ? 'Modifier la dépense'
                : 'Nouvelle dépense'}
          </Text>
          <Text
            numberOfLines={1}
            className="font-body text-body-sm text-on-surface-muted"
          >
            {groupName}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-section pt-gutter-sm pb-dock-clearance"
          keyboardShouldPersistTaps="handled"
        >
          {/* Amount Hero Input + Currency Pill + Quick Calculator */}
          <View className="px-gutter-lg py-gutter-md items-center gap-gutter-sm">
            <Text className="font-label text-label-sm text-on-surface-muted">Montant</Text>

            <View className="flex-row items-center justify-center gap-gutter-sm border-b border-border pb-gutter-sm px-gutter-md">
              <Pressable
                onPress={() => amountInputRef.current?.focus()}
                className="flex-row items-baseline justify-center"
              >
                <TextInput
                  ref={amountInputRef}
                  value={amountInput}
                  onChangeText={handleAmountChange}
                  onFocus={() => setActiveCalcTarget('amount')}
                  onBlur={() => {
                    if (hasArithmeticOperator(amountInput) && amountEvaluation) {
                      handleEvaluateAmount();
                    }
                    setActiveCalcTarget((prev) => (prev === 'amount' ? null : prev));
                  }}
                  placeholder={expenseDecimals === 0 ? '0' : '0,00'}
                  placeholderTextColor={COLORS.onSurfaceMuted}
                  keyboardType="decimal-pad"
                  autoFocus={!isEditing}
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => {
                    if (hasArithmeticOperator(amountInput) && amountEvaluation) {
                      handleEvaluateAmount();
                    }
                    titleInputRef.current?.focus();
                  }}
                  accessibilityLabel={`Montant en ${expenseCurrency}`}
                  className="min-w-[128px] text-center font-mono text-display-brand text-on-background py-0"
                  style={{ fontVariant: ['tabular-nums'] }}
                />
              </Pressable>

              <Pressable
                onPress={() => {
                  hapticLight();
                  setCurrencyModalOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Changer la devise (${expenseCurrency})`}
                className="flex-row items-center gap-1 bg-surface border border-border rounded-sm px-gutter-sm py-1 active:opacity-75"
              >
                <Text className="font-mono text-title-sm text-on-surface">
                  {expenseCurrency}
                </Text>
                <ChevronDown
                  size={14}
                  color={COLORS.onSurfaceMuted}
                  strokeWidth={ICON_STROKE_WIDTH}
                />
              </Pressable>
            </View>

            <CalculatorOperatorBar
              visible={showMainCalcBar}
              previewText={mainCalcPreview}
              hasExpression={amountHasExpr}
              onOperator={handleAmountOperator}
              onEvaluate={handleEvaluateAmount}
            />

            {isForeignCurrency ? (
              <Pressable
                onPress={handleOpenRateModal}
                accessibilityRole="button"
                accessibilityLabel="Modifier le taux de change"
                className="flex-row flex-wrap items-center justify-center gap-1 px-gutter-md py-gutter-xs active:opacity-75"
              >
                <Text
                  className="font-mono text-body-sm text-on-surface"
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  ≈ {formatCents(convertedGroupCents, groupCurrency)}
                </Text>
                <Text
                  className="font-body text-body-sm text-on-surface-muted"
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  · {formatRateText(expenseCurrency, groupCurrency, effectiveRate)} ·
                </Text>
                <Text className="font-label text-label-sm text-primary">Modifier</Text>
              </Pressable>
            ) : null}
          </View>

          {/* Expense Details */}
          <Section>
            <View className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md">
              <Text className="font-body text-body-md text-on-surface-muted shrink-0">
                Libellé
              </Text>
              <TextInput
                ref={titleInputRef}
                value={title}
                onChangeText={(nextTitle) => {
                  setTitle(nextTitle);
                  if (!categoryTouched) {
                    setCategory(suggestCategoryFromTitle(nextTitle));
                  }
                }}
                placeholder="Ex. Dîner, Billets..."
                placeholderTextColor={COLORS.onSurfaceMuted}
                returnKeyType="done"
                className="flex-1 text-right font-title text-title-md text-on-surface py-0"
              />
            </View>

            <HairlineDivider />

            <Pressable
              onPress={() => {
                if (!multiPayer) {
                  setPayerModalOpen(true);
                }
              }}
              className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
            >
              <Text className="font-body text-body-md text-on-surface-muted shrink-0">
                Payé par
              </Text>
              {multiPayer ? (
                <Pressable
                  onPress={() => {
                    hapticLight();
                    const primary = getPrimaryPayerId(payersResult.payers, paidById);
                    if (primary) setPaidById(primary);
                    setMultiPayer(false);
                  }}
                  className="px-gutter-sm py-1 rounded-sm bg-surface border border-border active:opacity-75"
                >
                  <Text className="font-label text-label-sm text-primary">
                    Payeur unique
                  </Text>
                </Pressable>
              ) : (
                <View className="flex-row items-center gap-gutter-xs shrink-0 max-w-[65%]">
                  <Text
                    numberOfLines={1}
                    className="font-title text-title-md text-on-surface"
                  >
                    {payer ? formatMemberDisplayName(payer) : 'Sélectionner'}
                  </Text>
                  <ChevronRight
                    size={18}
                    color={COLORS.onSurfaceMuted}
                    strokeWidth={ICON_STROKE_WIDTH}
                  />
                </View>
              )}
            </Pressable>

            {multiPayer ? (
              <View className="px-gutter-lg pb-gutter-md gap-gutter-sm">
                <View className="flex-row items-center justify-between gap-gutter-sm">
                  <Text
                    className={`font-mono text-label-sm ${
                      payersResult.isValid
                        ? 'text-positive'
                        : payersResult.remainingCents < 0
                          ? 'text-negative'
                          : 'text-on-surface-muted'
                    }`}
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {payersResult.isValid
                      ? 'Total payé exact'
                      : payersResult.remainingCents > 0
                        ? `Reste ${formatCents(payersResult.remainingCents, expenseCurrency)}`
                        : `Dépassement de ${formatCents(Math.abs(payersResult.remainingCents), expenseCurrency)}`}
                  </Text>
                  {parsedOriginalMinor > 0 && members.length > 0 ? (
                    <Pressable
                      onPress={() => {
                        hapticLight();
                        const equalPayers = calculateEqualPayers(
                          parsedOriginalMinor,
                          members.map((m) => m.id),
                        );
                        const next: Record<string, string> = {};
                        for (const ep of equalPayers) {
                          next[ep.memberId] = formatCentsForInput(
                            ep.amountCents,
                            expenseCurrency,
                          );
                        }
                        setPayerInputs(next);
                      }}
                      className="px-gutter-sm py-1 rounded-sm bg-surface border border-border active:opacity-75"
                    >
                      <Text className="font-label text-label-sm text-primary">
                        Parts égales
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                {members.map((member) => (
                  <View
                    key={member.id}
                    className="flex-row items-center justify-between gap-gutter-md py-1"
                  >
                    <Text
                      numberOfLines={1}
                      className="font-body text-body-md text-on-surface flex-1 min-w-0"
                    >
                      {formatMemberDisplayName(member)}
                    </Text>
                    <View className="flex-row items-baseline gap-gutter-xs shrink-0 border-b border-border pb-0.5">
                      <TextInput
                        value={payerInputs[member.id] ?? ''}
                        onChangeText={(txt) =>
                          setPayerInputs((prev) => ({ ...prev, [member.id]: txt }))
                        }
                        placeholder={expenseDecimals === 0 ? '0' : '0,00'}
                        placeholderTextColor={COLORS.onSurfaceMuted}
                        keyboardType="decimal-pad"
                        accessibilityLabel={`Montant payé par ${formatMemberDisplayName(member)}`}
                        className="w-20 text-right font-mono text-title-sm text-on-surface py-0"
                        style={{ fontVariant: ['tabular-nums'] }}
                      />
                      <Text className="font-mono text-body-sm text-on-surface-muted">
                        {expenseCurrencySymbol}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            <HairlineDivider />

            <Pressable
              onPress={() => setDatePickerOpen(true)}
              className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
            >
              <Text className="font-body text-body-md text-on-surface-muted shrink-0">
                Date
              </Text>
              <Text
                className="font-title text-title-sm text-on-surface"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {formatDateRowFr(dateMs)}
              </Text>
            </Pressable>

            <HairlineDivider />

            <View className="py-gutter-md gap-gutter-sm">
              <Text className="px-gutter-lg font-body text-body-md text-on-surface-muted">
                Catégorie
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="px-gutter-lg gap-gutter-sm"
              >
                {EXPENSE_CATEGORIES.map((cat) => {
                  const selected = category === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => {
                        hapticLight();
                        setCategory(cat.id);
                        setCategoryTouched(true);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      className={`flex-row items-center gap-1.5 rounded-full border px-gutter-md py-1.5 ${
                        selected
                          ? 'bg-background border-primary'
                          : 'bg-background/50 border-border'
                      }`}
                    >
                      <CategoryIcon
                        category={cat.id}
                        size={14}
                        color={selected ? COLORS.primary : COLORS.onSurfaceMuted}
                      />
                      <Text
                        className={`font-label text-label-sm ${
                          selected ? 'text-primary' : 'text-on-surface-muted'
                        }`}
                      >
                        {cat.shortLabelFr}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {!expenseId || isEditingRule ? (
              <>
                <HairlineDivider />
                <View className="py-gutter-md gap-gutter-sm">
                  <Text className="px-gutter-lg font-body text-body-md text-on-surface-muted">
                    Répéter
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerClassName="px-gutter-lg gap-gutter-sm"
                  >
                    {!isEditingRule ? (
                      <Pressable
                        onPress={() => {
                          hapticLight();
                          setFrequency(null);
                        }}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: frequency === null }}
                        className={`rounded-full border px-gutter-md py-1.5 ${
                          frequency === null
                            ? 'bg-background border-primary'
                            : 'bg-background/50 border-border'
                        }`}
                      >
                        <Text
                          className={`font-label text-label-sm ${
                            frequency === null ? 'text-primary' : 'text-on-surface-muted'
                          }`}
                        >
                          Jamais
                        </Text>
                      </Pressable>
                    ) : null}

                    {RECURRENCE_FREQUENCIES.map((freq) => {
                      const selected = frequency === freq.id;
                      return (
                        <Pressable
                          key={freq.id}
                          onPress={() => {
                            hapticLight();
                            setFrequency(freq.id);
                          }}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: selected }}
                          className={`rounded-full border px-gutter-md py-1.5 ${
                            selected
                              ? 'bg-background border-primary'
                              : 'bg-background/50 border-border'
                          }`}
                        >
                          <Text
                            className={`font-label text-label-sm ${
                              selected ? 'text-primary' : 'text-on-surface-muted'
                            }`}
                          >
                            {freq.shortLabelFr}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              </>
            ) : linkedRuleId ? (
              <>
                <HairlineDivider />
                <Pressable
                  onPress={() => router.push(`/group/${groupId}/recurring`)}
                  className="flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md active:opacity-75"
                >
                  <Text className="font-body text-body-md text-on-surface-muted">
                    Dépense récurrente
                  </Text>
                  <View className="flex-row items-center gap-gutter-xs">
                    <Text className="font-label text-label-sm text-primary">
                      Gérer la règle
                    </Text>
                    <ChevronRight
                      size={16}
                      color={COLORS.primary}
                      strokeWidth={ICON_STROKE_WIDTH}
                    />
                  </View>
                </Pressable>
              </>
            ) : null}
          </Section>

          {/* Split Options */}
          <Section title="Répartition" rightAccessory={splitSummaryAccessory} boxed={false}>
            <View className="gap-gutter-md">
              {/* Segmented Split Mode */}
              <View className="px-gutter-lg">
                <View className="flex-row bg-surface border border-border rounded-DEFAULT p-gutter-xs gap-gutter-xs">
                  {SPLIT_TABS.map((tab) => {
                    const selected = splitMode === tab.mode;
                    return (
                      <Pressable
                        key={tab.mode}
                        onPress={() => handleSwitchMode(tab.mode)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                        className={`flex-1 rounded-sm py-gutter-sm px-gutter-sm items-center justify-center border ${
                          selected
                            ? 'bg-background border-border'
                            : 'border-transparent'
                        }`}
                      >
                        <Text
                          numberOfLines={1}
                          className={`font-label text-label-sm ${
                            selected ? 'text-on-background' : 'text-on-surface-muted'
                          }`}
                        >
                          {tab.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Quick Calculator Bar for Exact Split Fields */}
              {splitMode === 'exact' && activeExactMemberId ? (
                <View className="px-gutter-lg">
                  <CalculatorOperatorBar
                    visible
                    previewText={exactCalcPreview}
                    hasExpression={activeExactHasExpr}
                    onOperator={(op) => {
                      setExactInputs((prev) => ({
                        ...prev,
                        [activeExactMemberId]: appendCalculatorOperator(
                          prev[activeExactMemberId] ?? '',
                          op,
                        ),
                      }));
                    }}
                    onEvaluate={() => handleEvaluateExact(activeExactMemberId)}
                  />
                </View>
              ) : null}

              {/* Visual Proportional Shares Bar */}
              {splitMode === 'percent' ? (
                <SharesBar
                  items={members.map((m, idx) => ({
                    memberId: m.id,
                    label: formatMemberDisplayName(m),
                    shares: selectedIds[m.id] ? (shareCounts[m.id] ?? 1) : 0,
                    memberIndex: idx,
                  }))}
                  highlightedMemberId={highlightedMemberId}
                  onPressSegment={(memberId) => {
                    hapticLight();
                    setHighlightedMemberId((prev) =>
                      prev === memberId ? null : memberId,
                    );
                  }}
                />
              ) : null}

              {/* Participant Split List */}
              <View className="border-y border-border bg-surface">
                {members.map((member, index) => {
                  const isChecked = Boolean(selectedIds[member.id]);
                  const equalShare = equalSplitMap.get(member.id) ?? 0;
                  const memberShares = isChecked ? (shareCounts[member.id] ?? 1) : 0;
                  const memberShareCents = sharesSplitMap.get(member.id) ?? 0;
                  const sharePct =
                    sharesResult.totalShares > 0 && memberShares > 0
                      ? Math.round((memberShares * 100) / sharesResult.totalShares)
                      : 0;
                  const segmentStyle = getShareSegmentStyle(index);
                  const isHighlighted =
                    splitMode === 'percent' && highlightedMemberId === member.id;

                  return (
                    <React.Fragment key={member.id}>
                      {index > 0 ? <HairlineDivider /> : null}
                      <View
                        className={`flex-row items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md ${
                          isHighlighted ? 'bg-background/60' : ''
                        }`}
                      >
                        <Pressable
                          onPress={() => handleToggleMember(member.id)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: isChecked }}
                          className="flex-row items-center gap-gutter-md flex-1 min-w-0 py-gutter-xs"
                        >
                          {splitMode === 'percent' ? (
                            <View
                              className="h-3 w-3 rounded-full shrink-0"
                              style={{
                                backgroundColor:
                                  memberShares > 0 ? segmentStyle.fill : 'transparent',
                                borderWidth: 1,
                                borderColor:
                                  memberShares > 0 ? segmentStyle.fill : COLORS.border,
                              }}
                            />
                          ) : (
                            <View
                              className={`h-5 w-5 rounded-sm border items-center justify-center shrink-0 ${
                                isChecked
                                  ? 'bg-primary border-primary'
                                  : 'bg-background border-border'
                              }`}
                            >
                              {isChecked ? (
                                <Check
                                  size={14}
                                  color={COLORS.onPrimary}
                                  strokeWidth={2}
                                />
                              ) : null}
                            </View>
                          )}

                          <View className="flex-1 min-w-0 gap-0.5">
                            <Text
                              numberOfLines={1}
                              className="font-title text-title-md text-on-surface"
                            >
                              {formatMemberDisplayName(member)}
                            </Text>
                            {splitMode === 'percent' ? (
                              <Text
                                numberOfLines={1}
                                className="font-mono text-body-sm text-on-surface-muted"
                                style={{ fontVariant: ['tabular-nums'] }}
                              >
                                {formatCents(memberShareCents, groupCurrency)} · {sharePct} %
                              </Text>
                            ) : null}
                          </View>
                        </Pressable>

                        {/* Right-aligned share display, exact input, or share stepper */}
                        {splitMode === 'equal' ? (
                          <MonoAmount
                            className={`shrink-0 ${
                              isChecked ? 'text-on-surface' : 'text-on-surface-muted'
                            }`}
                          >
                            {formatCents(isChecked ? equalShare : 0, groupCurrency)}
                          </MonoAmount>
                        ) : splitMode === 'exact' ? (
                          <View className="flex-row items-baseline gap-gutter-xs shrink-0 border-b border-border pb-0.5">
                            <TextInput
                              value={
                                isChecked
                                  ? (exactInputs[member.id] ?? '')
                                  : expenseDecimals === 0
                                    ? '0'
                                    : '0,00'
                              }
                              onChangeText={(raw) => handleExactChange(member.id, raw)}
                              onFocus={() => setActiveCalcTarget(`exact:${member.id}`)}
                              onBlur={() => {
                                handleEvaluateExact(member.id);
                                setActiveCalcTarget((prev) =>
                                  prev === `exact:${member.id}` ? null : prev,
                                );
                              }}
                              editable={isChecked}
                              placeholder={expenseDecimals === 0 ? '0' : '0,00'}
                              placeholderTextColor={COLORS.onSurfaceMuted}
                              keyboardType="decimal-pad"
                              className={`w-24 text-right font-mono text-mono-amount py-0 ${
                                isChecked ? 'text-on-surface' : 'text-on-surface-muted'
                              }`}
                              style={{ fontVariant: ['tabular-nums'] }}
                            />
                            <Text className="font-mono text-body-sm text-on-surface-muted">
                              {expenseCurrencySymbol}
                            </Text>
                          </View>
                        ) : (
                          <View className="flex-row items-center bg-background border border-border rounded-full px-1 py-1 gap-gutter-xs shrink-0">
                            <Pressable
                              onPress={() => handleStepShares(member.id, -1)}
                              disabled={memberShares <= 0}
                              hitSlop={6}
                              accessibilityRole="button"
                              accessibilityLabel={`Retirer une part à ${formatMemberDisplayName(member)}`}
                              className="w-8 h-8 rounded-full items-center justify-center active:bg-surface"
                              style={{ opacity: memberShares <= 0 ? 0.3 : 1 }}
                            >
                              <Minus
                                size={15}
                                color={COLORS.onSurface}
                                strokeWidth={ICON_STROKE_WIDTH}
                              />
                            </Pressable>

                            <Text
                              className="min-w-[24px] text-center font-mono text-title-sm text-on-surface"
                              style={{ fontVariant: ['tabular-nums'] }}
                            >
                              {memberShares}
                            </Text>

                            <Pressable
                              onPress={() => handleStepShares(member.id, 1)}
                              hitSlop={6}
                              accessibilityRole="button"
                              accessibilityLabel={`Ajouter une part à ${formatMemberDisplayName(member)}`}
                              className="w-8 h-8 rounded-full items-center justify-center active:bg-surface"
                            >
                              <Plus
                                size={15}
                                color={COLORS.primary}
                                strokeWidth={ICON_STROKE_WIDTH}
                              />
                            </Pressable>
                          </View>
                        )}
                      </View>
                    </React.Fragment>
                  );
                })}
              </View>
            </View>
          </Section>

          {/* Delete Expense in Edit Mode */}
          {isEditing ? (
            <Section title="Suppression">
              <Pressable
                onPress={handleDelete}
                className="px-gutter-lg py-gutter-md active:opacity-75"
              >
                <Text className="font-title text-title-md text-negative">
                  {isEditingRule ? 'Supprimer la récurrence' : 'Supprimer la dépense'}
                </Text>
                <Text className="font-body text-body-sm text-on-surface-muted mt-gutter-xs">
                  Recalcule immédiatement les soldes du groupe
                </Text>
              </Pressable>
            </Section>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <FloatingActionButton
        label={isEditing ? 'Enregistrer les modifications' : 'Enregistrer la dépense'}
        onPress={handleSave}
        disabled={saving}
        muted={!canSave}
      />

      {/* Currency Picker Modal */}
      <CurrencyPickerModal
        visible={currencyModalOpen}
        title="Devise de la dépense"
        selectedCurrency={expenseCurrency}
        onSelect={handleSelectExpenseCurrency}
        onClose={() => setCurrencyModalOpen(false)}
      />

      {/* Custom Exchange Rate Modal */}
      <ModalSheet
        visible={rateModalOpen}
        title="Taux de change"
        onClose={() => setRateModalOpen(false)}
      >
        <View className="px-gutter-lg py-gutter-lg gap-gutter-md">
          <Text className="font-body text-body-sm text-on-surface-muted">
            1 {expenseCurrency} équivaut à combien de {groupCurrency} ?
          </Text>

          <View className="flex-row items-center gap-gutter-sm bg-background border border-border rounded-DEFAULT px-gutter-md py-gutter-md">
            <Text className="font-mono text-title-md text-on-surface-muted">
              1 {expenseCurrency} =
            </Text>
            <TextInput
              value={draftRateInput}
              onChangeText={(raw) =>
                setDraftRateInput(raw.replace(/[^0-9.,]/g, ''))
              }
              keyboardType="decimal-pad"
              autoFocus
              selectTextOnFocus
              returnKeyType="done"
              onSubmitEditing={handleApplyCustomRate}
              className="flex-1 font-mono text-title-md text-on-surface py-0"
              style={{ fontVariant: ['tabular-nums'] }}
            />
            <Text className="font-mono text-title-md text-on-surface-muted">
              {groupCurrency}
            </Text>
          </View>

          {draftConvertedPreview !== null && parsedOriginalMinor > 0 ? (
            <Text
              className="font-mono text-body-sm text-on-surface-muted"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {formatCents(parsedOriginalMinor, expenseCurrency)} ≈{' '}
              {formatCents(draftConvertedPreview, groupCurrency)}
            </Text>
          ) : null}

          <View className="gap-gutter-sm pt-gutter-xs">
            <Pressable
              onPress={handleApplyCustomRate}
              className="bg-primary rounded-full py-gutter-md items-center justify-center active:opacity-80"
            >
              <Text className="font-label-bold text-label-lg text-on-primary">
                Appliquer ce taux
              </Text>
            </Pressable>

            {customRate !== null ? (
              <Pressable
                onPress={() => {
                  hapticLight();
                  setCustomRate(null);
                  setRateModalOpen(false);
                }}
                className="py-gutter-sm items-center justify-center active:opacity-75"
              >
                <Text className="font-label text-label-sm text-on-surface-muted">
                  Réinitialiser ({formatRateText(expenseCurrency, groupCurrency, suggestedRate)})
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </ModalSheet>

      {/* Payer Picker Modal */}
      <ModalSheet
        visible={payerModalOpen}
        title="Payé par"
        onClose={() => setPayerModalOpen(false)}
      >
        {members.map((member, idx) => (
          <React.Fragment key={member.id}>
            {idx > 0 ? <HairlineDivider /> : null}
            <Pressable
              onPress={() => {
                setPaidById(member.id);
                setMultiPayer(false);
                setPayerModalOpen(false);
              }}
              className="flex-row items-center justify-between px-gutter-lg py-gutter-md active:opacity-75"
            >
              <Text
                numberOfLines={1}
                className="font-title text-title-md text-on-surface flex-1 min-w-0"
              >
                {formatMemberDisplayName(member)}
              </Text>
              {!multiPayer && paidById === member.id ? (
                <Check size={18} color={COLORS.primary} strokeWidth={ICON_STROKE_WIDTH} />
              ) : null}
            </Pressable>
          </React.Fragment>
        ))}
        {members.length > 1 ? (
          <>
            <HairlineDivider />
            <Pressable
              onPress={() => {
                hapticLight();
                setMultiPayer(true);
                if (
                  Object.keys(payerInputs).length === 0 &&
                  parsedOriginalMinor > 0 &&
                  paidById
                ) {
                  setPayerInputs({
                    [paidById]: formatCentsForInput(parsedOriginalMinor, expenseCurrency),
                  });
                }
                setPayerModalOpen(false);
              }}
              className="flex-row items-center justify-between px-gutter-lg py-gutter-md active:opacity-75"
            >
              <Text className="font-title text-title-md text-primary">
                Plusieurs payeurs…
              </Text>
              <ChevronRight
                size={18}
                color={COLORS.primary}
                strokeWidth={ICON_STROKE_WIDTH}
              />
            </Pressable>
          </>
        ) : null}
      </ModalSheet>

      {/* Native Date Picker */}
      {datePickerOpen && Platform.OS === 'android' ? (
        <DateTimePicker
          value={new Date(dateMs)}
          mode="date"
          display="default"
          onChange={handleDateChange}
        />
      ) : null}

      {Platform.OS === 'ios' ? (
        <ModalSheet
          visible={datePickerOpen}
          title="Date de la dépense"
          onClose={() => setDatePickerOpen(false)}
        >
          <View className="px-gutter-lg py-gutter-sm items-center">
            <DateTimePicker
              value={new Date(dateMs)}
              mode="date"
              display="spinner"
              themeVariant="dark"
              textColor={COLORS.onSurface}
              onChange={handleDateChange}
            />
          </View>
          <HairlineDivider />
          <Pressable
            onPress={() => setDatePickerOpen(false)}
            className="py-gutter-md items-center justify-center active:opacity-75"
          >
            <Text className="font-label-bold text-label-lg text-primary">Valider</Text>
          </Pressable>
        </ModalSheet>
      ) : null}
    </Screen>
  );
}
